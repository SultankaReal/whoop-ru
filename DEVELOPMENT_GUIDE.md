# WHOOP.RU — Development Guide

> **For new contributors:** Read this first. It covers the development workflow,
> key tools, and how Claude Code instruments connect.

---

## Quick Start

```bash
# Prerequisites
node --version   # 20+
pnpm --version   # 9+
docker --version # 24+

# Bootstrap the full project
/start
```

The `/start` command reads all docs and generates the full monorepo skeleton,
runs `pnpm install`, starts Docker, applies DB migrations, and seeds dev data.

---

## Development Workflow

### 1. Start a New Feature

```
/feature <feature-name>
```

This runs the full 4-phase lifecycle:
1. **PLAN** — generates SPARC docs in `docs/features/<n>/sparc/`
2. **VALIDATE** — swarm of validators, score ≥70 required
3. **IMPLEMENT** — swarm of agents, modular parallel execution
4. **REVIEW** — brutal-honesty-review, all criticals fixed

### 2. Plan Without Full Feature Lifecycle

For smaller work that doesn't need full SPARC documentation:

```
/plan <feature-name>
```

Generates a lightweight implementation plan in `docs/plans/`. Use this for:
- Single-component additions
- tRPC endpoint additions
- Config changes
- Refactoring tasks

### 3. Smart Pipeline (Auto-select)

```
/go <feature-name>
```

Analyzes the request and auto-selects `/plan` (small) or `/feature` (complex), 
then implements without waiting for confirmation.

### 4. Full MVP Build

```
/run mvp
```

Autonomous loop: `/start` → implement all MVP features from `feature-roadmap.json`.

---

## Sprint Structure

Based on the PRD.md sprint plan:

| Sprint | Weeks | Focus |
|--------|-------|-------|
| Sprint 1 | 1–2 | Foundation: monorepo, DB, auth, HealthKit raw sync |
| Sprint 2 | 3–4 | Core algorithms: Recovery/Strain/Sleep + BullMQ workers |
| Sprint 3 | 5–6 | App UI: Dashboard, charts, AI coaching, push notifications |
| Sprint 4 | 7–8 | Monetisation: onboarding, StoreKit 2, paywall, feature gates |
| Sprint 5 | 9–10 | Polish + launch: beta test, App Store, Sentry, PostHog |

**Current status:** `/next` — shows what's done and what's next.

---

## Project Structure

```
whoop-ru/
├── apps/
│   ├── mobile/                   ← React Native 0.73 + Expo SDK 50
│   │   ├── src/app/              ← expo-router file-based routes
│   │   │   ├── (auth)/           ← sign-in screen
│   │   │   ├── (tabs)/           ← dashboard, sleep, strain, profile
│   │   │   └── onboarding/       ← 3-screen onboarding flow
│   │   ├── src/components/       ← RecoveryRing, ScoreCard
│   │   ├── src/hooks/            ← useHealthKit, useHealthKitBackground
│   │   └── src/lib/              ← tRPC client, token cache
│   └── web/                      ← Next.js 14 App Router
│       └── src/
│           ├── app/api/
│           │   ├── trpc/         ← tRPC fetch adapter
│           │   ├── webhooks/     ← apple (StoreKit), clerk (Svix)
│           │   └── cron/         ← daily-scores (X-Cron-Secret protected)
│           └── server/
│               ├── trpc/routers/ ← auth, health, scores, coaching
│               ├── queues/       ← BullMQ queue factories
│               └── workers/      ← daily-scores, baseline workers
├── packages/
│   ├── algorithms/               ← Pure TS: recovery.ts, sleep.ts, strain.ts, baseline.ts
│   ├── db/                       ← Prisma schema (7 tables), migrations, seed
│   └── trpc/                     ← Shared AppRouter type export
├── docs/
│   ├── PRD.md                    ← Product requirements
│   ├── Specification.md          ← 13 user stories, 58 ACs, 5 NFRs
│   ├── Architecture.md           ← System design, DB schema
│   ├── validation-report.md      ← 🟡 68/100, fix tracker F-01..F-10
│   ├── test-scenarios.md         ← 21 BDD/Gherkin scenarios
│   ├── features/                 ← Per-feature SPARC docs
│   └── plans/                    ← Lightweight implementation plans
├── .claude/
│   ├── commands/                 ← Slash commands
│   ├── agents/                   ← Specialized agents
│   ├── rules/                    ← Coding rules and conventions
│   ├── skills/                   ← Project + lifecycle skills
│   ├── hooks/                    ← feature-context.py (SessionStart)
│   ├── settings.json             ← Hooks configuration
│   └── feature-roadmap.json      ← Sprint/feature status
├── myinsights/                   ← Development knowledge base
├── docker-compose.yml
├── turbo.json
└── pnpm-workspace.yaml
```

---

## Key Commands Reference

| Command | When to Use |
|---------|------------|
| `/start` | Bootstrap project from scratch (one time) |
| `/feature <n>` | New feature with full SPARC lifecycle |
| `/go <n>` | Auto-select pipeline and implement |
| `/run mvp` | Autonomous MVP build |
| `/next` | Sprint progress and next tasks |
| `/plan <n>` | Lightweight implementation plan |
| `/test <scope>` | Generate or run tests |
| `/deploy staging` | Deploy to Railway staging |
| `/deploy prod` | Deploy to Railway production |
| `/review <path>` | On-demand code review |
| `/docs` | Generate bilingual documentation |
| `/myinsights <title>` | Capture development insight |

