---
name: coding-standards
description: >
  WHOOP.RU-specific TypeScript, React Native, and Next.js coding standards. Covers
  TypeScript strict mode patterns, Zod schema co-location, tRPC procedure structure,
  Prisma upsert patterns, BullMQ deduplication, expo-router conventions, and the Known
  Gotchas section for version incompatibilities. Reference before writing any new code.
version: "1.0"
maturity: production
---

# Coding Standards — WHOOP.RU

## TypeScript

### Config (tsconfig.base.json)
```json
{
  "compilerOptions": {
    "strict": true,
    "moduleResolution": "node",  // NOT "bundler" — breaks CommonJS workers
    "module": "commonjs",
    "target": "ES2020",
    "lib": ["ES2020"],
    "skipLibCheck": true
  }
}
```

### No `any`
```typescript
// ❌
function processData(data: any) {}

// ✅
function processData(data: unknown) {
  if (!isHealthSample(data)) throw new Error('Invalid data');
}

// ✅ type guard
function isHealthSample(x: unknown): x is HealthSample {
  return typeof x === 'object' && x !== null && 'type' in x;
}
```

### Interface Naming
```typescript
// Types exported from packages/algorithms/src/types.ts
interface HealthMetrics { hrv: number; rhr: number; ... }
interface UserBaseline { hrv_p50: number; rhr_p50: number; ... }
interface RecoveryScore { value: number; color: RecoveryColor; components: RecoveryComponents }
interface SleepScore { value: number; stages: SleepStages }
interface StrainScore { value: number; zoneMinutes: ZoneMinutes }
```

---

## Zod Schemas (tRPC Input Validation)

Co-locate Zod schemas with procedures. Do not import schemas from mobile in web or vice versa.

```typescript
// apps/web/src/server/trpc/routers/health.ts
const HealthSampleSchema = z.object({
  type: z.enum(['hrv', 'rhr', 'sleep_stage', 'spo2', 'resp_rate', 'workout_hr', 'steps']),
  value: z.number(),
  unit: z.string(),
  source: z.string(),
  metadata: z.record(z.unknown()).optional(),
  recordedAt: z.string().datetime(), // ISO 8601
});

export const healthRouter = router({
  sync: protectedProcedure
    .input(z.object({
      samples: z.array(HealthSampleSchema).min(1).max(1000),
    }))
    .mutation(async ({ ctx, input }) => { ... }),
});
```

---

## tRPC Procedure Patterns

### Protected Procedure (standard for all user data)
```typescript
export const scoresRouter = router({
  today: protectedProcedure
    .input(z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    }))
    .query(async ({ ctx, input }) => {
      const date = input.date ?? todayIso();
      return ctx.prisma.dailyScore.findFirst({
        where: { userId: ctx.user.id, date },
        select: { recovery: true, strain: true, sleep: true, computedAt: true },
      });
    }),
    
  history: protectedProcedure
    .input(z.object({
      days: z.number().int().min(1).max(365),
    }))
    .query(async ({ ctx, input }) => {
      // Feature gate check
      if (ctx.tier === 'free' && input.days > 7) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Требуется Pro подписка' });
      }
      // ...
    }),
});
```

### Public Procedure (only for non-user-specific endpoints)
```typescript
export const authRouter = router({
  // Public — returns 401 if not logged in via Clerk, but doesn't throw at tRPC level
  me: publicProcedure.query(async ({ ctx }) => {
    if (!ctx.userId) return null;
    return ctx.prisma.user.findUnique({ where: { clerkId: ctx.userId } });
  }),
});
```

---

## Prisma Patterns

### Health Samples — Always skipDuplicates
```typescript
await ctx.prisma.healthSample.createMany({
  data: input.samples.map(s => ({
    userId: ctx.user.id,
    type: s.type,
    value: s.value,
    unit: s.unit,
    source: s.source,
    metadata: s.metadata,
    recordedAt: new Date(s.recordedAt),
  })),
  skipDuplicates: true,  // AC-011.4: deduplicate on (userId, type, recordedAt)
});
```

### Daily Scores — Always upsert
```typescript
await ctx.prisma.dailyScore.upsert({
  where: { userId_date: { userId, date } },  // unique constraint
  create: { userId, date, recovery, strain, sleep, components, computedAt: new Date() },
  update: { recovery, strain, sleep, components, computedAt: new Date() },
});
```

### Baselines — Always upsert
```typescript
await ctx.prisma.userBaseline.upsert({
  where: { userId_metricType: { userId, metricType } },  // unique constraint
  create: { userId, metricType, p25, p50, p75, sampleCount },
  update: { p25, p50, p75, sampleCount, updatedAt: new Date() },
});
```

