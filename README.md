# WHOOP.RU

**Software-only iOS wellness app for Russian IT professionals.**

Recovery Score · Strain Score · Sleep Score · AI coaching in Russian.
Works with any wearable that syncs to Apple Health — no proprietary hardware needed.

> Аналог WHOOP без подписки $239/год. Ваш спортивный аналитик.

---

## Quick Start

```bash
# Prerequisites: Node 20+, pnpm 9+, Docker 24+
/start   # Bootstrap full project from docs
```

See [DEVELOPMENT_GUIDE.md](DEVELOPMENT_GUIDE.md) for the full developer guide.

---

## What It Does

| Feature | Description |
|---------|------------|
| **Recovery Score** | HRV×40% + RHR×30% + Sleep×20% + RespRate×10%, personalized 30-day baseline |
| **Strain Score** | HR zone minutes × weights (0–21 scale) |
| **Sleep Score** | Duration + Deep% + REM% + Efficiency |
| **AI Coaching** | Daily 1-2 sentence recommendation in Russian via Claude Haiku |
| **Morning Push** | Recovery Score notification at ~07:30 local time |
| **Pro Subscription** | 599₽/mo or 4990₽/yr via StoreKit 2 |

**Free tier:** 7-day history · **Pro:** unlimited history + AI coaching + analytics

---

## Tech Stack

```
iOS App      React Native 0.73 + Expo SDK 50 + expo-router v3
HealthKit    react-native-health (Apple Watch, Garmin, Polar via Apple Health)
Auth         Clerk (@clerk/clerk-expo v2)
Backend      Next.js 14 App Router + tRPC + Zod + superjson
Database     PostgreSQL + Prisma
Queue        Redis + BullMQ (score compute + baseline workers)
Payments     StoreKit 2 (expo-in-app-purchases)
AI           Anthropic Claude Haiku API
Deploy       Railway (~$20/mo for MVP)
Monorepo     Turborepo + pnpm workspaces
```

---

## Project Structure

```
whoop-ru/
├── apps/
│   ├── mobile/          ← React Native + Expo (iOS)
│   └── web/             ← Next.js 14 (backend + webhooks + workers)
├── packages/
│   ├── algorithms/      ← Pure TS: Recovery/Strain/Sleep/Baseline
│   ├── db/              ← Prisma schema (7 tables) + migrations
│   └── trpc/            ← Shared AppRouter types
├── docs/
│   ├── PRD.md           ← Product requirements
│   ├── Specification.md ← 13 user stories, 58 ACs
│   ├── Architecture.md  ← System design
│   └── test-scenarios.md← 21 BDD scenarios
└── docker-compose.yml   ← postgres + redis + web + worker
```

---

## Development Commands

```bash
/start              # Bootstrap project (one time)
/next               # Sprint progress + suggested next task
/go <feature>       # Auto-select pipeline and implement
/feature <name>     # Full SPARC lifecycle (4 phases)
/plan <name>        # Lightweight implementation plan
/test algorithms    # Run algorithm unit tests
/deploy staging     # Deploy to Railway staging
/myinsights <title> # Capture development insight
```

---

## Recovery Score Algorithm

```
RecoveryScore = HRV×40% + RHR×30% + SleepScore×20% + RespRate×10%

normalize(x) = clamp(x, 0.5, 1.5) → rescale to [0, 100]
HRV_score    = normalize(current_hrv / baseline_hrv_p50)
RHR_score    = normalize(baseline_rhr_p50 / current_rhr)  ← inverted

Colors: ≥67% green · 34–66% yellow · <34% red
Baseline: rolling 30-day P50 · Fallback (<7 days): population norms
```

All algorithms in `packages/algorithms/`. Pure TypeScript, no side effects, <200ms per user.

---

## Sprint Plan

| Sprint | Weeks | Focus |
|--------|-------|-------|
| 1 | 1–2 | Foundation: monorepo, DB, auth, HealthKit |
| 2 | 3–4 | Algorithms: Recovery/Strain/Sleep + BullMQ workers |
| 3 | 5–6 | App UI: Dashboard, charts, AI coaching, push |
| 4 | 7–8 | Monetisation: StoreKit 2, paywall, feature gates |
| 5 | 9–10 | Polish + App Store launch |

Current status: `/next`

---

## Security

- Clerk JWT verified on every tRPC `protectedProcedure`
- Apple webhook JWS verified + `exp` claim for replay prevention
- Clerk webhook Svix signature verification
- iOS tokens: `expo-secure-store` only — never `AsyncStorage`
- Health data never logged; only aggregated scores stored
- Zero secrets in source code (Railway Secrets + EAS Secrets)

---

## Documentation

- [docs/PRD.md](docs/PRD.md) — product requirements, pricing, personas
- [docs/Specification.md](docs/Specification.md) — user stories, ACs, NFRs
- [docs/Architecture.md](docs/Architecture.md) — system design, DB schema
- [docs/validation-report.md](docs/validation-report.md) — 🟡 68/100, fix tracker
- [DEVELOPMENT_GUIDE.md](DEVELOPMENT_GUIDE.md) — developer onboarding
- [CLAUDE.md](CLAUDE.md) — Claude Code project context
