/**
 * Entry point for the worker process.
 * Starts all workers and the scheduler.
 * Run via Docker container: node -r ts-node/register src/server/workers/start-workers.ts
 */

import "../workers/baseline-worker";
import "../workers/daily-scores-worker";
import { initScheduler } from "../scheduler";

async function main() {
  console.log("[workers] Starting worker processes...");
  await initScheduler();
  console.log("[workers] All workers running. Press Ctrl+C to stop.");
}

main().catch((err) => {
  console.error("[workers] Fatal startup error:", err);
  process.exit(1);
});

// Graceful shutdown
process.on("SIGTERM", () => {
  console.log("[workers] SIGTERM received, shutting down gracefully...");
  process.exit(0);
});
