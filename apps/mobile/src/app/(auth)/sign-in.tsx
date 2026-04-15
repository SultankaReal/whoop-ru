import { useSignIn, useSSO } from "@clerk/clerk-expo";
import { useRouter } from "expo-router";
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from "react-native";
import { useState } from "react";

export default function SignInScreen() {
  const { signIn, isLoaded: signInLoaded } = useSignIn();
  const { startSSOFlow } = useSSO();
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleAppleSignIn() {
    if (!signInLoaded) return;
    setLoading(true);
    try {
      const { createdSessionId, setActive } = await startSSOFlow({
        strategy: "oauth_apple",
        redirectUrl: "whoopru://oauth-callback",
      });

      if (createdSessionId) {
        await setActive?.({ session: createdSessionId });
        router.replace("/(tabs)");
      }
    } catch (err) {
      Alert.alert("Ошибка входа", "Не удалось войти через Apple. Попробуйте ещё раз.");
      console.error("[sign-in] Apple SSO error:", err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.logo}>WHOOP.RU</Text>
        <Text style={styles.tagline}>Ваш спортивный аналитик</Text>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          style={[styles.appleBtn, loading && styles.disabled]}
          onPress={handleAppleSignIn}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.appleBtnText}> Войти через Apple</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.emailBtn}
          onPress={() => router.push("/(auth)/sign-in-email")}
        >
          <Text style={styles.emailBtnText}>Войти по email</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => router.push("/(auth)/sign-up")}>
          <Text style={styles.link}>Нет аккаунта? Создать</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a0a", justifyContent: "space-between", padding: 32 },
  header: { flex: 1, justifyContent: "center", alignItems: "center" },
  logo: { fontSize: 40, fontWeight: "900", color: "#1a56db", letterSpacing: 2 },
  tagline: { fontSize: 16, color: "#9ca3af", marginTop: 8 },
  actions: { gap: 12 },
  appleBtn: { backgroundColor: "#fff", borderRadius: 14, paddingVertical: 16, alignItems: "center" },
  appleBtnText: { fontSize: 17, fontWeight: "600", color: "#0a0a0a" },
  emailBtn: { borderWidth: 1, borderColor: "#374151", borderRadius: 14, paddingVertical: 16, alignItems: "center" },
  emailBtnText: { fontSize: 17, fontWeight: "500", color: "#e5e7eb" },
  link: { textAlign: "center", color: "#1a56db", fontSize: 15, marginTop: 8 },
  disabled: { opacity: 0.6 },
});
