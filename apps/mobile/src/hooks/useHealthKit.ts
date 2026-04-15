/**
 * useHealthKit — HealthKit integration hook.
 *
 * Handles:
 * 1. Permission request (HRV, RHR, sleep stages, SpO2, respiratory rate, workout HR)
 * 2. Fetching raw samples for the last N days
 * 3. Syncing to our backend via tRPC health.sync
 *
 * Must be used in a component running on a real iOS device or simulator
 * with HealthKit entitlement. react-native-health is a native module.
 */

import { useState, useCallback } from "react";
import AppleHealthKit, {
  type HealthInputOptions,
  type HealthValue,
  HealthPermission,
} from "react-native-health";
import { trpc } from "@/lib/trpc";

// HealthKit permissions we request
const PERMISSIONS: { permissions: { read: HealthPermission[]; write: HealthPermission[] } } = {
  permissions: {
    read: [
      HealthPermission.HeartRateVariabilitySDNN,
      HealthPermission.RestingHeartRate,
      HealthPermission.SleepAnalysis,
      HealthPermission.OxygenSaturation,
      HealthPermission.RespiratoryRate,
      HealthPermission.HeartRate, // workout HR
      HealthPermission.StepCount,
    ],
    write: [
      // We write workouts in Phase 2; keep write permissions minimal
    ],
  },
};

export type HealthKitPermissionStatus = "idle" | "requesting" | "granted" | "denied" | "error";

export interface UseHealthKitReturn {
  permissionStatus: HealthKitPermissionStatus;
  requestPermissions: () => Promise<void>;
  syncData: (daysBack?: number) => Promise<{ synced: number }>;
  isSyncing: boolean;
  lastSyncAt: Date | null;
  error: string | null;
}

export function useHealthKit(): UseHealthKitReturn {
  const [permissionStatus, setPermissionStatus] = useState<HealthKitPermissionStatus>("idle");
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);

  const syncMutation = trpc.health.sync.useMutation();

  /**
   * Request HealthKit permissions.
   * Must be called from a user interaction (button tap).
   */
  const requestPermissions = useCallback(async () => {
    setPermissionStatus("requesting");
    setError(null);

    return new Promise<void>((resolve, reject) => {
      AppleHealthKit.initHealthKit(PERMISSIONS, (err) => {
        if (err) {
          console.error("[HealthKit] Permission error:", err);
          setPermissionStatus("error");
          setError("Не удалось получить доступ к Apple Health");
          reject(err);
        } else {
          setPermissionStatus("granted");
          resolve();
        }
      });
    });
  }, []);

  /**
   * Fetch HealthKit data for the last N days and sync to backend.
   * Called on app foreground and after user manually taps "Синхронизировать".
   */
  const syncData = useCallback(
    async (daysBack = 7): Promise<{ synced: number }> => {
      if (permissionStatus !== "granted") {
        await requestPermissions();
      }

      setIsSyncing(true);
      setError(null);

      try {
        const endDate = new Date().toISOString();
        const startDate = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000).toISOString();
        const options: HealthInputOptions = { startDate, endDate, ascending: true };

        const samples = await fetchAllHealthKitSamples(options);
        const synced = await syncMutation.mutateAsync({ samples });

        setLastSyncAt(new Date());
        return synced;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Ошибка синхронизации";
        setError(msg);
        throw err;
      } finally {
        setIsSyncing(false);
      }
    },
    [permissionStatus, requestPermissions, syncMutation]
  );

  return { permissionStatus, requestPermissions, syncData, isSyncing, lastSyncAt, error };
}

// ─── HealthKit data fetchers ──────────────────────────────────────────────────

type SampleInput = {
  type: "hrv" | "rhr" | "sleep_stage" | "spo2" | "resp_rate" | "workout_hr" | "steps";
  value: number;
  unit?: string;
  source?: string;
  metadata?: Record<string, unknown>;
  recordedAt: string;
};