---

## Available Agents

| Agent | Invoke With | Best For |
|-------|------------|---------|
| `@planner` | "plan [feature]" | Breaking down features into tasks |
| `@architect` | "design [component]" | System design, schema changes, service boundaries |
| `@code-reviewer` | "review [path]" | Quality, security, performance review |
| `@tdd-guide` | "write tests for [feature]" | TDD workflow, BDD scenarios |

**Swarm pattern:**
```
# Parallel agents for complex features
Use Task tool with:
- Task 1: @planner — break down into modules
- Task 2: @architect — validate design against Architecture.md
- Task 3: implementation agents (one per independent module)
- Task 4 (after impl): @code-reviewer — review all changes
```

---

## Key Algorithms

All pure TypeScript in `packages/algorithms/`:

```
Recovery (US-004): HRV×40% + RHR×30% + Sleep×20% + RespRate×10%
Sleep    (US-005): Duration×40% + Deep×25% + REM×25% + Efficiency×10%
Strain   (US-006): zone_minutes × weights, max=21
Baseline (US-007): rolling 30-day P25/P50/P75 per metric
```

**NFR-001:** Score computation MUST be <200ms per user.

Verify after changes:
```bash
pnpm --filter @whoop-ru/algorithms test
# Benchmarks in __tests__/perf.test.ts
```

---

## Security Checklist

Before every PR:
- [ ] New tRPC routes use `protectedProcedure` (not `publicProcedure`)
- [ ] Webhook handlers verify signature before DB operations
- [ ] No secrets in source code or mobile bundle
- [ ] Health data not logged (no raw HRV/RHR/sleep in stdout)
- [ ] New secrets added to `.env.example` with placeholder values
- [ ] Prisma queries use parameterized form (no raw SQL interpolation)

See [.claude/rules/security.md](.claude/rules/security.md) and
[.claude/rules/secrets-management.md](.claude/rules/secrets-management.md) for full rules.

---

## Debug & Insights

### When you hit an error
```bash
# 1. Check knowledge base first
grep -i "ERROR_STRING" myinsights/1nsights.md

# 2. If match found → read detail file
cat myinsights/INS-NNN-slug.md

# 3. If no match → debug normally → capture insight after
/myinsights <title>
```

### Common Issues (pre-documented)
- `react-native-health` version → see coding-style.md Known Gotchas
- `moduleResolution: "bundler"` breaks workers → use `"node"`
- Background Delivery timing → 15 min delay is normal

---

## Testing Strategy

| Layer | Tool | Location |
|-------|------|---------|
| Algorithm unit tests | Vitest | `packages/algorithms/__tests__/` |
| tRPC integration tests | Vitest + test DB | `apps/web/__tests__/` |
| iOS smoke tests | Detox | `apps/mobile/e2e/` |
| BDD scenarios reference | Gherkin (manual) | `docs/test-scenarios.md` |

```bash
# Run all tests
pnpm turbo test

# Watch mode for algorithms
pnpm --filter @whoop-ru/algorithms test --watch

# Single file
pnpm --filter @whoop-ru/algorithms exec vitest recovery.test.ts
```

---

## Deployment

### Railway (MVP)

```bash
# Staging
/deploy staging

# Production (requires confirmation)
/deploy prod
```

Manual steps:
1. Merge to `main`
2. Railway auto-deploys on push to `main` (set up Railway GitHub integration)
3. Run migration: `railway run pnpm --filter @whoop-ru/db exec prisma migrate deploy`

### Environment Variables

See [.claude/rules/secrets-management.md](.claude/rules/secrets-management.md) for the full
secrets inventory and how to add/rotate secrets in Railway and EAS.

---

## Validation Report Fixes

Outstanding gaps from Phase 2 validation (docs/validation-report.md):

| ID | Priority | Description | Sprint |
|----|---------|-------------|--------|
| F-01 | HIGH | Add resp_rate explanation to onboarding (AC-002.4) | Sprint 1 |
| F-02 | MEDIUM | Define Pro upgrade prompt component | Sprint 4 |
| F-03 | MEDIUM | Define fallback coaching messages (3 recovery bands) | Sprint 3 |
| F-05 | HIGH | Push notification backend architecture | Sprint 3 |
| F-06 | HIGH | Apple webhook replay prevention (`exp` claim) | Sprint 2 |
| F-09 | MEDIUM | Rate limiting for tRPC + webhooks | Sprint 4 |

Fix these as part of the relevant sprint. See full tracker in `docs/validation-report.md`.

---

## Contact & Resources

- Product: [docs/PRD.md](docs/PRD.md)
- API spec: [docs/Specification.md](docs/Specification.md)  
- Architecture: [docs/Architecture.md](docs/Architecture.md)
- Test scenarios: [docs/test-scenarios.md](docs/test-scenarios.md)
- Knowledge base: [myinsights/1nsights.md](myinsights/1nsights.md)
