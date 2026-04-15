---
name: project-context
description: >
  WHOOP.RU domain knowledge reference. Contains HealthKit data types, recovery/sleep/strain
  algorithm specs, StoreKit 2 flow, BullMQ queue topology, Clerk auth patterns, and DB schema.
  Load this skill when working on any feature that touches algorithms, HealthKit sync,
  StoreKit subscriptions, or AI coaching.
version: "1.0"
maturity: production
---

# Project Context — WHOOP.RU Domain Knowledge

## Product

WHOOP.RU is a software-only iOS wellness app for Russian IT professionals. It reads health
data from Apple HealthKit (from any wearable that syncs to Apple Health), computes
Recovery/Sleep/Strain scores, and provides daily AI coaching in Russian.

**No proprietary hardware.** Works with Apple Watch, Garmin, Polar, Mi Band (via 3rd-party
HealthKit sync apps).

**Pricing:** Free (7-day history) | Pro 599₽/mo or 4990₽/yr

---

## HealthKit Data Types

```typescript
type HealthSampleType =
  | "hrv"           // Heart Rate Variability (ms) — SDNN method
  | "rhr"           // Resting Heart Rate (bpm)
  | "sleep_stage"   // "awake" | "rem" | "light" | "deep"
  | "spo2"          // Blood Oxygen Saturation (%)
  | "resp_rate"     // Respiratory Rate (breaths/min)
  | "workout_hr"    // Heart Rate during workout (bpm + zone metadata)
  | "steps"         // Step count
```

**HealthKit permissions required (iOS Info.plist):**
- `NSHealthShareUsageDescription` — reading all metrics above
- `NSHealthUpdateUsageDescription` — only needed if writing back

