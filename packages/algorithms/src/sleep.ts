/**
 * Sleep Score Algorithm
 * Combines sleep duration adequacy, stage quality, and efficiency.
 *
 * Sleep Score (0–100) = weighted combination:
 *   Duration score  = f(total_sleep / recommended_sleep) × 40%
 *   Deep sleep ratio = (deep_min / total_min) vs norm 15-20% × 25%
 *   REM ratio        = (rem_min / total_min) vs norm 20-25% × 25%
 *   Efficiency       = time_asleep / time_in_bed × 10%
 */

export type SleepStage = "awake" | "light" | "deep" | "rem";

export interface SleepStageSegment {
  stage: SleepStage;
  durationMinutes: number;
}

export interface SleepInput {
  stages: SleepStageSegment[];
  totalTimeInBedMinutes: number;
  recommendedSleepMinutes?: number; // default 480 (8h)
}

export interface SleepResult {
  score: number;         // 0–100
  totalSleepMinutes: number;
  deepMinutes: number;
  remMinutes: number;
  lightMinutes: number;
  awakeMinutes: number;
  efficiency: number;    // 0–1
  components: {
    duration: number;
    deep: number;
    rem: number;
    efficiency: number;
  };
}

export function calculateSleepScore(input: SleepInput): SleepResult {
  const recommended = input.recommendedSleepMinutes ?? 480;

  const totalSleepMinutes = input.stages
    .filter((s) => s.stage !== "awake")
    .reduce((sum, s) => sum + s.durationMinutes, 0);

  const deepMinutes = input.stages
    .filter((s) => s.stage === "deep")
    .reduce((sum, s) => sum + s.durationMinutes, 0);

  const remMinutes = input.stages
    .filter((s) => s.stage === "rem")
    .reduce((sum, s) => sum + s.durationMinutes, 0);

  const lightMinutes = input.stages
    .filter((s) => s.stage === "light")
    .reduce((sum, s) => sum + s.durationMinutes, 0);

  const awakeMinutes = input.stages
    .filter((s) => s.stage === "awake")
    .reduce((sum, s) => sum + s.durationMinutes, 0);

  // Duration score: 0–100, peaks at 100% of recommended, falls off beyond 130%
  const durationRatio = totalSleepMinutes / recommended;
  const durationScore = durationRatio >= 1.0
    ? Math.max(0, 100 - (durationRatio - 1.0) * 50)  // slight penalty for too long
    : durationRatio * 100;

  // Deep sleep: target 15–20% of total sleep
  const deepRatio = totalSleepMinutes > 0 ? deepMinutes / totalSleepMinutes : 0;
  const deepScore = Math.min(100, (deepRatio / 0.175) * 100); // 17.5% = target midpoint

  // REM sleep: target 20–25% of total sleep
  const remRatio = totalSleepMinutes > 0 ? remMinutes / totalSleepMinutes : 0;
  const remScore = Math.min(100, (remRatio / 0.225) * 100); // 22.5% = target midpoint

  // Sleep efficiency: time asleep / time in bed
  const efficiency = input.totalTimeInBedMinutes > 0
    ? totalSleepMinutes / input.totalTimeInBedMinutes
    : 0;
  const efficiencyScore = Math.min(100, efficiency * 100);

  const score = Math.round(
    durationScore * 0.40 +
    deepScore * 0.25 +
    remScore * 0.25 +
    efficiencyScore * 0.10
  );

  return {
    score: Math.max(0, Math.min(100, score)),
    totalSleepMinutes,
    deepMinutes,
    remMinutes,
    lightMinutes,
    awakeMinutes,
    efficiency,
    components: {
      duration: Math.round(durationScore),
      deep: Math.round(deepScore),
      rem: Math.round(remScore),
      efficiency: Math.round(efficiencyScore),
    },
  };
}
