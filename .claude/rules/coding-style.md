# Coding Style — WHOOP.RU

## General Principles

- TypeScript strict mode everywhere — `"strict": true` in all tsconfig.json
- Pure functions for algorithm logic (`packages/algorithms/`) — no side effects
- Zod schemas colocated with tRPC procedures for input validation
- No `any` types — use `unknown` with type guards instead

## Naming Conventions

### Files
- React Native components: `PascalCase.tsx` (e.g., `RecoveryRing.tsx`)
- Hooks: `useKebabCase.ts` → `useHealthKit.ts`, `useHealthKitBackground.ts`
- tRPC routers: `kebab-case.ts` → `health.ts`, `scores.ts`, `coaching.ts`
- Algorithm files: `kebab-case.ts` → `recovery.ts`, `strain.ts`, `baseline.ts`
- DB migrations: Prisma auto-generated timestamps

### Variables & Functions
- camelCase for variables and functions
- PascalCase for types, interfaces, classes, and React components
- UPPER_SNAKE_CASE for constants and env vars
- Prefix hooks with `use`: `useHealthKit`, `useScores`
- Prefix async functions that return queries with verb: `getScoresForUser`, `computeRecovery`

### tRPC Procedures
- `scores.today` — query for today's scores
- `scores.history` — query for historical scores
- `health.sync` — mutation to sync HealthKit data
- `coaching.today` — query for today's coaching message
- `auth.me` — query for current user profile

## Import Ordering

1. Node.js built-ins
2. External packages (React, Expo, tRPC, Prisma)
3. Internal packages (`@whoop-ru/db`, `@whoop-ru/algorithms`, `@whoop-ru/trpc`)
4. Relative imports (`./`, `../`)
5. Type imports (`import type { ... }`)

Always use named imports from `@whoop-ru/*` packages, not default imports.

## Code Organization

### packages/algorithms/
- Each score type in its own file: `recovery.ts`, `sleep.ts`, `strain.ts`, `baseline.ts`
- Types exported from `types.ts`
- All functions pure: `(inputs) => score` — no DB, no side effects
- Normalize utility shared in `utils.ts`

### apps/web/src/server/trpc/routers/
- One router per domain: `auth.ts`, `health.ts`, `scores.ts`, `coaching.ts`
- Protected procedures use `protectedProcedure` (includes `ctx.user`)
- Public procedures use `publicProcedure`
- Heavy computation dispatched to BullMQ queues, not inline

### apps/mobile/src/
- `app/` — expo-router file-based routes only
- `components/` — reusable UI components (RecoveryRing, ScoreCard)
- `hooks/` — custom hooks (useHealthKit, useHealthKitBackground)
- `lib/` — tRPC client, env configuration

## Known Gotchas

### TypeScript
- `moduleResolution: "node"` in tsconfig.base.json — not `"bundler"` (breaks CommonJS workers)
- Prisma client generation: run `pnpm --filter @whoop-ru/db exec prisma generate` after schema changes
- When casting request types in Next.js handlers: use `(req as unknown as CustomType)` not direct cast
- `BullMQ upsertJobScheduler()` is BullMQ v5+ API — not available in v4

### iOS / React Native
- `react-native-health` version: `^1.19.0` (1.21.0 does not exist on npm as of 2026-04)
- `@clerk/clerk-expo` version: `^2.x` — major version 2, not 1.x
- Background Delivery observers fire within ~15 min of Apple Watch data write (not instant)
- `Platform.OS !== 'ios'` guard REQUIRED in `useHealthKitBackground` — no-op on Android/web
- Use `registered.current` ref in background hooks to prevent duplicate observer registration

### Expo / Build
- EAS Secrets: `eas secret:create --scope project --name KEY --value val`
- `EXPO_PUBLIC_*` prefix required for variables accessible on client (Expo SDK 50+)
- TestFlight builds require a real device for HealthKit — simulator has no HealthKit support

### BullMQ
- Use `upsertJobScheduler()` for repeatable cron jobs (idempotent — prevents duplicate schedulers on restart)
- `deduplication: { id: "userId:date" }` on job options prevents duplicate score computation

### Prisma
- `skipDuplicates: true` in `createMany` for health_samples deduplication (AC-011.4)
- `daily_scores` has unique constraint on `(userId, date)` — use `upsert` not `create`
- `user_baselines` has unique constraint on `(userId, metricType)` — use `upsert`

### StoreKit / Apple
- `appAccountToken` in StoreKit purchase = user's Clerk ID (UUID format required)
- Apple sandbox webhooks fire to the same endpoint as production — distinguish by environment field
- JWS payload from Apple must be decoded in 3 parts (header.payload.signature)

## TypeScript Patterns

```typescript
// Protected tRPC procedure pattern
export const scoresRouter = router({
  today: protectedProcedure
    .input(z.object({ date: z.string().optional() }))
    .query(async ({ ctx, input }) => {
      // ctx.user is guaranteed by protectedProcedure
      const userId = ctx.user.id;
      // ...
    }),
});

// Algorithm function pattern (pure)
export function calculateRecoveryScore(
  current: HealthMetrics,
  baseline: UserBaseline
): RecoveryScore {
  // No side effects, no DB calls
  return { value, color, components };
}

// BullMQ worker pattern
worker.process('compute-user', async (job) => {
  const { userId, date } = job.data;
  const start = Date.now();
  // ... computation ...
  const elapsed = Date.now() - start;
  if (elapsed > 200) console.warn(`[worker] slow: ${elapsed}ms`);
});
```
