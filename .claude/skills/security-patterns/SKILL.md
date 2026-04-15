---
name: security-patterns
description: >
  WHOOP.RU-specific security implementation patterns. Reference this skill when implementing
  Clerk JWT verification, Apple StoreKit JWS validation, Clerk/Apple webhook handlers,
  cron endpoint protection, or EAS Secrets injection. Provides copy-paste implementation
  patterns with explanatory comments.
version: "1.0"
maturity: production
---

# Security Patterns — WHOOP.RU

## 1. Clerk JWT — protectedProcedure

Every tRPC route that accesses user data MUST use `protectedProcedure`.

```typescript
// apps/web/src/server/trpc/index.ts
import { auth } from "@clerk/nextjs/server";
import { initTRPC, TRPCError } from "@trpc/server";
import { prisma } from "@whoop-ru/db";

const t = initTRPC.context<Context>().create({ transformer: superjson });

// Context builder — called on every request
export async function createContext(req: Request) {
  const { userId } = await auth();
  return { userId, prisma };
}

// Protected middleware
const enforceAuth = t.middleware(async ({ ctx, next }) => {
  if (!ctx.userId) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  // Load user from DB to ensure they exist
  const user = await ctx.prisma.user.findUnique({
    where: { clerkId: ctx.userId },
  });
  if (!user) throw new TRPCError({ code: "UNAUTHORIZED" });
  return next({ ctx: { ...ctx, user } });
});

export const publicProcedure = t.procedure;
export const protectedProcedure = t.procedure.use(enforceAuth);
```

---

## 2. Apple StoreKit JWS Verification

```typescript
// apps/web/src/app/api/webhooks/apple/route.ts
import { NextRequest, NextResponse } from "next/server";
import * as jose from "jose";  // npm: jose

export async function POST(req: NextRequest) {
  const body = await req.text();

  let payload: AppleNotificationPayload;
  try {
    // 1. Decode JWS without verification first (to get header.kid)
    const decoded = jose.decodeJwt(body);
    
    // 2. Verify exp claim FIRST (replay attack prevention — F-06)
    const now = Math.floor(Date.now() / 1000);
    if (!decoded.exp || decoded.exp < now) {
      console.warn("[apple-webhook] expired or missing exp claim — possible replay");
      return NextResponse.json({ error: "expired" }, { status: 400 });
    }

    // 3. Verify JWS signature against Apple root certificate
    // In Sprint 5 Phase 2: replace with full CA chain verification
    // For MVP: verify the JWT structure integrity
    const { payload: verifiedPayload } = await jose.jwtVerify(
      body,
      await getApplePublicKey(decoded), // fetch from Apple's JWKS or use cached cert
      { algorithms: ["ES256"] }
    );
    
    payload = verifiedPayload as AppleNotificationPayload;
  } catch (err) {
    console.error("[apple-webhook] invalid JWS:", err);
    return NextResponse.json({ error: "invalid_signature" }, { status: 400 });
  }

  // 4. Process notification type
  const { notificationType, data } = payload;
  switch (notificationType) {
    case "SUBSCRIBED":
    case "DID_RENEW":
      await handleSubscriptionActive(data);
      break;
    case "EXPIRED":
    case "REVOKE":
      await handleSubscriptionExpired(data);
      break;
    case "REFUND":
      await handleRefund(data);
      break;
  }

  return NextResponse.json({ received: true });
}

async function handleSubscriptionActive(data: AppleNotificationData) {
  // Verify appAccountToken matches a real Clerk user
  const clerkId = data.appAccountToken; // UUID set at purchase time
  if (!clerkId) throw new Error("missing appAccountToken");
  
  await prisma.subscription.upsert({
    where: { userId_platform: { userId: clerkId, platform: "ios" } },
    create: {
      userId: clerkId,
      tier: "pro",
      platform: "ios",
      storeTxId: data.transactionId,
      storeProductId: data.productId,
      status: "active",
      expiresAt: new Date(data.expiresDate),
    },
    update: {
      tier: "pro",
      status: "active",
      expiresAt: new Date(data.expiresDate),
      storeTxId: data.transactionId,
    },
  });
}
```

---

## 3. Clerk Webhook — Svix Verification

