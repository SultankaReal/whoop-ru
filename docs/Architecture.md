# Architecture: WHOOP.RU

**Pattern:** Distributed Monolith (Monorepo)  
**Date:** 2026-04-15

---

## C4 Level 1: System Context

```
[iOS User] → [WHOOP.RU iOS App] → [WHOOP.RU API (Next.js)]
                                        ↓
                               [PostgreSQL + Redis]
                               [Anthropic Claude API]
                               [Clerk Auth]
                               [Apple App Store (StoreKit)]
```

---

## C4 Level 2: Container Diagram

```
┌─────────────────────────────────────────────────────┐
│  iOS App (React Native 0.73 + Expo SDK 50)          │
│  ├── expo-router v3 (file-based navigation)         │
│  ├── react-native-health (HealthKit bridge)          │
│  ├── expo-notifications (push)                       │
│  ├── expo-in-app-purchases / StoreKit 2              │
│  ├── @clerk/clerk-expo (auth)                        │
│  └── tRPC client + React Query                       │
└─────────────────┬───────────────────────────────────┘
                  │ HTTPS / tRPC (superjson, bearer JWT)
┌─────────────────▼───────────────────────────────────┐
│  Next.js 14 App Router (apps/web)                   │
│  ├── /api/trpc/[trpc]   ← tRPC fetch adapter        │
│  ├── /api/webhooks/apple ← StoreKit S2S notifications│
│  ├── /api/webhooks/clerk ← User lifecycle sync       │
│  ├── /api/cron/daily-scores ← Railway cron trigger  │
│  └── Middleware: Clerk auth (JWT verification)       │
└─────────────────┬───────────────────────────────────┘
                  │
       ┌──────────┴──────────┐
       ▼                     ▼
┌──────────────┐    ┌──────────────────┐
│  PostgreSQL  │    │  Redis (BullMQ)  │
│  (Prisma ORM)│    │  Queues:         │
│              │    │  - baseline-recompute
└──────────────┘    │  - daily-scores  │
                    └──────────────────┘
                           ▲
              ┌────────────┘
              │
┌─────────────┴────────────────────────────────────────┐
│  Worker Process (separate container)                  │
│  ├── baseline-worker.ts    ← BullMQ consumer         │
│  ├── daily-scores-worker.ts ← BullMQ consumer        │
│  └── scheduler.ts          ← BullMQ repeatable crons │
└──────────────────────────────────────────────────────┘
```

---

## Monorepo Structure

```
whoop-ru/                          ← Turborepo root
├── apps/
│   ├── mobile/                   ← React Native + Expo (iOS)
│   │   └── src/
│   │       ├── app/              ← expo-router file-based routes
│   │       │   ├── (auth)/       ← sign-in, sign-up
│   │       │   ├── (tabs)/       ← dashboard, sleep, strain, profile
│   │       │   └── onboarding/   ← permissions, profile, first-score
│   │       ├── components/       ← RecoveryRing, ScoreCard
│   │       ├── hooks/            ← useHealthKit, useHealthKitBackground
│   │       └── lib/              ← trpc client, env
│   └── web/                      ← Next.js 14 (backend)
│       └── src/
│           ├── app/api/          ← tRPC, webhooks, cron
│           ├── server/trpc/      ← router, procedures
│           │   └── routers/      ← auth, health, scores, coaching
│           ├── server/queues/    ← BullMQ queue factories
│           └── server/workers/   ← consumers + scheduler
├── packages/
│   ├── algorithms/               ← Recovery, Strain, Sleep, Baseline (pure TS)
│   ├── db/                       ← Prisma schema + migrations + seed
│   └── trpc/                     ← AppRouter type export
├── docker-compose.yml            ← postgres + redis + web + worker
└── turbo.json                    ← build pipeline
```

---

## Database Schema

```sql
users               (id, email, apple_user_id, clerk_id, created_at)
user_profiles       (user_id, age, sex, sport_type, timezone, max_hr)
health_samples      (user_id, type, value, unit, source, metadata, recorded_at)
                    -- types: hrv | rhr | sleep_stage | spo2 | resp_rate | workout_hr | steps
daily_scores        (user_id, date, recovery, strain, sleep, components, computed_at)
user_baselines      (user_id, metric_type, p25, p50, p75, sample_count)
subscriptions       (user_id, tier, platform, store_product_id, store_tx_id, status, expires_at)
coaching_messages   (user_id, date, message, score_snapshot, model)
```

**Key indexes:**
- `health_samples(user_id, type, recorded_at)` — primary query path for score computation
- `daily_scores(user_id, date)` — unique constraint + history queries
- `user_baselines(user_id, metric_type)` — unique constraint

---

## Key Algorithms (packages/algorithms)

### Recovery Score
```
RecoveryScore = HRV×0.40 + RHR×0.30 + Sleep×0.20 + RespRate×0.10
normalize(x) = clamp(x, 0.5, 1.5) → rescale [0, 100]
HRV_score   = normalize(current / baseline)         // higher = better
RHR_score   = normalize(baseline / current)         // inverted: lower RHR = better
Baseline = rolling 30-day P50 per user
Colors: ≥67 green | 34–66 yellow | <34 red
```

### Sleep Score
```
SleepScore = Duration×0.40 + DeepSleep×0.25 + REM×0.25 + Efficiency×0.10
Duration  = clamp(actual/recommended, 0, ~1.3) → 0–100
Deep      = min(100, (deepRatio / 0.175) × 100)  // target 17.5%
REM       = min(100, (remRatio / 0.225) × 100)   // target 22.5%
```

### Strain Score
```
StrainScore = sum(zone_minutes × zone_weight) / (300/21)
Zone weights: z1=0 z2=0.5 z3=1.0 z4=2.0 z5=3.5 z6=5.0
Max = 21 (peak effort)
```

---

## Security Architecture

| Concern | Solution |
|---------|---------|
| API auth | Clerk JWT verified on every tRPC protected procedure |
| HealthKit data | Never logged; only aggregated metrics stored |
| Apple webhook | JWS payload parsing; full APNS cert verification in Phase 2 |
| Clerk webhook | Svix signature verification |
| Cron endpoints | X-Cron-Secret header required |
| Mobile secrets | EAS Secrets (build-time injection); no secrets in APK/IPA |
| DB | Prisma parameterized queries (no SQL injection surface) |

---

## Infrastructure (MVP)

| Service | Provider | Cost |
|---------|---------|------|
| Next.js API | Railway (Hobby) | $5/mo |
| PostgreSQL | Railway managed | $5/mo |
| Redis | Railway managed | $5/mo |
| Worker | Railway service | $5/mo |
| Total | | ~$20/mo |

**Phase 2:** Migrate to HOSTKEY VPS (GPU for vLLM) at ~$80/mo.

---

## Deployment Flow

```
git push → GitHub Actions → Docker build → Railway deploy
                                              ↓
                                    pnpm --filter @whoop-ru/db db:migrate:deploy
                                    then rolling restart
```
