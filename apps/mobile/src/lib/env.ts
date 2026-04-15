/**
 * Environment configuration for the mobile app.
 * Values are baked in at build time via expo-constants or EAS Secrets.
 */
import Constants from "expo-constants";

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string>;

export const ENV = {
  API_URL: extra.API_URL ?? "http://localhost:3000",
  CLERK_PUBLISHABLE_KEY: extra.CLERK_PUBLISHABLE_KEY ?? "",
} as const;