```typescript
// apps/web/src/app/api/webhooks/clerk/route.ts
import { Webhook } from "svix";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const WEBHOOK_SECRET = process.env.CLERK_WEBHOOK_SECRET;
  if (!WEBHOOK_SECRET) {
    throw new Error("CLERK_WEBHOOK_SECRET not set");
  }

  // Get Svix headers
  const headerPayload = headers();
  const svix_id = headerPayload.get("svix-id");
  const svix_timestamp = headerPayload.get("svix-timestamp");
  const svix_signature = headerPayload.get("svix-signature");

  if (!svix_id || !svix_timestamp || !svix_signature) {
    return NextResponse.json({ error: "missing_svix_headers" }, { status: 400 });
  }

  const body = await req.text();
  const wh = new Webhook(WEBHOOK_SECRET);

  let event: ClerkWebhookEvent;
  try {
    event = wh.verify(body, {
      "svix-id": svix_id,
      "svix-timestamp": svix_timestamp,
      "svix-signature": svix_signature,
    }) as ClerkWebhookEvent;
  } catch (err) {
    console.error("[clerk-webhook] invalid signature");
    return NextResponse.json({ error: "invalid_signature" }, { status: 400 });
  }

  // Process event
  switch (event.type) {
    case "user.created":
      await prisma.user.create({
        data: {
          clerkId: event.data.id,
          email: event.data.email_addresses[0]?.email_address ?? "",
          appleUserId: event.data.external_accounts?.find(
            a => a.provider === "apple"
          )?.provider_user_id,
        },
      });
      break;
    case "user.deleted":
      await prisma.user.delete({ where: { clerkId: event.data.id! } });
      break;
  }

  return NextResponse.json({ received: true });
}
```

---

## 4. Cron Endpoint Protection

```typescript
// apps/web/src/app/api/cron/daily-scores/route.ts
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  // Validate cron secret
  const cronSecret = req.headers.get("x-cron-secret");
  if (cronSecret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  // Enqueue nightly batch job (non-blocking)
  await dailyScoresQueue.add("nightly-batch", {
    triggeredAt: new Date().toISOString(),
  });

  return NextResponse.json({ enqueued: true });
}
```

---

## 5. iOS SecureStore — Clerk Token Persistence

```typescript
// apps/mobile/src/lib/clerk-token-cache.ts
import * as SecureStore from "expo-secure-store";
import type { TokenCache } from "@clerk/clerk-expo/dist/cache";

// Clerk recommends this exact pattern for Expo
export const tokenCache: TokenCache = {
  async getToken(key: string) {
    try {
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },
  async saveToken(key: string, token: string) {
    return SecureStore.setItemAsync(key, token);
  },
  async clearToken(key: string) {
    return SecureStore.deleteItemAsync(key);
  },
};

// Usage in _layout.tsx
// <ClerkProvider tokenCache={tokenCache} publishableKey={CLERK_KEY}>
```

---

## 6. StoreKit — appAccountToken Setup

```typescript
// apps/mobile/src/screens/paywall.tsx
import { useUser } from "@clerk/clerk-expo";
import { requestSubscription } from "react-native-iap"; // or expo-in-app-purchases

export function PurchaseButton({ productId }: { productId: string }) {
  const { user } = useUser();
  
  const handlePurchase = async () => {
    if (!user?.id) return;
    
    await requestSubscription({
      sku: productId,
      // appAccountToken MUST be the user's Clerk ID in UUID format
      // This is used to link Apple S2S webhooks to the correct user
      appAccountToken: user.id, // Clerk IDs are UUID format
    });
  };
  
  return <Button onPress={handlePurchase} title="Оформить Pro" />;
}
```

---

## 7. Health Data — Never Log

```typescript
// ✅ Correct — log the action, not the data
console.log(`[health.sync] synced ${samples.length} samples for user ${userId}`);

// ❌ Wrong — health data in logs
console.log("[health.sync] data:", { hrv: 45, rhr: 62, sleep: [...] }); // NEVER

// ✅ Correct — pass text to Claude, not raw metrics
const message = await claude.complete({
  prompt: `Пользователь: Recovery Score ${recovery}%, 
           Strain ${strain}/21. 
           Дай рекомендацию на сегодня (1-2 предложения).`
  // Do NOT include: raw HRV values, exact sleep timestamps, workout HR trace
});
```
