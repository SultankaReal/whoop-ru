import { createTRPCRouter, protectedProcedure } from "../trpc";
import { z } from "zod";
import {
  calculateRecoveryScore,
  calculateSleepScore,
  calculateStrainScore,
  hrToZone,
  POPULATION_DEFAULTS,
} from "@whoop-ru/algorithms";
import type { SleepStageSegment } from "@whoop-ru/algorithms";

export const scoresRouter = createTRPCRouter({
  /**
   * Get today's scores (recovery, strain, sleep).
   * Computes on-the-fly if not yet in DB for today.
   */
  today: protectedProcedure.query(async ({ ctx }) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Try cached score first
    const cached = await ctx.prisma.dailyScore.findUnique({
      where: { userId_date: { userId: ctx.user.id, date: today } },
    });

    if (cached) return cached;

    // Compute fresh
    return computeAndSaveDailyScore(ctx.user.id, today, ctx.prisma);
  }),

  /**
   * Score history — last N days.
   * Free tier: 7 days. Pro tier: unlimited.
   */
  history: protectedProcedure
    .input(z.object({ days: z.number().int().min(1).max(365).default(30) }))
    .query(async ({ ctx, input }) => {
      // Check subscription tier
      const sub = await ctx.prisma.subscription.findFirst({
        where: { userId: ctx.user.id, status: "active", tier: "pro" },
      });
      const isPro = !!sub;
      const limitDays = isPro ? input.days : Math.min(input.days, 7);

      const from = new Date();
      from.setDate(from.getDate() - limitDays);
      from.setHours(0, 0, 0, 0);

      return ctx.prisma.dailyScore.findMany({
        where: { userId: ctx.user.id, date: { gte: from } },
        orderBy: { date: "asc" },
      });
    }),

  /**
   * Manually trigger score recomputation for a given date.
   * Used after a HealthKit sync completes.
   */
  compute: protectedProcedure
    .input(z.object({ date: z.string().datetime().optional() }))
    .mutation(async ({ ctx, input }) => {
      const date = input.date ? new Date(input.date) : new Date();
      date.setHours(0, 0, 0, 0);
      return computeAndSaveDailyScore(ctx.user.id, date, ctx.prisma);
    }),
});

// ─── Score computation helper ────────────────────────────────────────────────

async function computeAndSaveDailyScore(
  userId: string,
  date: Date,
  prisma: typeof import("@whoop-ru/db").prisma
) {
  const dayStart = new Date(date);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(date);
  dayEnd.setHours(23, 59, 59, 999);

  // Fetch baselines
  const baselines = await prisma.userBaseline.findMany({ where: { userId } });
  const baseline = (type: string) =>
    baselines.find((b) => b.metricType === type)?.p50 ??
    POPULATION_DEFAULTS[type as keyof typeof POPULATION_DEFAULTS] ??
    null;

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
      orderBy: { value: "desc" }, // use best HRV of the day (overnight)
    }),
    prisma.healthSample.findFirst({
      where: { userId, type: "rhr", recordedAt: { gte: dayStart, lte: dayEnd } },
      orderBy: { recordedAt: "asc" },
    }),
    prisma.healthSample.findFirst({
      where: { userId, type: "resp_rate", recordedAt: { gte: dayStart, lte: dayEnd } },
      orderBy: { recordedAt: "asc" },
    }),
  ]);

  const recoveryResult = hrvSample && rhrSample
    ? calculateRecoveryScore({
        currentHrv: hrvSample.value,
        baselineHrv: baseline("hrv") ?? 45,
        currentRhr: rhrSample.value,
        baselineRhr: baseline("rhr") ?? 65,
        sleepScore: sleepResult?.score ?? 50,
        currentRespRate: respSample?.value,
        baselineRespRate: baseline("resp_rate") ?? undefined,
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
    const zone = hrToZone(s.value, maxHr);
    zoneMinutes[zone] += 1; // each sample represents ~1 minute
  }

  const strainResult = workoutHrSamples.length > 0
    ? calculateStrainScore({ workoutMinutes: zoneMinutes, maxHeartRate: maxHr })
    : null;

  // ── Save to DB ────────────────────────────────────────────────────────────
  return prisma.dailyScore.upsert({
    where: { userId_date: { userId, date } },
    update: {
      recovery: recoveryResult?.score ?? null,
      strain: strainResult?.score ?? null,
      sleep: sleepResult?.score ?? null,
      computedAt: new Date(),
      recoveryComponents: recoveryResult?.components ?? undefined,
      sleepComponents: sleepResult?.components ?? undefined,
      strainComponents: strainResult
        ? { ...strainResult, zones: zoneMinutes }
        : undefined,
    },
    create: {
      userId,
      date,
      recovery: recoveryResult?.score ?? null,
      strain: strainResult?.score ?? null,
      sleep: sleepResult?.score ?? null,
      recoveryComponents: recoveryResult?.components ?? undefined,
      sleepComponents: sleepResult?.components ?? undefined,
      strainComponents: strainResult
        ? { ...strainResult, zones: zoneMinutes }
        : undefined,
    },
  });
}
