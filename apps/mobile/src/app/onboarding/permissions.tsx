/**
 * Onboarding Screen 1: HealthKit Permissions.
 * The most critical conversion point — drop-off here = no product value.
 *
 * Design principle: explain WHY we need each data type before asking.
 */

import { View, Text, TouchableOpacity, StyleSheet, Alert, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useHealthKit } from "@/hooks/useHealthKit";

const DATA_POINTS = [
  { icon: "💓", label: "Вариабельность сердечного ритма (ВСР)", why: "Основа Recovery Score — чем выше ВСР, тем лучше восстановление" },
  { icon: "❤️", label: "Пульс в покое", why: "Повышенный пульс в покое = сигнал усталости" },
  { icon: "🌙", label: "Фазы сна (глубокий, REM)", why: "Рассчитываем качество сна, а не только продолжительность" },
  { icon: "🫁", label: "SpO₂ и частота дыхания", why: "Уточняют Recovery Score при активных тренировках" },
];

export default function OnboardingPermissionsScreen() {
  const router = useRouter();
  const { requestPermissions, permissionStatus } = useHealthKit();

  async function handleGrantAccess() {
    try {
      await requestPermissions();
      router.push("/onboarding/profile");
    } catch {
      Alert.alert(
        "Доступ отклонён",
        "Без данных Apple Health мы не сможем рассчитать Recovery Score. Вы можете изменить это в Настройки → Здоровье → Доступ к данным.",
        [
          { text: "Настройки", onPress: () => {} }, // link to Settings in Phase 2
          { text: "Продолжить без данных", onPress: () => router.push("/onboarding/profile") },
        ]
      );
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <Text style={styles.emoji}>🔒</Text>
        <Text style={styles.title}>Ваши данные — ваши</Text>
        <Text style={styles.subtitle}>
          Мы читаем данные из Apple Health, чтобы рассчитать Recovery Score.{"\n"}
          Они хранятся зашифрованными и никогда не продаются.
        </Text>
      </View>

      <View style={styles.dataList}>
        {DATA_POINTS.map((d) => (
          <View key={d.label} style={styles.dataItem}>
            <Text style={styles.dataIcon}>{d.icon}</Text>
            <View style={styles.dataText}>
              <Text style={styles.dataLabel}>{d.label}</Text>
              <Text style={styles.dataWhy}>{d.why}</Text>
            </View>
            <Ionicons name="checkmark-circle" color="#22c55e" size={20} />
          </View>
        ))}
      </View>

      <TouchableOpacity
        style={[styles.btn, permissionStatus === "requesting" && styles.btnDisabled]}
        onPress={handleGrantAccess}
        disabled={permissionStatus === "requesting"}
      >
        <Text style={styles.btnText}>
          {permissionStatus === "requesting" ? "Запрашиваем доступ..." : "Открыть Apple Health"}
        </Text>
      </TouchableOpacity>

      <Text style={styles.privacyNote}>
        Данные хранятся на серверах в России. Политика конфиденциальности →
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a0a" },
  content: { padding: 24, paddingTop: 64, paddingBottom: 40 },
  hero: { alignItems: "center", marginBottom: 32 },
  emoji: { fontSize: 48, marginBottom: 16 },
  title: { fontSize: 28, fontWeight: "800", color: "#f9fafb", textAlign: "center" },
  subtitle: { fontSize: 15, color: "#9ca3af", textAlign: "center", lineHeight: 22, marginTop: 12 },
  dataList: { gap: 16, marginBottom: 32 },
  dataItem: { flexDirection: "row", alignItems: "flex-start", gap: 12, backgroundColor: "#111827", borderRadius: 12, padding: 14 },
  dataIcon: { fontSize: 22, width: 28 },
  dataText: { flex: 1 },
  dataLabel: { color: "#e5e7eb", fontWeight: "600", fontSize: 14 },
  dataWhy: { color: "#6b7280", fontSize: 13, marginTop: 4, lineHeight: 18 },
  btn: { backgroundColor: "#1a56db", borderRadius: 14, paddingVertical: 16, alignItems: "center", marginBottom: 16 },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: "#fff", fontSize: 17, fontWeight: "600" },
  privacyNote: { color: "#4b5563", fontSize: 12, textAlign: "center" },
});
