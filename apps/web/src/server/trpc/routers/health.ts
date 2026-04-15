import { createTRPCRouter, protectedProcedure } from "../trpc";
import { z } from "zod";
import { calculateBaseline } from "@whoop-ru/algorithms";

const HealthSampleInputSchema = z.object({
  type: z.enum(["hrv", "rhr", "sleep_stage", "spo2", "resp_rate", "workout_hr", "steps"]),
  value: z.number(),
  unit: z.string().optional(),
  source: z.string().optional(),
  metadata: z.record(z.unknown()).optional(),
  recordedAt: z.string().datetime(), // ISO 8601
});

export const healthRouter = createTRPCRouter({
  /**
   * Batch sync HealthKit samples from the mobile app.
   * Called after each HealthKit query returns new data.
   * Deduplicates by (userId, type, recordedAt).
   */
  sync: protectedProcedure
    .input(
      z.object({
        samples: z.array(HealthSampleInputSchema),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const data = input.samples.map((s) => ({
        userId: ctx.user.id,
        type: s.type,
        value: s.value,
        unit: s.unit,
        source: s.source,
        metadata: s.metadata,
        recordedAt: new Date(s.recordedAt),
      }));

      await ctx.prisma.healthSample.createMany({
        data,
        skipDuplicates: true,
      });

      // Trigger async baseline recomputation + daily score computation
      try {
        const { getBaselineQueue } = await import("@/server/queues/baseline");
        const { enqueueDailyScoreForUser } = await import("@/server/queues/daily-scores");
        await getBaselineQueue().add("recompute", { userId: ctx.user.id });
        await enqueueDailyScoreForUser(ctx.user.id);
      } catch (err) {
        // Queue unavailable in test/dev without Redis — log and continue
        console.warn("[health.sync] Queue unavailable:", err);
      }

      return { synced: data.length };
    }),

  /**
   * Get the user's latest baseline values.
   */
  baselines: protectedProcedure.query(async ({ ctx }) => {
    return ctx.prisma.userBaseline.findMany({
      where: { userId: ctx.user.id },
    });
  }),

  /**
   * Force-recompute baselines from stored samples.
   * Used when a user first opens the app after 7+ days of data.
   */
  recomputeBaselines: protectedProcedure.mutation(async ({ ctx }) => {
    const metricTypes = ["hrv", "rhr", "resp_rate", "spo2"] as const;

    for (const metricType of metricTypes) {
      const samples = await ctx.prisma.healthSample.findMany({
        where: {
          userId: ctx.user.id,
          type: metricType,
          recordedAt: { gte: new Date(Date.now() - 35 * 24 * 60 * 60 * 1000) },
        },
        orderBy: { recordedAt: "asc" },
      });

      const result = calculateBaseline(
        metricType,
        samples.map((s) => ({ value: s.value, recordedAt: s.recordedAt }))
      );

      await ctx.prisma.userBaseline.upsert({
        where: { userId_metricType: { userId: ctx.user.id, metricType } },
        update: {
          p25: result.p25,
          p50: result.p50,
          p75: result.p75,
          sampleCount: result.sampleCount,
        },
        create: {
          userId: ctx.user.id,
          metricType,
          p25: result.p25,
          p50: result.p50,
          p75: result.p75,
          sampleCount: result.sampleCount,
        },
      });
    }

    return { ok: true };
  }),
});
