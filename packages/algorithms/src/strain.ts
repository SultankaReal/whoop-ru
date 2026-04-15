/**
 * Strain Score Algorithm
 * Scale: 0–21 (Borg RPE-inspired)
 *
 * Strain Score = f(time_in_heart_rate_zones)
 *
 * HR Zones (% of max HR):
 *   Zone 1: < 50%     (0 RPE weight)
 *   Zone 2: 50–60%    (0.5 RPE weight)
 *   Zone 3: 60–70%    (1.0 RPE weight)
 *   Zone 4: 70–80%    (2.0 RPE weight)
 *   Zone 5: 80–90%    (3.5 RPE weight)
 *   Zone 6: > 90%     (5.0 RPE weight)
 *
 * Formula: sum(zone_minutes * zone_weight) / normalization_constant
 * Max theoretical: ~60 min in zone 6 = 300 → normalize to 21
 */

export interface StrainInput {
  workoutMinutes: {
    zone1: number;
    zone2: number;
    zone3: number;
    zone4: number;
    zone5: number;
    zone6: number;
  };
  maxHeartRate?: number; // bpm, default 185
}

export interface StrainResult {
  score: number;       // 0–21
  level: "minimal" | "light" | "moderate" | "hard" | "very-hard" | "peak";
  totalActiveMinutes: number;
}

const ZONE_WEIGHTS = {
  zone1: 0.0,
  zone2: 0.5,
  zone3: 1.0,
  zone4: 2.0,
  zone5: 3.5,
  zone6: 5.0,
};

// Max possible weighted minutes in a 90-min hard session ≈ 300 → maps to 21
const NORMALIZATION = 300 / 21;

export function calculateStrainScore(input: StrainInput): StrainResult {
  const { zone1, zone2, zone3, zone4, zone5, zone6 } = input.workoutMinutes;

  const weightedSum =
    zone1 * ZONE_WEIGHTS.zone1 +
    zone2 * ZONE_WEIGHTS.zone2 +
    zone3 * ZONE_WEIGHTS.zone3 +
    zone4 * ZONE_WEIGHTS.zone4 +
    zone5 * ZONE_WEIGHTS.zone5 +
    zone6 * ZONE_WEIGHTS.zone6;

  const score = Math.min(21, Math.round((weightedSum / NORMALIZATION) * 10) / 10);

  const totalActiveMinutes = zone1 + zone2 + zone3 + zone4 + zone5 + zone6;

  let level: StrainResult["level"];
  if (score < 2) level = "minimal";
  else if (score < 7) level = "light";
  else if (score < 12) level = "moderate";
  else if (score < 16) level = "hard";
  else if (score < 19) level = "very-hard";
  else level = "peak";

  return { score, level, totalActiveMinutes };
}

/**
 * Infer HR zone from a heart rate sample and the user's max HR.
 */
export function hrToZone(hr: number, maxHr: number = 185): keyof StrainInput["workoutMinutes"] {
  const pct = hr / maxHr;
  if (pct < 0.50) return "zone1";
  if (pct < 0.60) return "zone2";
  if (pct < 0.70) return "zone3";
  if (pct < 0.80) return "zone4";
  if (pct < 0.90) return "zone5";
  return "zone6";
}
