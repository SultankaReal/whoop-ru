/**
 * useHealthKitBackground — registers HealthKit Background Delivery observers.
 *
 * Background Delivery allows iOS to wake the app when new HRV/sleep data
 * arrives from Apple Watch (even when the app is not in the foreground).
 *
 * Requirements:
 *   - Entitlement: com.apple.developer.healthkit.background-delivery
 *   - app.json: UIBackgroundModes includes "fetch"
 *   - Must be called once at app startup (in RootLayout)
 *
 * How it works:
 *   1. registerBackgroundObservers() registers observers for HRV, RHR, sleep
 *   2. When iOS wakes the app, the observer callback fires
 *   3. We fetch the new samples and sync to backend
 *
 * NOTE: Background Delivery is best-effort on iOS. Apple Watch syncs HRV
 * and sleep data in the morning (~6-8am). The observer fires within ~15 min
 * of new data arriving. This is why we also sync on foreground (pull-to-refresh).
 */

import { useEffect, useRef } from "react";
import AppleHealthKit, { HealthPermission } from "react-native-health";
import { Platform } from "react-native";

// Metrics that have meaningful background delivery value
const BACKGROUND_METRICS = [
  { permission: HealthPermission.HeartRateVariabilitySDNN, name: "HRV" },
  { permission: HealthPermission.RestingHeartRate, name: "RHR" },
  { permission: HealthPermission.SleepAnalysis, name: "Sleep" },
  { permission: HealthPermission.OxygenSaturation, name: "SpO2" },
] as const;

export function useHealthKitBackground(
  onNewData: () => Promise<void>
) {
  const registered = useRef(false);

  useEffect(() => {
    if (Platform.OS !== "ios" || registered.current) return;

    registerBackgroundObservers(onNewData);
    registered.current = true;

    return () => {
      // Observers are cleaned up by HealthKit automatically on process end
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

function registerBackgroundObservers(onNewData: () => Promise<void>) {
  for (const { permission, name } of BACKGROUND_METRICS) {
    try {
      // enableBackgroundDelivery subscribes to HealthKit updates in the background
      AppleHealthKit.enableBackgroundDelivery(
        { type: permission, frequency: AppleHealthKit.Constants.Observers.Hourly },
        (error: Error | null) => {
          if (error) {
            console.warn(`[HealthKit background] Failed to enable ${name}:`, error.message);
            return;
          }

          // Register observer — fires when new data is available
          AppleHealthKit.subscribeToChanges(
            { type: permission },
            (observerError: Error | null) => {
              if (observerError) {
                console.error(`[HealthKit observer] ${name} error:`, observerError.message);
                return;
              }

              console.log(`[HealthKit observer] New ${name} data — triggering sync`);
              onNewData().catch((err) => {
                console.error("[HealthKit observer] Sync failed:", err);
              });
            }
          );
        }
      );
    } catch (err) {
      // subscribeToChanges may not be available on all versions
      console.warn(`[HealthKit background] ${name} observer registration failed:`, err);
    }
  }
}