### Select Only Needed Fields
```typescript
// ❌ Overfetch
const scores = await prisma.dailyScore.findMany({ where: { userId } });

// ✅ Select
const scores = await prisma.dailyScore.findMany({
  where: { userId },
  select: { date: true, recovery: true, strain: true, sleep: true },
  orderBy: { date: 'desc' },
  take: 30,
});
```

---

## BullMQ Patterns

### Idempotent Scheduler (repeatable cron)
```typescript
// apps/web/src/server/scheduler.ts
// upsertJobScheduler is BullMQ v5+ — NOT available in v4
await dailyScoresQueue.upsertJobScheduler(
  'nightly-batch-scheduler',
  { pattern: '0 1 * * *' },  // 04:00 MSK = 01:00 UTC
  { name: 'nightly-batch', data: {} }
);
```

### Job Deduplication
```typescript
// Prevents duplicate score computation if health.sync called twice
await dailyScoresQueue.add(
  'compute-user',
  { userId, date },
  {
    deduplication: { id: `${userId}:${date}` },
    // If a job with this ID is already queued or running, skip
  }
);
```

### Worker with Performance Logging
```typescript
const worker = new Worker('daily-scores', async (job) => {
  const start = Date.now();
  
  // ... compute scores ...
  
  const elapsed = Date.now() - start;
  if (elapsed > 200) {
    console.warn(`[worker] SLOW compute-user: ${elapsed}ms (userId=${job.data.userId})`);
  }
}, { concurrency: 10 });
```

---

## React Native / Expo Patterns

### HealthKit Hook (iOS-only guard)
```typescript
// apps/mobile/src/hooks/useHealthKit.ts
import { Platform } from 'react-native';
import AppleHealthKit from 'react-native-health';  // ^1.19.0

export function useHealthKit() {
  const isIos = Platform.OS === 'ios';
  
  const requestPermissions = async () => {
    if (!isIos) return; // no-op on Android/web
    return AppleHealthKit.initHealthKit(PERMISSIONS, callback);
  };
  
  return { requestPermissions, isIos };
}
```

### Background Delivery (prevent duplicate observers)
```typescript
// apps/mobile/src/hooks/useHealthKitBackground.ts
export function useHealthKitBackground(onNewData: () => void) {
  const registered = useRef(false);  // prevents duplicate registration
  
  useEffect(() => {
    if (!registered.current && Platform.OS === 'ios') {
      registered.current = true;
      AppleHealthKit.enableBackgroundDelivery(
        AppleHealthKit.Constants.Observers.HeartRateVariabilitySDNN,
        'immediate',
        (err) => { if (!err) onNewData(); }
      );
    }
    return () => {
      // Only disable if component truly unmounts (not just re-renders)
      // registered.current stays true — observer persists across re-renders
    };
  }, []);
}
```

### expo-router Navigation
```typescript
// ✅ Typed routes (Expo SDK 50+)
import { router } from 'expo-router';
router.push('/(tabs)/');
router.push('/onboarding/permissions');

// ❌ String paths that bypass type checking
router.push('/some/untyped/path');
```

### Clerk Token Cache Setup
```typescript
// apps/mobile/src/lib/clerk-token-cache.ts
import * as SecureStore from 'expo-secure-store';
import type { TokenCache } from '@clerk/clerk-expo/dist/cache';

export const tokenCache: TokenCache = {
  async getToken(key) { return SecureStore.getItemAsync(key); },
  async saveToken(key, token) { return SecureStore.setItemAsync(key, token); },
  async clearToken(key) { return SecureStore.deleteItemAsync(key); },
};
```

---

## Import Order Convention

```typescript
// 1. Node built-ins
import path from 'path';

// 2. External packages
import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { NextRequest } from 'next/server';

// 3. Internal packages (@whoop-ru/*)
import { prisma } from '@whoop-ru/db';
import { calculateRecoveryScore } from '@whoop-ru/algorithms';
import type { AppRouter } from '@whoop-ru/trpc';

// 4. Relative imports
import { protectedProcedure } from '../index';
import { todayIso } from '../../utils/date';

// 5. Type-only imports (last)
import type { RecoveryScore } from '@whoop-ru/algorithms';
```

---

## Version Pinning (Known Issues)

| Package | Correct Version | Problem with Other Versions |
|---------|----------------|----------------------------|
| `react-native-health` | `^1.19.0` | 1.21.0 doesn't exist on npm |
| `@clerk/clerk-expo` | `^2.x` | v1.x has different tokenCache API |
| `bullmq` | `^5.x` | v4 doesn't have `upsertJobScheduler` |
| `@trpc/server` | `^11.x` | v10 doesn't have `fetch` adapter for Next.js 14 |
| `expo` | `~50.0.0` | SDK 50 required for expo-router v3 |
| `next` | `^14.x` | Required for App Router + Server Actions |
