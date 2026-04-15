/**
 * Daily Scores Worker — BullMQ worker that computes DailyScore for users.
 *
 * Handles two job types:
 *   "compute-user"  — compute score for a single user on a given date
 *   "nightly-batch" — iterate all active users and enqueue per-user jobs
 *
 * Run alongside baseline-worker.ts in production.
 */

import { Worker } from "bullmq";
import IORedis from "ioredis";
import { prisma } from "@whoop-ru/db";
import {
  calculateRecoveryScore,
  calculateSleepScore,
  calculateStrainScore,
  hrToZone,
  POPULATION_DEFAULTS,
} from "@whoop-ru/algorithms";
import type { SleepStageSegment } from "@whoop-ru/algorithms";
import { getDailyScoresQueue } from "../queues/daily-scores";

const connection = new IORedis(process.env.REDIS_URL ?? "redis://localhost:6379", {
  maxRetriesPerRequest: null,
});

const worker = new Worker(
  "daily-scores",
  async (job) => {
    if (job.name === "nightly-batch") {
      await handleNightlyBatch();
    } else if (job.name === "compute-user") {
      const { userId, date } = job.data as { userId: string; date: string };
      await computeUserDailyScore(userId, new Date(date));
    }
  },
  { connection, concurrency: 10 }
);

worker.on("failed", (job, err) => {
  console.error(`[daily-scores-worker] Job ${job?.id} (${job?.name}) failed:`, err.message);
});

worker.on("completed", (job) => {
  console.log(`[daily-scores-worker] Job ${job.id} (${job.name}) completed`);
});

console.log("[daily-scores-worker] Started");

// ─── Nightly batch ────────────────────────────────────────────────────────────

async function handleNightlyBatch() {
  // Get all users who have health samples in the last 7 days (active users only)
  const activeUsers = await prisma.healthSample.findMany({
    where: { recordedAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
    select: { userId: true },
    distinct: ["userId"],
  });

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const queue = getDailyScoresQueue();
  const jobs = activeUsers.map(({ userId }) => ({
    name: "compute-user",
    data: { userId, date: today.toISOString() },
    opts: {
      jobId: `${userId}:${today.toISOString().slice(0, 10)}`,
      deduplication: { id: `${userId}:${today.toISOString().slice(0, 10)}` },
    },
  }));

  await queue.addBulk(jobs);
  console.log(`[daily-scores-worker] Nightly batch: enqueued ${jobs.length} users`);
}

// ─── Per-user score computation ───────────────────────────────────────────────

async function computeUserDailyScore(userId: string, date: Date) {
  const start = Date.now();
  const dayStart = new Date(date);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(date);
  dayEnd.setHours(23, 59, 59, 999);

  // Baselines
  const baselines = await prisma.userBaseline.findMany({ where: { userId } });
  const bl = (type: string): number =>
    baselines.find((b) => b.metricType === type)?.p50 ??
    (POPULATION_DEFAULTS as Record<string, number>)[type] ?? 50;

  // ── Sleep score ──────────────────────────────────────────────────────────
  const sleepSamples = await prisma.healthSample.findMany({
    where: { userId, type: "sleep_stage", recordedAt: { gte: dayStart, lte: dayEnd } },
    orderBy: { recordedAt: "asc" },
  });

  const stages: SleepStageSegment[] = sleepSamples.map((s) => ({
    stage: (s.metadata as { sleepStage?: string })?.sleepStage as SleepStageSegment["stage"] ?? "light",
    durationMinutes: s.value,
  }));

  const totalInBed = stages.reduce((sum, s) => sum + s.durationMinutes, 0);
  const sleepResult = stages.length > 0
    ? calculateSleepScore({ stages, totalTimeInBedMinutes: totalInBed })
    : null;

  // ── Recovery score ───────────────────────────────────────────────────────
  const [hrvSample, rhrSample, respSample] = await Promise.all([
    prisma.healthSample.findFirst({
      where: { userId, type: "hrv", recordedAt: { gte: dayStart, lte: dayEnd } },
      orderBy: { value: "desc" },
    }),
    prisma.healthSample.findFirst({
      where: { userId, type: "rhr", recordedAt: { gte: dayStart, lte: dayEnd } },
    }),
    prisma.healthSample.findFirst({
      where: { userId, type: "resp_rate", recordedAt: { gte: dayStart, lte: dayEnd } },
    }),
  ]);

  const recoveryResult =
    hrvSample && rhrSample
      ? calculateRecoveryScore({
          currentHrv: hrvSample.value,
          baselineHrv: bl("hrv"),
          currentRhr: rhrSample.value,
          baselineRhr: bl("rhr"),
          sleepScore: sleepResult?.score ?? 50,
          currentRespRate: respSample?.value,
          baselineRespRate: bl("resp_rate"),
        })
      : null;

  // ── Strain score ─────────────────────────────────────────────────────────
  const profile = await prisma.userProfile.findUnique({ where: { userId } });
  const maxHr = profile?.maxHr ?? 185;

  const workoutHrSamples = await prisma.healthSample.findMany({
    where: { userId, type: "workout_hr", recordedAt: { gte: dayStart, lte: dayEnd } },
  });

  const zoneMinutes = { zone1: 0, zone2: 0, zone3: 0, zone4: 0, zone5: 0, zone6: 0 };
  for (const s of workoutHrSamples) {
    zoneMinutes[hrToZone(s.value, maxHr)] += 1;
  }

  const strainResult =
    workoutHrSamples.length > 0
      ? calculateStrainScore({ workoutMinutes: zoneMinutes, maxHeartRate: maxHr })
      : null;

  // ── Persist ───────────────────────────────────────────────────────────────
  await prisma.dailyScore.upsert({
    where: { userId_date: { userId, date } },
    update: {
      recovery: recoveryResult?.score ?? null,
      strain: strainResult?.score ?? null,
      sleep: sleepResult?.score ?? null,
      computedAt: new Date(),
      recoveryComponents: recoveryResult?.components,
      sleepComponents: sleepResult?.components,
      strainComponents: strainResult ? { ...strainResult, zones: zoneMinutes } : undefined,
    },
    create: {
      userId,
      date,
      recovery: recoveryResult?.score ?? null,
      strain: strainResult?.score ?? null,
      sleep: sleepResult?.score ?? null,
      recoveryComponents: recoveryResult?.components,
      sleepComponents: sleepResult?.components,
      strainComponents: strainResult ? { ...strainResult, zones: zoneMinutes } : undefined,
    },
  });

  const elapsed = Date.now() - start;
  if (elapsed > 200) {
    console.warn(`[daily-scores-worker] computeUserDailyScore(${userId}) took ${elapsed}ms — target < 200ms`);
  }
}
