# Project: WHOOP.RU

## Overview

Software-only iOS wellness app for Russian IT professionals. Calculates Recovery Score (0–100%),
Strain Score (0–21), and Sleep Score from Apple HealthKit data (HRV, RHR, sleep stages, SpO2,
resp rate). Delivers daily AI coaching in Russian via Claude Haiku. No proprietary hardware —
works with Apple Watch, Garmin, Polar via Apple Health.

**Tagline:** "Ваш спортивный аналитик"  
**Pricing:** Free (7-day history) | Pro 599₽/mo or 4990₽/yr (unlimited history + analytics)  
**Target:** IT professionals 25–40, Apple Watch users, burnout prevention.

## Problem & Solution

Russian IT professionals lack a Russian-language recovery analytics app that uses wearable data
for burnout prevention. WHOOP ($239/yr, US-only) is inaccessible. WHOOP.RU provides Recovery
Score, AI coaching in Russian, and personalized 30-day rolling baselines via Apple HealthKit —
software-only, no proprietary hardware required.

## Architecture

**Pattern:** Distributed Monolith (Monorepo) — Turborepo + pnpm workspaces.

```
whoop-ru/
├── apps/
│   ├── mobile/          ← React Native 0.73 + Expo SDK 50 (iOS)
│   └── web/             ← Next.js 14 App Router (backend API + webhooks + cron)
├── packages/
│   ├── algorithms/      ← Recovery/Strain/Sleep scoring (pure TypeScript)
│   ├── db/              ← Prisma schema + migrations + seed
│   └── trpc/            ← Shared AppRouter type export
└── docker-compose.yml   ← postgres + redis + web + worker
```

**Key data flows:**
- iOS app → HealthKit → `health.sync` tRPC → PostgreSQL → BullMQ → score compute
- Cron (04:00 MSK) → `/api/cron/daily-scores` → BullMQ nightly-batch → all active users
- iOS app → `coaching.today` tRPC → Claude Haiku API → cached response
- Apple → StoreKit webhook → `/api/webhooks/apple` → JWS verify → DB tier update

## Tech Stack

| Component | Technology |
|-----------|-----------|
| iOS App | React Native 0.73 + Expo SDK 50 |
| Navigation | expo-router v3 (file-based routes) |
| HealthKit | react-native-health |
| Auth | Clerk (@clerk/clerk-expo, @clerk/nextjs) |
| Backend | Next.js 14 App Router |
| API Layer | tRPC (fetch adapter) + superjson + Zod |
| ORM | Prisma |
| Database | PostgreSQL |
| Queue/Jobs | Redis + BullMQ (baseline-recompute, daily-scores) |
| Payments | StoreKit 2 (expo-in-app-purchases) |
| AI Coaching | Anthropic Claude Haiku API |
| Push Notifs | expo-notifications + APNS |
| Deploy (MVP) | Railway Hobby ~$20/mo |
| Monorepo | Turborepo + pnpm workspaces |

## Key Algorithms

All in `packages/algorithms/`:

```typescript
// Recovery Score (US-004)  — packages/algorithms/recovery.ts
RecoveryScore = HRV_score×0.40 + RHR_score×0.30 + Sleep_score×0.20 + RespRate_score×0.10
HRV_score   = normalize(current_hrv / baseline_hrv)   // higher = better
RHR_score   = normalize(baseline_rhr / current_rhr)   // inverted: lower RHR = better
normalize(x) = clamp(x, 0.5, 1.5) → rescale [0, 100]
Colors: ≥67 green (#22c55e) | 34-66 yellow (#eab308) | <34 red (#ef4444)
Baseline: rolling 30-day P50 per user | Fallback <7 days: HRV=45ms, RHR=65bpm

// Sleep Score (US-005)  — packages/algorithms/sleep.ts
SleepScore = Duration×0.40 + DeepSleep×0.25 + REM×0.25 + Efficiency×0.10

// Strain Score (US-006)  — packages/algorithms/strain.ts
StrainScore = Σ(zone_minutes × zone_weight) / (300/21)  — max=21
Weights: z2=0.5, z3=1.0, z4=2.0, z5=3.5, z6=5.0

// Baseline (US-007)  — packages/algorithms/baseline.ts
rolling 30-day P25/P50/P75 per user per metric
```

## Security Rules

⚠️ **These rules are non-negotiable:**
- Clerk JWT verified on **every** tRPC `protectedProcedure` — no exceptions
- iOS token storage: **Clerk SecureStore** only — never `AsyncStorage` or plaintext
- Apple StoreKit webhook: JWS signature verified + `exp` claim validated (replay prevention)
- Clerk webhook: Svix signature verification before any DB write
- Cron endpoints: `X-Cron-Secret` header required on all `/api/cron/*`
- Secrets: EAS Secrets for build-time injection — zero secrets in APK/IPA bundle
- Health data: never logged; only aggregated metrics stored in DB
- DB: Prisma parameterized queries only — no raw SQL interpolation
- Anthropic API: coaching text only, never raw health metrics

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

Key indexes: `health_samples(user_id, type, recorded_at)` · `daily_scores(user_id, date)` unique

## Parallel Execution Strategy

- Use `Task` tool for independent subtasks
- Run tests, linting, type-checking in parallel
- For complex features: spawn specialized agents
- Sprint independence: `packages/algorithms` ⟂ `apps/mobile` ⟂ `apps/web` are parallel

## Swarm Agents

