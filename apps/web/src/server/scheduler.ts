/**
 * Scheduler — sets up BullMQ repeatable jobs at app startup.
 *
 * Jobs:
 *   - nightly-scores  : 04:00 Moscow time (01:00 UTC) — compute daily scores for all active users
 *   - baseline-refresh: 03:00 Moscow time (00:00 UTC) — recompute baselines for active users
 *
 * Call initScheduler() once from a long-running process (the worker container).
 * Do NOT call from the Next.js server (edge/serverless has no persistent state).
 */

import { Queue, QueueScheduler } from "bullmq";
import IORedis from "ioredis";

const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";

function makeConnection() {
  return new IORedis(REDIS_URL, { maxRetriesPerRequest: null });
}

export async function initScheduler() {
  const dailyScoresQueue = new Queue("daily-scores", { connection: makeConnection() });
  const baselineQueue = new Queue("baseline-recompute", { connection: makeConnection() });

  // Daily score computation — 04:00 Moscow (01:00 UTC)
  await dailyScoresQueue.upsertJobScheduler(
    "nightly-scores",
    { pattern: "0 1 * * *", tz: "UTC" }, // 04:00 MSK = 01:00 UTC
    { name: "nightly-batch", data: {} }
  );

  // Baseline refresh — 03:00 Moscow (00:00 UTC) — runs before score computation
  await baselineQueue.upsertJobScheduler(
    "nightly-baselines",
    { pattern: "0 0 * * *", tz: "UTC" }, // 03:00 MSK = 00:00 UTC
    { name: "recompute-all", data: { allUsers: true } }
  );

  console.log("[scheduler] Repeatable jobs registered:");
  console.log("  daily-scores    @ 04:00 MSK (01:00 UTC)");
  console.log("  baseline-refresh @ 03:00 MSK (00:00 UTC)");

  await dailyScoresQueue.close();
  await baselineQueue.close();
}
