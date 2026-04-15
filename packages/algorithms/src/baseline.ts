/**
 * Baseline Calculator
 * Computes rolling 30-day medians for biometric metrics per user.
 * Used to normalize Recovery/Strain/Sleep scores against personal norms.
 */

export type MetricType = "hrv" | "rhr" | "resp_rate" | "spo2";

export interface BaselineDataPoint {
  value: number;
  recordedAt: Date;
}

export interface BaselineResult {
  metricType: MetricType;
  p25: number;
  p50: number; // median — primary baseline
  p75: number;
  sampleCount: number;
  computedAt: Date;
}

/**
 * Compute percentiles from a sorted array.
 */
function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = (p / 100) * (sorted.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sorted[lower];
  const fraction = index - lower;
  return sorted[lower] * (1 - fraction) + sorted[upper] * fraction;
}

/**
 * Population norms used during the first 7 days (no personal baseline yet).
 * Sources: published HRV/RHR research for 25–45 year olds.
 */
export const POPULATION_DEFAULTS: Record<MetricType, number> = {
  hrv: 45,        // ms RMSSD — moderate fitness
  rhr: 65,        // bpm
  resp_rate: 15,  // breaths/min
  spo2: 98,       // % — typically varies very little
};

/**
 * Calculate 30-day rolling baseline from raw samples.
 * Filters to the last 30 days automatically.
 */
export function calculateBaseline(
  metricType: MetricType,
  samples: BaselineDataPoint[],
  referenceDate: Date = new Date()
): BaselineResult {
  const thirtyDaysAgo = new Date(referenceDate);
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const recent = samples
    .filter((s) => s.recordedAt >= thirtyDaysAgo)
    .map((s) => s.value)
    .sort((a, b) => a - b);

  // Fall back to population norms when insufficient data
  if (recent.length < 7) {
    const def = POPULATION_DEFAULTS[metricType];
    return {
      metricType,
      p25: def * 0.9,
      p50: def,
      p75: def * 1.1,
      sampleCount: recent.length,
      computedAt: referenceDate,
    };
  }

  return {
    metricType,
    p25: percentile(recent, 25),
    p50: percentile(recent, 50),
    p75: percentile(recent, 75),
    sampleCount: recent.length,
    computedAt: referenceDate,
  };
}
