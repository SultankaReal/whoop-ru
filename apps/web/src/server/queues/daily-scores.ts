import { Queue } from "bullmq";
import IORedis from "ioredis";

let connection: IORedis | null = null;
let dailyScoresQueue: Queue | null = null;

function getConnection(): IORedis {
  if (!connection) {
    connection = new IORedis(process.env.REDIS_URL ?? "redis://localhost:6379", {
      maxRetriesPerRequest: null,
    });
  }
  return connection;
}

export function getDailyScoresQueue(): Queue {
  if (!dailyScoresQueue) {
    dailyScoresQueue = new Queue("daily-scores", {
      connection: getConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 10000 },
        removeOnComplete: 200,
        removeOnFail: 100,
      },
    });
  }
  return dailyScoresQueue;
}

/**
 * Enqueue DailyScore computation for a single user.
 * Called after each HealthKit sync so scores are fresh after data arrives.
 */
export async function enqueueDailyScoreForUser(userId: string, date?: Date) {
  const queue = getDailyScoresQueue();
  const targetDate = date ?? new Date();
  targetDate.setHours(0, 0, 0, 0);
  await queue.add(
    "compute-user",
    { userId, date: targetDate.toISOString() },
    { jobId: `${userId}:${targetDate.toISOString().slice(0, 10)}`, deduplication: { id: `${userId}:${targetDate.toISOString().slice(0, 10)}` } }
  );
}

/**
 * Enqueue a nightly batch run for all active users.
 * Triggered by the scheduler at 04:00 local time (UTC+3).
 */
export async function enqueueNightlyBatch() {
  const queue = getDailyScoresQueue();
  await queue.add("nightly-batch", {}, {
    jobId: `nightly-batch:${new Date().toISOString().slice(0, 10)}`,
  });
}
