import { Stack } from "expo-router";

export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#0a0a0a" } }}>
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="sign-in-email" />
      <Stack.Screen name="sign-up" />
    </Stack>
  );
}
