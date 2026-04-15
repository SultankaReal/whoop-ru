/**
 * Onboarding Screen 2: User Profile.
 * Collects age, sex, sport type for better personalization.
 */

import { View, Text, TouchableOpacity, StyleSheet, ScrollView, TextInput } from "react-native";
import { useRouter } from "expo-router";
import { useState } from "react";
import { trpc } from "@/lib/trpc";

const SPORT_TYPES = [
  { value: "runner", label: "Бег" },
  { value: "cyclist", label: "Велосипед" },
  { value: "strength", label: "Силовые" },
  { value: "general", label: "Общий фитнес" },
] as const;

type SportType = typeof SPORT_TYPES[number]["value"];
type Sex = "male" | "female" | "other";

export default function OnboardingProfileScreen() {
  const router = useRouter();
  const [age, setAge] = useState("");
  const [sex, setSex] = useState<Sex | null>(null);
  const [sportType, setSportType] = useState<SportType>("general");
  const updateProfile = trpc.auth.updateProfile.useMutation();

  async function handleContinue() {
    await updateProfile.mutateAsync({
      age: age ? parseInt(age, 10) : undefined,
      sex: sex ?? undefined,
      sportType,
    });
    router.push("/onboarding/first-score");
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Расскажите о себе</Text>
      <Text style={styles.subtitle}>Это поможет точнее рассчитать ваши нормы</Text>

      {/* Age */}
      <View style={styles.field}>
        <Text style={styles.label}>Возраст</Text>
        <TextInput
          style={styles.input}
          placeholder="32"
          placeholderTextColor="#4b5563"
          keyboardType="number-pad"
          value={age}
          onChangeText={setAge}
          maxLength={3}
        />
      </View>

      {/* Sex */}
      <View style={styles.field}>
        <Text style={styles.label}>Пол</Text>
        <View style={styles.pills}>
          {(["male", "female", "other"] as Sex[]).map((s) => (
            <TouchableOpacity
              key={s}
              style={[styles.pill, sex === s && styles.pillActive]}
              onPress={() => setSex(s)}
            >
              <Text style={[styles.pillText, sex === s && styles.pillTextActive]}>
                {s === "male" ? "Мужской" : s === "female" ? "Женский" : "Другой"}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Sport type */}
      <View style={styles.field}>
        <Text style={styles.label}>Основной вид активности</Text>
        <View style={styles.pills}>
          {SPORT_TYPES.map((st) => (
            <TouchableOpacity
              key={st.value}
              style={[styles.pill, sportType === st.value && styles.pillActive]}
              onPress={() => setSportType(st.value)}
            >
              <Text style={[styles.pillText, sportType === st.value && styles.pillTextActive]}>
                {st.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <TouchableOpacity
        style={[styles.btn, updateProfile.isPending && styles.btnDisabled]}
        onPress={handleContinue}
        disabled={updateProfile.isPending}
      >
        <Text style={styles.btnText}>
          {updateProfile.isPending ? "Сохраняем..." : "Продолжить"}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={() => router.push("/onboarding/first-score")}>
        <Text style={styles.skip}>Пропустить</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a0a" },
  content: { padding: 24, paddingTop: 64, paddingBottom: 40, gap: 24 },
  title: { fontSize: 28, fontWeight: "800", color: "#f9fafb" },
  subtitle: { fontSize: 15, color: "#9ca3af", marginTop: -16 },
  field: { gap: 10 },
  label: { color: "#e5e7eb", fontSize: 15, fontWeight: "600" },
  input: { backgroundColor: "#111827", borderRadius: 12, padding: 14, color: "#f9fafb", fontSize: 17, borderWidth: 1, borderColor: "#1f2937" },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pill: { paddingVertical: 10, paddingHorizontal: 18, borderRadius: 100, borderWidth: 1, borderColor: "#374151" },
  pillActive: { backgroundColor: "#1a56db", borderColor: "#1a56db" },
  pillText: { color: "#9ca3af", fontSize: 14 },
  pillTextActive: { color: "#fff", fontWeight: "600" },
  btn: { backgroundColor: "#1a56db", borderRadius: 14, paddingVertical: 16, alignItems: "center" },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: "#fff", fontSize: 17, fontWeight: "600" },
  skip: { color: "#4b5563", textAlign: "center", fontSize: 15 },
});