**Background Delivery:**
- Registered observers fire within ~15 minutes of new Apple Watch data
- `react-native-health` version `^1.19.0` (not 1.21.0 — doesn't exist on npm)
- Use `registered.current` ref guard to prevent duplicate observers

---

## Algorithms

All in `packages/algorithms/`. Pure TypeScript — no DB calls, no side effects.

### normalize(x: number): number
```typescript
// clamp x to [0.5, 1.5], then rescale to [0, 100]
function normalize(x: number): number {
  const clamped = Math.max(0.5, Math.min(1.5, x));
  return ((clamped - 0.5) / 1.0) * 100;
}
```

### Recovery Score (US-004)
```
RecoveryScore = HRV×40% + RHR×30% + Sleep×20% + RespRate×10%

HRV_score    = normalize(current_hrv / baseline_hrv_p50)   // higher = better
RHR_score    = normalize(baseline_rhr_p50 / current_rhr)   // INVERTED: lower is better
Sleep_score  = SleepScore (0–100)
RespRate_score = normalize(baseline_resp_p50 / current_resp) // INVERTED: lower is better

Colors: ≥67 → #22c55e (green) | 34–66 → #eab308 (yellow) | <34 → #ef4444 (red)
```

**Baseline fallback (<7 days of data):**
```typescript
const POPULATION_DEFAULTS = {
  hrv: 45,      // ms, general adult population
  rhr: 65,      // bpm
  resp_rate: 15, // breaths/min
};
```

### Sleep Score (US-005)
```
SleepScore = Duration×40% + DeepSleep×25% + REM×25% + Efficiency×10%

Duration_score  = normalize(total_sleep_hours / 8.0)
DeepSleep_score = normalize(deep_pct / 0.20)  // 20% deep = baseline
REM_score       = normalize(rem_pct / 0.25)   // 25% REM = baseline
Efficiency      = time_asleep / time_in_bed
```

### Strain Score (US-006)
```
StrainScore = Σ(zone_minutes × zone_weight) / normalization_factor  — max=21

HR Zones:
  z2: 50–60% HRmax → weight 0.5
  z3: 60–70% HRmax → weight 1.0
  z4: 70–80% HRmax → weight 2.0
  z5: 80–90% HRmax → weight 3.5
  z6: 90–100% HRmax → weight 5.0
  
normalization_factor = 300/21  (300 mins @ z6 = max strain)
UserProfile.max_hr used; fallback: 220 - age
```

### Baseline (US-007)
```
Rolling 30-day P25/P50/P75 per user per metric type
Requires minimum 7 days of data for personalized baseline
Below 7 days: use POPULATION_DEFAULTS
Weekly recalculation via BullMQ: baseline-recompute queue
```

---

## Database Schema

```typescript
// All Prisma model types
User {
  id: string (cuid)
  email: string
  appleUserId: string?
  clerkId: string (unique)
  createdAt: DateTime
}

UserProfile {
  userId: string (→ User)
  age: number (13–100)
  sex: "male" | "female" | "other"
  sportType: string
  timezone: string
  maxHr: number? // if null, use 220-age
}

HealthSample {
  id: string
  userId: string (→ User)
  type: HealthSampleType
  value: number
  unit: string
  source: string (e.g. "apple_watch", "garmin_via_health")
  metadata: Json? // sleep stage details, HR zone, etc.
  recordedAt: DateTime
  @@index([userId, type, recordedAt])
}

DailyScore {
  id: string
  userId: string (→ User)
  date: String (YYYY-MM-DD)
  recovery: number (0–100)
  strain: number (0–21)
  sleep: number (0–100)
  components: Json // { hrv_score, rhr_score, ... }
  computedAt: DateTime
  @@unique([userId, date])
}

UserBaseline {
  userId: string (→ User)
  metricType: HealthSampleType
  p25: number
  p50: number
  p75: number
  sampleCount: number
  updatedAt: DateTime
  @@unique([userId, metricType])
}

Subscription {
  userId: string (→ User)
  tier: "free" | "pro"
  platform: "ios" | "web"
  storeProductId: string?
  storeTxId: string?
  status: "active" | "expired" | "cancelled"
  expiresAt: DateTime?
  @@unique([userId, platform])
}

CoachingMessage {
  userId: string (→ User)
  date: String (YYYY-MM-DD)
  message: string
  scoreSnapshot: Json // { recovery, strain, sleep }
  model: string
  @@unique([userId, date])
}
```

---

## BullMQ Queue Topology

```
Queue: daily-scores (Redis)
├── Job: compute-user
│   data: { userId: string, date: string }
│   deduplication: `${userId}:${date}`
│   process: fetch samples → compute Recovery/Strain/Sleep → upsert DailyScore
│   SLA: <200ms (NFR-001)
│
└── Job: nightly-batch
    data: { triggeredAt: string }
    trigger: POST /api/cron/daily-scores (daily at 04:00 MSK)
    fan-out: one compute-user job per active user

Queue: baseline (Redis)
└── Job: recompute-baseline
    data: { userId: string }
    trigger: after 7+ days of data, or weekly
    deduplication: `baseline:${userId}`
    process: query 30d samples → compute P25/P50/P75 → upsert UserBaseline
```

---

## Clerk Auth

- Backend: `@clerk/nextjs` — `auth()` from `@clerk/nextjs/server` in tRPC context
- Mobile: `@clerk/clerk-expo@^2.x` — NOT v1.x (breaking changes in v2)
- Token cache: `expo-secure-store` via custom `tokenCache` object
- Sign-in methods: Email + Apple Sign In (OAuth)
- `ctx.user.id` in tRPC = Clerk user ID = `users.clerkId` in DB

---

## StoreKit 2 Flow

```
1. User taps "Оформить Pro" on paywall screen
2. Mobile: requestSubscription({ sku: productId, appAccountToken: clerkUserId })
3. Apple processes payment
4. Apple sends S2S webhook to POST /api/webhooks/apple
5. Backend: verify JWS + check exp claim
6. Backend: upsert subscriptions table
7. Backend: return tier="pro" in subsequent tRPC calls
8. Mobile: refetch user profile → show Pro UI
```

Product IDs:
- `com.whoopru.subscription.monthly` — 599₽/month
- `com.whoopru.subscription.yearly` — 4990₽/year

---

## AI Coaching

- Model: `claude-haiku-4-5-20251001` (fastest, cheapest)
- Prompt: Recovery score + Strain + Sleep in Russian, ask for 1-2 sentence recommendation
- Cache: store in `coaching_messages` with unique `(userId, date)` constraint
- Rate: one message per user per day
- NEVER include raw HRV/RHR values in the prompt — only computed scores

---

## Push Notifications

- Library: `expo-notifications` + APNS (Apple Push Notification Service)
- Type: morning notification with Recovery Score (~07:30 local time)
- Requires: APNS credentials in EAS Secrets
- Backend: `/api/cron/morning-push` triggers notification job
- Local fallback: schedule in-app notification when score computed

---

## Feature Gates

```typescript
// Free tier limits (AC-011.2, AC-011.3)
free: {
  history_days: 7,      // only 7 days of score history
  coaching: false,       // no AI coaching
  advanced_analytics: false,
}

pro: {
  history_days: Infinity,
  coaching: true,
  advanced_analytics: true,
}

// Gate check pattern (tRPC)
if (ctx.tier === 'free' && requestedDays > 7) {
  throw new TRPCError({ code: 'FORBIDDEN', message: 'Требуется Pro подписка' });
}
```
