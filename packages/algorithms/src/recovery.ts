/**
 * Recovery Score Algorithm
 * Core IP of the product.
 *
 * Recovery Score (0–100%) = weighted average of normalized signals:
 *   HRV Score   = normalize(current_hrv / baseline_hrv_30d) × 40%
 *   RHR Score   = normalize(baseline_rhr_30d / current_rhr) × 30%  ← inverted (lower RHR = better)
 *   Sleep Score = sleep_quality_score × 20%
 *   RespRate    = normalize(baseline_resp / current_resp) × 10%
 *
 *   normalize(x): clamp(x, 0.5, 1.5) → rescale to 0–100
 */

export interface RecoveryInput {
  currentHrv: number;       // ms — Heart Rate Variability (SDNN or RMSSD)
  baselineHrv: number;      // ms — 30-day rolling median
  currentRhr: number;       // bpm — Resting Heart Rate
  baselineRhr: number;      // bpm — 30-day rolling median
  sleepScore: number;       // 0–100 — output from calculateSleepScore()
  currentRespRate?: number; // breaths/min — optional (SpO2 data may be absent)
  baselineRespRate?: number;
}

export interface RecoveryResult {
  score: number;           // 0–100
  color: "green" | "yellow" | "red";
  components: {
    hrv: number;
    rhr: number;
    sleep: number;
    resp: number;
  };
}

/**
 * Normalize a ratio into 0–100.
 * Clamps to [0.5, 1.5] then linearly maps to [0, 100].
 * ratio = 1.0 → 50 (exactly at baseline)
 * ratio = 1.5 → 100 (50% above baseline)
 * ratio = 0.5 → 0   (50% below baseline)
 */
function normalize(ratio: number): number {
  const clamped = Math.max(0.5, Math.min(1.5, ratio));
  return (clamped - 0.5) / 1.0 * 100;
}

export function calculateRecoveryScore(input: RecoveryInput): RecoveryResult {
  const hrvScore = normalize(input.currentHrv / input.baselineHrv);
  // RHR is inverted: lower current RHR vs baseline = better recovery
  const rhrScore = normalize(input.baselineRhr / input.currentRhr);
  const sleepScore = Math.max(0, Math.min(100, input.sleepScore));

  let respScore = 50; // neutral when data unavailable
  if (input.currentRespRate && input.baselineRespRate && input.baselineRespRate > 0) {
    respScore = normalize(input.baselineRespRate / input.currentRespRate);
  }

  const score = Math.round(
    hrvScore * 0.40 +
    rhrScore * 0.30 +
    sleepScore * 0.20 +
    respScore * 0.10
  );

  const clamped = Math.max(0, Math.min(100, score));

  let color: RecoveryResult["color"];
  if (clamped >= 67) color = "green";
  else if (clamped >= 34) color = "yellow";
  else color = "red";

  return {
    score: clamped,
    color,
    components: {
      hrv: Math.round(hrvScore),
      rhr: Math.round(rhrScore),
      sleep: Math.round(sleepScore),
      resp: Math.round(respScore),
    },
  };
}
