/**
 * BullMQ Worker — recomputes user baselines after HealthKit sync.
 * Run as a separate process: `node -r ts-node/register src/server/workers/baseline-worker.ts`
 * Or via pm2 in production.
 */

import { Worker } from "bullmq";
import IORedis from "ioredis";
import { prisma } from "@whoop-ru/db";
import { calculateBaseline } from "@whoop-ru/algorithms";

const connection = new IORedis(process.env.REDIS_URL ?? "redis://localhost:6379", {
  maxRetriesPerRequest: null,
});

const metricTypes = ["hrv", "rhr", "resp_rate", "spo2"] as const;

const worker = new Worker(
  "baseline-recompute",
  async (job) => {
    // Nightly batch: recompute baselines for all active users
    if (job.name === "recompute-all" || job.data?.allUsers) {
      const activeUsers = await prisma.healthSample.findMany({
        where: { recordedAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
        select: { userId: true },
        distinct: ["userId"],
      });
      for (const { userId } of activeUsers) {
        await recomputeBaselinesForUser(userId);
      }
      console.log(`[baseline-worker] Nightly batch: recomputed ${activeUsers.length} users`);
      return;
    }

    const { userId } = job.data as { userId: string };

    for (const metricType of metricTypes) {
      const samples = await prisma.healthSample.findMany({
        where: {
          userId,
          type: metricType,
          recordedAt: { gte: new Date(Date.now() - 35 * 24 * 60 * 60 * 1000) },
        },
        orderBy: { recordedAt: "asc" },
      });

      const result = calculateBaseline(
        metricType,
        samples.map((s) => ({ value: s.value, recordedAt: s.recordedAt }))
      );

      await prisma.userBaseline.upsert({
        where: { userId_metricType: { userId, metricType } },
        update: { p25: result.p25, p50: result.p50, p75: result.p75, sampleCount: result.sampleCount },
        create: { userId, metricType, p25: result.p25, p50: result.p50, p75: result.p75, sampleCount: result.sampleCount },
      });
    }

    await recomputeBaselinesForUser(userId);
  },
  { connection, concurrency: 5 }
);

async function recomputeBaselinesForUser(userId: string) {
  for (const metricType of metricTypes) {
    const samples = await prisma.healthSample.findMany({
      where: {
        userId,
        type: metricType,
        recordedAt: { gte: new Date(Date.now() - 35 * 24 * 60 * 60 * 1000) },
      },
      orderBy: { recordedAt: "asc" },
    });

    const result = calculateBaseline(
      metricType,
      samples.map((s) => ({ value: s.value, recordedAt: s.recordedAt }))
    );

    await prisma.userBaseline.upsert({
      where: { userId_metricType: { userId, metricType } },
      update: { p25: result.p25, p50: result.p50, p75: result.p75, sampleCount: result.sampleCount },
      create: { userId, metricType, p25: result.p25, p50: result.p50, p75: result.p75, sampleCount: result.sampleCount },
    });
  }
  console.log(`[baseline-worker] Recomputed baselines for user ${userId}`);
}

worker.on("failed", (job, err) => {
  console.error(`[baseline-worker] Job ${job?.id} failed:`, err);
});

console.log("[baseline-worker] Started, waiting for jobs...");
