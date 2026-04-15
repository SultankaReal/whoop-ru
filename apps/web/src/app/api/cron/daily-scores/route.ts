import { NextRequest, NextResponse } from "next/server";
import { enqueueNightlyBatch } from "@/server/queues/daily-scores";

/**
 * HTTP cron endpoint for Railway/Render cron triggers.
 * Railway: Settings → Cron Jobs → "0 1 * * *" → POST /api/cron/daily-scores
 *
 * Protected by a shared secret in the Authorization header.
 * Set CRON_SECRET in .env and Railway environment variables.
 */
export async function POST(req: NextRequest) {
  const secret = req.headers.get("x-cron-secret");
  if (secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await enqueueNightlyBatch();
    return NextResponse.json({
      ok: true,
      message: "Nightly batch enqueued",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[cron/daily-scores] Error:", err);
    return NextResponse.json({ error: "Failed to enqueue batch" }, { status: 500 });
  }
}
