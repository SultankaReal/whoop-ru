/**
 * Dashboard Screen — main screen users see every morning.
 * Shows Recovery Score (ring), Strain, Sleep, and AI coaching message.
 */

import { View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl } from "react-native";
import { useState, useCallback } from "react";
import { trpc } from "@/lib/trpc";
import { useHealthKit } from "@/hooks/useHealthKit";
import { RecoveryRing } from "@/components/RecoveryRing";
import { ScoreCard } from "@/components/ScoreCard";

export default function DashboardScreen() {
  const [refreshing, setRefreshing] = useState(false);
  const { syncData, isSyncing, lastSyncAt, error: syncError } = useHealthKit();

  const todayScores = trpc.scores.today.useQuery();
  const coaching = trpc.coaching.today.useQuery();
  const utils = trpc.useUtils();

  const handleSync = useCallback(async () => {
    setRefreshing(true);
    try {
      await syncData(7);
      await utils.scores.today.invalidate();
      await utils.coaching.today.invalidate();
    } finally {
      setRefreshing(false);
    }
  }, [syncData, utils]);

  const scores = todayScores.data;
  const recovery = scores?.recovery ?? null;
  const strain = scores?.strain ?? null;
  const sleep = scores?.sleep ?? null;
  const message = coaching.data?.message;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing || isSyncing}
          onRefresh={handleSync}
          tintColor="#1a56db"
        />
      }
    >
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerDate}>
          {new Date().toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" })}
        </Text>
        <Text style={styles.headerTitle}>Recovery</Text>
      </View>

      {/* Recovery Ring */}
      <View style={styles.ringContainer}>
        <RecoveryRing score={recovery} />
      </View>

      {/* AI Coaching Message */}
      {message && (
        <View style={styles.coaching}>
          <Text style={styles.coachingLabel}>Совет дня</Text>
          <Text style={styles.coachingText}>{message}</Text>
        </View>
      )}

      {/* Score Cards */}
      <View style={styles.cards}>
        <ScoreCard
          title="Нагрузка"
          value={strain !== null ? strain.toFixed(1) : "—"}
          subtitle="/21"
          color="#f97316"
          icon="🔥"
        />
        <ScoreCard
          title="Сон"
          value={sleep !== null ? Math.round(sleep).toString() : "—"}
          subtitle="%"
          color="#8b5cf6"
          icon="🌙"
        />
      </View>

      {/* Sync status */}
      <TouchableOpacity style={styles.syncBtn} onPress={handleSync} disabled={isSyncing}>
        <Text style={styles.syncText}>
          {isSyncing ? "Синхронизация..." : "Синхронизировать"}
        </Text>
        {lastSyncAt && (
          <Text style={styles.syncTime}>
            Обновлено {lastSyncAt.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}
          </Text>
        )}
      </TouchableOpacity>

      {syncError && <Text style={styles.errorText}>{syncError}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a0a" },
  content: { padding: 20, paddingTop: 56, paddingBottom: 40 },
  header: { marginBottom: 8 },
  headerDate: { color: "#6b7280", fontSize: 14, textTransform: "capitalize" },
  headerTitle: { color: "#e5e7eb", fontSize: 28, fontWeight: "800", marginTop: 4 },
  ringContainer: { alignItems: "center", marginVertical: 24 },
  coaching: {
    backgroundColor: "#111827",
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#1f2937",
  },
  coachingLabel: { color: "#6b7280", fontSize: 12, fontWeight: "600", marginBottom: 6, textTransform: "uppercase" },
  coachingText: { color: "#e5e7eb", fontSize: 15, lineHeight: 22 },
  cards: { flexDirection: "row", gap: 12, marginBottom: 20 },
  syncBtn: { alignItems: "center", paddingVertical: 16 },
  syncText: { color: "#1a56db", fontSize: 15 },
  syncTime: { color: "#4b5563", fontSize: 12, marginTop: 4 },
  errorText: { color: "#ef4444", textAlign: "center", marginTop: 8, fontSize: 13 },
});