async function fetchAllHealthKitSamples(options: HealthInputOptions): Promise<SampleInput[]> {
  const results = await Promise.allSettled([
    fetchHRV(options),
    fetchRHR(options),
    fetchSleepStages(options),
    fetchSpO2(options),
    fetchRespRate(options),
    fetchWorkoutHR(options),
  ]);

  return results
    .filter((r): r is PromiseFulfilledResult<SampleInput[]> => r.status === "fulfilled")
    .flatMap((r) => r.value);
}

function fetchHRV(options: HealthInputOptions): Promise<SampleInput[]> {
  return new Promise((resolve) => {
    AppleHealthKit.getHeartRateVariabilitySamples(options, (err, results) => {
      if (err || !results) return resolve([]);
      resolve(
        results.map((r: HealthValue) => ({
          type: "hrv",
          value: r.value,
          unit: "ms",
          source: r.sourceName,
          recordedAt: r.startDate,
        }))
      );
    });
  });
}

function fetchRHR(options: HealthInputOptions): Promise<SampleInput[]> {
  return new Promise((resolve) => {
    AppleHealthKit.getRestingHeartRateSamples(options, (err, results) => {
      if (err || !results) return resolve([]);
      resolve(
        results.map((r: HealthValue) => ({
          type: "rhr",
          value: r.value,
          unit: "bpm",
          source: r.sourceName,
          recordedAt: r.startDate,
        }))
      );
    });
  });
}

function fetchSleepStages(options: HealthInputOptions): Promise<SampleInput[]> {
  return new Promise((resolve) => {
    AppleHealthKit.getSleepSamples(options, (err, results) => {
      if (err || !results) return resolve([]);

      const stageMap: Record<number, string> = {
        0: "awake",
        1: "light",
        2: "light",  // asleep (undifferentiated)
        3: "deep",
        4: "rem",
        5: "awake",  // awake in bed
      };

      resolve(
        results.map((r: { value: number; duration: number; startDate: string; sourceName?: string }) => {
          const startMs = new Date(r.startDate).getTime();
          const durationMinutes = r.duration / 60; // HealthKit gives seconds
          return {
            type: "sleep_stage" as const,
            value: durationMinutes,
            unit: "minutes",
            source: r.sourceName,
            metadata: { sleepStage: stageMap[r.value] ?? "light" },
            recordedAt: new Date(startMs).toISOString(),
          };
        })
      );
    });
  });
}

function fetchSpO2(options: HealthInputOptions): Promise<SampleInput[]> {
  return new Promise((resolve) => {
    AppleHealthKit.getOxygenSaturationSamples(options, (err, results) => {
      if (err || !results) return resolve([]);
      resolve(
        results.map((r: HealthValue) => ({
          type: "spo2",
          value: r.value * 100, // HealthKit returns 0–1
          unit: "%",
          source: r.sourceName,
          recordedAt: r.startDate,
        }))
      );
    });
  });
}

function fetchRespRate(options: HealthInputOptions): Promise<SampleInput[]> {
  return new Promise((resolve) => {
    AppleHealthKit.getRespiratoryRateSamples(options, (err, results) => {
      if (err || !results) return resolve([]);
      resolve(
        results.map((r: HealthValue) => ({
          type: "resp_rate",
          value: r.value,
          unit: "breaths/min",
          source: r.sourceName,
          recordedAt: r.startDate,
        }))
      );
    });
  });
}

function fetchWorkoutHR(options: HealthInputOptions): Promise<SampleInput[]> {
  return new Promise((resolve) => {
    AppleHealthKit.getHeartRateSamples(options, (err, results) => {
      if (err || !results) return resolve([]);
      resolve(
        results.map((r: HealthValue) => ({
          type: "workout_hr",
          value: r.value,
          unit: "bpm",
          source: r.sourceName,
          recordedAt: r.startDate,
        }))
      );
    });
  });
}
