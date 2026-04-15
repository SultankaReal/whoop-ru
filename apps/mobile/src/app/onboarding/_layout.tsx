import { Stack } from "expo-router";

export default function OnboardingLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#0a0a0a" } }}>
      <Stack.Screen name="permissions" />
      <Stack.Screen name="profile" />
      <Stack.Screen name="first-score" />
    </Stack>
  );
}
