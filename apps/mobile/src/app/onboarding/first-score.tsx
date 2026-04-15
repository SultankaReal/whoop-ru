/**
 * Onboarding Screen 3: First Score (Aha Moment).
 * Syncs HealthKit data and shows the first Recovery Score.
 * This is the Aha Moment — user sees a real number for the first time.
 */

import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { trpc } from "@/lib/trpc";
import { useHealthKit } from "@/hooks/useHealthKit";
import { RecoveryRing } from "@/components/RecoveryRing";

export default function OnboardingFirstScoreScreen() {
  const router = useRouter();
  const { syncData, permissionStatus } = useHealthKit();
  const [syncDone, setSyncDone] = useState(false);

  const todayScores = trpc.scores.today.useQuery(undefined, { enabled: syncDone });
  const computeScore = trpc.scores.compute.useMutation();
  const utils = trpc.useUtils();

  useEffect(() => {
    async function loadFirstScore() {
      try {
        // Sync last 30 days for initial baseline
        await syncData(30);
        await computeScore.mutateAsync({});
        await utils.scores.today.invalidate();
        setSyncDone(true);
      } catch (err) {
        console.error("[first-score] sync error:", err);
        setSyncDone(true); // Show screen even without data
      }
    }

    if (permissionStatus === "granted") {
      loadFirstScore();
    } else {
      setSyncDone(true); // No permissions — show empty state
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [permissionStatus]);

  const recovery = todayScores.data?.recovery ?? null;
  const isLoading = !syncDone || todayScores.isLoading;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Ваш первый{"\n"}Recovery Score</Text>

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#1a56db" />
          <Text style={styles.loadingText}>
            Анализируем 30 дней данных Apple Health...
          </Text>
          <Text style={styles.loadingSubtext}>Это займёт несколько секунд</Text>
        </View>
      ) : (
        <View style={styles.scoreContainer}>
          <RecoveryRing score={recovery} size={220} />

          {recovery === null ? (
            <Text style={styles.noDataText}>
              Недостаточно данных для расчёта.{"\n"}
              Носите Apple Watch 7+ дней, чтобы накопить личный baseline.
            </Text>
          ) : (
            <Text style={styles.interpretation}>
              {recovery >= 67
                ? "Отличное восстановление! Вы готовы к интенсивной тренировке."
                : recovery >= 34
                  ? "Умеренное восстановление. Хороший день для средней нагрузки."
                  : "Организму нужен отдых. Приоритет — сон и восстановление."}
            </Text>
          )}
        </View>
      )}

      <TouchableOpacity
        style={[styles.btn, isLoading && styles.btnDisabled]}
        onPress={() => router.replace("/(tabs)")}
        disabled={isLoading}
      >
        <Text style={styles.btnText}>Открыть дашборд</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a0a", padding: 24, paddingTop: 64, paddingBottom: 40 },
  title: { fontSize: 32, fontWeight: "900", color: "#f9fafb", lineHeight: 40 },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center", gap: 16 },
  loadingText: { color: "#9ca3af", fontSize: 16, textAlign: "center" },
  loadingSubtext: { color: "#4b5563", fontSize: 14 },
  scoreContainer: { flex: 1, justifyContent: "center", alignItems: "center", gap: 24 },
  noDataText: { color: "#6b7280", textAlign: "center", fontSize: 15, lineHeight: 22 },
  interpretation: { color: "#9ca3af", textAlign: "center", fontSize: 16, lineHeight: 24, maxWidth: 280 },
  btn: { backgroundColor: "#1a56db", borderRadius: 14, paddingVertical: 16, alignItems: "center" },
  btnDisabled: { opacity: 0.5 },
  btnText: { color: "#fff", fontSize: 17, fontWeight: "600" },
});
