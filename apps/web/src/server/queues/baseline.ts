import { Queue } from "bullmq";
import IORedis from "ioredis";

let connection: IORedis | null = null;
let baselineQueue: Queue | null = null;

function getConnection(): IORedis {
  if (!connection) {
    connection = new IORedis(process.env.REDIS_URL ?? "redis://localhost:6379", {
      maxRetriesPerRequest: null,
    });
  }
  return connection;
}

export function getBaselineQueue(): Queue {
  if (!baselineQueue) {
    baselineQueue = new Queue("baseline-recompute", {
      connection: getConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 5000 },
        removeOnComplete: 100,
        removeOnFail: 50,
      },
    });
  }
  return baselineQueue;
}
