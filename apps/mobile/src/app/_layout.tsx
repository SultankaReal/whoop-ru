import { ClerkProvider, useAuth } from "@clerk/clerk-expo";
import { Stack, useRouter, useSegments } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as SecureStore from "expo-secure-store";
import { trpc, createTRPCClient } from "@/lib/trpc";
import { ENV } from "@/lib/env";
import { useHealthKit } from "@/hooks/useHealthKit";
import { useHealthKitBackground } from "@/hooks/useHealthKitBackground";

// Clerk token cache (required for persistent sessions)
const tokenCache = {
  async getToken(key: string) {
    try {
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },
  async saveToken(key: string, value: string) {
    return SecureStore.setItemAsync(key, value);
  },
  async clearToken(key: string) {
    return SecureStore.deleteItemAsync(key);
  },
};

export default function RootLayout() {
  return (
    <ClerkProvider
      publishableKey={ENV.CLERK_PUBLISHABLE_KEY}
      tokenCache={tokenCache}
    >
      <AuthenticatedLayout />
    </ClerkProvider>
  );
}

function AuthenticatedLayout() {
  const { getToken } = useAuth();
  const [queryClient] = useState(() => new QueryClient());
  const [trpcClient] = useState(() => createTRPCClient(getToken));

  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <AuthGuard />
      </QueryClientProvider>
    </trpc.Provider>
  );
}

function AuthGuard() {
  const { isLoaded, isSignedIn } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const utils = trpc.useUtils();
  const { syncData, permissionStatus } = useHealthKit();

  // Foreground sync: when app comes to foreground, pull last 2 days
  useEffect(() => {
    if (!isSignedIn || permissionStatus !== "granted") return;
    syncData(2).then(() => {
      utils.scores.today.invalidate();
    }).catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedIn]);

  // Background sync callback: called when iOS wakes us via Background Delivery
  const handleBackgroundData = useCallback(async () => {
    if (!isSignedIn) return;
    await syncData(1);
    await utils.scores.today.invalidate();
  }, [isSignedIn, syncData, utils]);

  // Register HealthKit background observers once signed in
  useHealthKitBackground(handleBackgroundData);

  useEffect(() => {
    if (!isLoaded) return;
    const inAuthGroup = segments[0] === "(auth)";
    if (!isSignedIn && !inAuthGroup) {
      router.replace("/(auth)/sign-in");
    } else if (isSignedIn && inAuthGroup) {
      router.replace("/(tabs)");
    }
  }, [isLoaded, isSignedIn, segments, router]);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="onboarding" />
    </Stack>
  );
}