| Scenario | Agents | Parallelism |
|----------|--------|-------------|
| New score algorithm | planner + architect + code-reviewer | Yes |
| iOS screen feature | planner + 2 implementation agents | Yes |
| Backend endpoint | 1 agent | No |
| Security review | code-reviewer + security sweep | Partial |

## Git Workflow

- Commit after each logical change
- Format: `type(scope): description`
- Types: feat, fix, refactor, test, docs, chore
- Scopes: mobile, web, algorithms, db, trpc

## Available Agents

| Agent | Purpose | Trigger Keywords |
|-------|---------|----------------|
| `@planner` | Feature breakdown using docs and algorithm templates | "plan", "implement", "how to build" |
| `@architect` | System design, tRPC/Prisma patterns, service boundaries | "architecture", "design", "schema" |
| `@code-reviewer` | Code quality, security, performance review | "review", "check", "audit" |
| `@tdd-guide` | TDD workflow for algorithms and tRPC procedures | "test", "TDD", "BDD", "gherkin" |

## Available Skills

| Skill | Purpose |
|-------|---------|
| `project-context` | Domain knowledge: HealthKit types, scoring algorithms, StoreKit patterns |
| `coding-standards` | TypeScript/React Native/Next.js conventions for this project |
| `testing-patterns` | Testing patterns derived from BDD scenarios in docs/test-scenarios.md |
| `security-patterns` | Clerk JWT, Apple webhook JWS, StoreKit validation patterns |
| `feature-navigator` | Navigate roadmap, suggest next tasks, update feature status |
| `sparc-prd-mini` | Full SPARC planning for new features |
| `explore` | Socratic questioning for product discovery |
| `goap-research-ed25519` | Research with GOAP A* methodology |
| `problem-solver-enhanced` | 9 modules + TRIZ problem solving |
| `requirements-validator` | INVEST/SMART validation for user stories |
| `brutal-honesty-review` | Post-implementation brutally honest review |

## Quick Commands

| Command | Description |
|---------|-------------|
| `/start` | Bootstrap full project from docs (monorepo + Docker + DB) |
| `/feature [name]` | Full feature lifecycle (PLAN → VALIDATE → IMPLEMENT → REVIEW) |
| `/go [feature]` | Smart pipeline selector (/plan or /feature), then auto-implement |
| `/run` or `/run mvp` | Autonomous MVP build loop |
| `/next` | Show sprint progress and next features to work on |
| `/plan [name]` | Lightweight implementation plan → docs/plans/ |
| `/test [scope]` | Generate/run tests for a feature or scope |
| `/deploy [env]` | Deploy to Railway environment |
| `/review [path]` | On-demand code review with code-reviewer agent |
| `/docs` | Generate bilingual RU/EN project documentation |
| `/myinsights [title]` | Capture development insight to knowledge base |

## 🔍 Development Insights (живая база знаний)

Index: [myinsights/1nsights.md](myinsights/1nsights.md) — check here FIRST before debugging.
⚠️ On error → grep the error string in the index → read only the matched detail file.
Capture new findings: `/myinsights [title]`

## 🔄 Feature Development Lifecycle

New features use the 4-phase lifecycle: `/feature [name]`
1. **PLAN** — sparc-prd-mini (with Gate + external skills) → `docs/features/<n>/sparc/`
2. **VALIDATE** — requirements-validator swarm → score ≥70
3. **IMPLEMENT** — parallel agents from validated docs
4. **REVIEW** — brutal-honesty-review swarm → fix all criticals

Available lifecycle skills in `.claude/skills/`:
- `sparc-prd-mini` (orchestrator, delegates to explore, goap-research-ed25519, problem-solver-enhanced)
- `explore` (Socratic questioning → Product Brief)
- `goap-research-ed25519` (GOAP A* + OODA → Research Findings)
- `problem-solver-enhanced` (9 modules + TRIZ → Solution Strategy)
- `requirements-validator` (INVEST/SMART validation)
- `brutal-honesty-review` (honest post-implementation review)

## 📋 Feature Roadmap

Roadmap: [.claude/feature-roadmap.json](.claude/feature-roadmap.json) — single source of truth.
Sprint progress and next steps are injected automatically at session start.
Quick check: `/next` | Full overview: ask "what should I work on?"
Mark done: `/next [feature-id]` | Update all: `/next update`

## 📝 Implementation Plans

Plans: [docs/plans/](docs/plans/) — lightweight implementation plans.
Create: `/plan <feature-name>` | List: `/plan list` | Mark done: `/plan done <slug>`
For full feature lifecycle (SPARC docs, 4 phases): `/feature <n>`

## 🚀 Automation Commands

- `/go [feature]` — auto-select pipeline (/plan, /feature) and implement
- `/run` or `/run mvp` — bootstrap + implement all MVP features in a loop
- `/run all` — bootstrap + implement ALL features
- `/docs` — generate bilingual documentation (RU/EN) in /README/
- `/docs update` — update existing documentation

## Resources

- [PRD.md](docs/PRD.md) — product requirements, pricing, success metrics
- [Specification.md](docs/Specification.md) — 13 user stories (US-001..013), 58 ACs, 5 NFRs
- [Architecture.md](docs/Architecture.md) — system design, DB schema, algorithms
- [validation-report.md](docs/validation-report.md) — 🟡 68/100, fix tracker F-01..F-10
- [test-scenarios.md](docs/test-scenarios.md) — 21 BDD/Gherkin scenarios
