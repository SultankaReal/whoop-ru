---
description: Bootstrap entire WHOOP.RU project from documentation. Generates monorepo skeleton,
  all packages, Docker configs, database schema, core modules, and basic tests.
  $ARGUMENTS: optional flags --skip-tests, --skip-seed, --dry-run.
---

# /start $ARGUMENTS

## Purpose

One-command project generation from documentation → working monorepo with `docker compose up`.

## Prerequisites

- Documentation in `docs/` directory (PRD.md, Specification.md, Architecture.md)
- Node.js 20+ and pnpm 9+ installed
- Docker + Docker Compose installed
- Git initialized

## Process

### Phase 1: Foundation (sequential — everything depends on this)

1. **Read all project docs** to build full context:
   - `docs/Architecture.md` → monorepo structure, Docker Compose, tech stack, DB schema
   - `docs/Specification.md` → data model, API endpoints, user stories, NFRs
   - `docs/PRD.md` → features, user personas, pricing tiers
   - `docs/validation-report.md` → known gaps (F-01..F-10), fix tracker
   - `docs/test-scenarios.md` → BDD scenarios for test stubs

2. **Generate root configs:**
   - `package.json` (Turborepo monorepo, pnpm workspaces)
   - `pnpm-workspace.yaml` (apps/*, packages/*)
   - `turbo.json` (build pipeline: build, test, lint, type-check)
   - `docker-compose.yml` (postgres, redis, web, worker services)
   - `.env.example` (DATABASE_URL, REDIS_URL, ANTHROPIC_API_KEY, CLERK_SECRET_KEY, CRON_SECRET, etc.)
   - `.gitignore`
   - `tsconfig.base.json` (strict: true, moduleResolution: node)

3. **Git commit:** `chore: project root configuration`

### Phase 2: Packages (parallel via Task tool ⚡)

Launch 5 parallel tasks:

#### Task A: packages/db ⚡

Read and use as source:
- `docs/Architecture.md` → DB schema section
- `docs/Specification.md` → data model details

Generate:
- `packages/db/package.json` (@whoop-ru/db)
- `packages/db/prisma/schema.prisma` (7 models: User, UserProfile, HealthSample, DailyScore, UserBaseline, Subscription, CoachingMessage)
- `packages/db/src/index.ts` (Prisma client export)
- `packages/db/scripts/seed.ts` (dev seed data)
- Initial migration: `npx prisma migrate dev --name init`

**Commits:** `chore(db): Prisma schema with all 7 tables and indexes`

#### Task B: packages/algorithms ⚡

Read and use as source:
- `docs/Architecture.md` → Key Algorithms section
- `docs/Specification.md` → US-004, US-005, US-006, US-007 algorithm specs

Generate:
- `packages/algorithms/package.json` (@whoop-ru/algorithms)
- `packages/algorithms/src/recovery.ts` (RecoveryScore: HRV×40% + RHR×30% + Sleep×20% + RespRate×10%)
- `packages/algorithms/src/sleep.ts` (SleepScore: Duration×40% + Deep×25% + REM×25% + Efficiency×10%)
- `packages/algorithms/src/strain.ts` (StrainScore: zone_minutes × weights, max=21)
- `packages/algorithms/src/baseline.ts` (rolling 30d P25/P50/P75, population defaults for <7 days)
- `packages/algorithms/src/utils.ts` (normalize: clamp(x,0.5,1.5) → rescale [0,100])
- `packages/algorithms/src/types.ts` (HealthMetrics, UserBaseline, ScoreResult interfaces)
- `packages/algorithms/src/index.ts` (barrel exports)
- `packages/algorithms/__tests__/recovery.test.ts` (unit tests for normalize, score computation, baseline fallback)
- `packages/algorithms/__tests__/strain.test.ts`
- `packages/algorithms/__tests__/sleep.test.ts`

**Commits:** `feat(algorithms): Recovery, Sleep, Strain, Baseline algorithms with tests`

#### Task C: packages/trpc ⚡

Read and use as source:
- `docs/Architecture.md` → tRPC router structure
- `docs/Specification.md` → endpoint signatures

Generate:
- `packages/trpc/package.json` (@whoop-ru/trpc)
- `packages/trpc/src/index.ts` (AppRouter type export)
- `packages/trpc/src/types.ts` (shared input/output types)

**Commits:** `chore(trpc): shared tRPC AppRouter type export`

#### Task D: apps/web ⚡

Read and use as source:
- `docs/Architecture.md` → Next.js structure, tRPC routers, Docker, security
- `docs/Specification.md` → all ACs, NFRs, webhook specs
- `docs/test-scenarios.md` → webhook and API test scenarios

Generate:
- `apps/web/package.json` (next, @clerk/nextjs, prisma, bullmq, zod, superjson)
- `apps/web/next.config.js`
- `apps/web/tsconfig.json`
- `apps/web/Dockerfile` (Node 20 Alpine)
- `apps/web/Dockerfile.worker` (worker process)
- `apps/web/src/app/api/trpc/[trpc]/route.ts` (tRPC fetch adapter)
- `apps/web/src/app/api/webhooks/apple/route.ts` (StoreKit S2S, JWS verification)
- `apps/web/src/app/api/webhooks/clerk/route.ts` (Svix verified)
- `apps/web/src/app/api/cron/daily-scores/route.ts` (X-Cron-Secret protected)
- `apps/web/src/server/trpc/index.ts` (router + context)
- `apps/web/src/server/trpc/routers/auth.ts`
- `apps/web/src/server/trpc/routers/health.ts` (sync + enqueue score)
- `apps/web/src/server/trpc/routers/scores.ts` (today, history, compute)
- `apps/web/src/server/trpc/routers/coaching.ts` (today with cache)
- `apps/web/src/server/queues/daily-scores.ts` (BullMQ queue factory)
- `apps/web/src/server/queues/baseline.ts`
- `apps/web/src/server/workers/daily-scores-worker.ts` (compute-user + nightly-batch)
- `apps/web/src/server/workers/baseline-worker.ts`
- `apps/web/src/server/workers/start-workers.ts` (unified entry point)
- `apps/web/src/server/scheduler.ts` (upsertJobScheduler for cron jobs)

**Commits:**
- `feat(web): tRPC routers for auth, health, scores, coaching`
- `feat(web): BullMQ workers for score computation and baseline recompute`
- `feat(web): Apple and Clerk webhook handlers with signature verification`

#### Task E: apps/mobile ⚡

Read and use as source:
- `docs/Architecture.md` → mobile structure, expo-router routes
- `docs/Specification.md` → US-001..003 (auth/onboarding), US-004..006 (scores UI)
- `docs/test-scenarios.md` → US-001 and US-011 scenarios for smoke tests

Generate:
- `apps/mobile/package.json` (expo, react-native, @clerk/clerk-expo, react-native-health, etc.)
- `apps/mobile/app.json` (Expo config, iOS bundle ID)
- `apps/mobile/eas.json` (EAS build profiles)
- `apps/mobile/tsconfig.json`
- `apps/mobile/src/app/_layout.tsx` (Clerk + foreground sync + background delivery)
- `apps/mobile/src/app/(auth)/sign-in.tsx`
- `apps/mobile/src/app/(tabs)/_layout.tsx`
- `apps/mobile/src/app/(tabs)/index.tsx` (Dashboard)
- `apps/mobile/src/app/(tabs)/sleep.tsx`
- `apps/mobile/src/app/(tabs)/strain.tsx`
- `apps/mobile/src/app/(tabs)/profile.tsx`
- `apps/mobile/src/app/onboarding/permissions.tsx`
- `apps/mobile/src/app/onboarding/profile.tsx`
- `apps/mobile/src/app/onboarding/first-score.tsx`
- `apps/mobile/src/components/RecoveryRing.tsx` (SVG ring with color coding)
- `apps/mobile/src/components/ScoreCard.tsx`
- `apps/mobile/src/hooks/useHealthKit.ts`
- `apps/mobile/src/hooks/useHealthKitBackground.ts`
- `apps/mobile/src/lib/trpc.ts` (tRPC client)

**Commits:**
- `feat(mobile): Expo app with auth, onboarding, and tab navigation`
- `feat(mobile): RecoveryRing and ScoreCard components`
- `feat(mobile): HealthKit sync hook with background delivery`

### Phase 3: Integration (sequential)

1. **Verify cross-package imports** (`@whoop-ru/db`, `@whoop-ru/algorithms`, `@whoop-ru/trpc`)
2. **Install all deps:** `pnpm install`
3. **Build packages:** `pnpm turbo build`
4. **Docker build:** `docker compose build`
5. **Start services:** `docker compose up -d`
6. **Database setup:**
   - `pnpm --filter @whoop-ru/db exec prisma migrate deploy`
   - `pnpm --filter @whoop-ru/db exec prisma db seed` (unless --skip-seed)
7. **Health check:** `curl http://localhost:3000/api/trpc/auth.me` (expect 401)
8. **Run tests:** `pnpm turbo test` (algorithms unit tests pass)
9. **Git commit:** `chore: verify docker integration and all services running`

### Phase 4: Finalize

1. Generate/update `README.md` with quick start instructions
2. Final git tag: `git tag v0.1.0-scaffold`
3. Report summary: files generated, services running, what needs manual attention

## Output

After /start completes:
```
whoop-ru/
├── apps/
│   ├── mobile/    (Expo 50 + React Native 0.73)
│   └── web/       (Next.js 14, tRPC, BullMQ workers)
├── packages/
│   ├── algorithms/ (Recovery, Sleep, Strain, Baseline + tests)
│   ├── db/        (Prisma schema, 7 tables, migration applied)
│   └── trpc/      (AppRouter type export)
├── docker-compose.yml (postgres, redis, web, worker running)
└── .env.example
```

## Flags

- `--skip-tests` — skip test file generation (faster, not recommended)
- `--skip-seed` — skip database seeding
- `--dry-run` — show plan without executing

## Error Recovery

If a task fails mid-generation:
- All completed phases are committed to git
- Re-run `/start` — it detects existing files and skips completed phases
- Or fix the issue manually and continue

## Swarm Agents Used

| Phase | Agents | Parallelism |
|-------|--------|-------------|
| Phase 1 | Main | Sequential |
| Phase 2 | 5 Task tools | ⚡ Parallel |
| Phase 3 | Main | Sequential |
| Phase 4 | Main | Sequential |
