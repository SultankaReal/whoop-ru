---
name: testing-patterns
description: >
  WHOOP.RU testing patterns derived from docs/test-scenarios.md BDD scenarios.
  Covers Vitest unit tests for algorithms, tRPC integration tests, React Native
  component tests, and performance benchmarks. Reference when writing tests or
  implementing TDD for algorithms, tRPC endpoints, or webhook handlers.
version: "1.0"
maturity: production
---

# Testing Patterns — WHOOP.RU

## Test Stack

| Layer | Tool | Location |
|-------|------|---------|
| Algorithm unit tests | Vitest | `packages/algorithms/__tests__/*.test.ts` |
| tRPC integration tests | Vitest + test DB | `apps/web/__tests__/*.test.ts` |
| Webhook handler tests | Vitest + MSW | `apps/web/__tests__/webhooks/*.test.ts` |
| React Native components | Jest + RNTL | `apps/mobile/__tests__/*.test.tsx` |
| E2E smoke tests | Detox (Sprint 5) | `apps/mobile/e2e/` |
| Performance benchmarks | Vitest + `bench` | `packages/algorithms/__tests__/perf.bench.ts` |

---

## Algorithm Unit Tests (Vitest)

### Template: Recovery Score

Based on BDD scenario US-004 from `docs/test-scenarios.md`:
```
Scenario: Recovery calculation with good HRV
  Given current HRV is 50ms and baseline is 45ms
  When Recovery Score is computed
  Then score is approximately 73% (green)
```

```typescript
// packages/algorithms/__tests__/recovery.test.ts
import { describe, it, expect } from 'vitest';
import { calculateRecoveryScore, normalize } from '../src/recovery';
import { POPULATION_DEFAULTS } from '../src/baseline';

describe('normalize()', () => {
  it('maps x=1.0 (at baseline) to 50', () => {
    expect(normalize(1.0)).toBeCloseTo(50, 0);
  });
  
  it('clamps x=0.3 (below min) to 0', () => {
    expect(normalize(0.3)).toBe(0);
  });
  
  it('clamps x=1.8 (above max) to 100', () => {
    expect(normalize(1.8)).toBe(100);
  });
  
  it('maps x=0.5 to 0', () => {
    expect(normalize(0.5)).toBe(0);
  });
  
  it('maps x=1.5 to 100', () => {
    expect(normalize(1.5)).toBe(100);
  });
});

describe('calculateRecoveryScore()', () => {
  const baseline = {
    hrv_p50: 45, rhr_p50: 65, resp_rate_p50: 15,
  };
  
  it('returns ~73 for good HRV day (HRV 50 vs baseline 45)', () => {
    const score = calculateRecoveryScore(
      { hrv: 50, rhr: 65, sleep_score: 75, resp_rate: 15 },
      baseline
    );
    expect(score.value).toBeGreaterThan(60);
    expect(score.value).toBeLessThan(90);
    expect(score.color).toBe('green');
  });
  
  it('returns <34 (red) for poor recovery', () => {
    const score = calculateRecoveryScore(
      { hrv: 20, rhr: 80, sleep_score: 40, resp_rate: 20 },
      baseline
    );
    expect(score.value).toBeLessThan(34);
    expect(score.color).toBe('red');
  });
  
  it('uses population defaults when no baseline provided', () => {
    const score = calculateRecoveryScore(
      { hrv: 45, rhr: 65, sleep_score: 70, resp_rate: 15 },
      null // triggers POPULATION_DEFAULTS
    );
    expect(score.value).toBeGreaterThan(0);
    expect(score.value).toBeLessThanOrEqual(100);
  });
  
  it('computes within 200ms (NFR-001)', () => {
    const start = Date.now();
    for (let i = 0; i < 1000; i++) {
      calculateRecoveryScore({ hrv: 45, rhr: 65, sleep_score: 70, resp_rate: 15 }, baseline);
    }
    expect(Date.now() - start).toBeLessThan(200); // 1000 computations < 200ms
  });
});
```

### Template: Sleep Score
```typescript
// packages/algorithms/__tests__/sleep.test.ts
describe('calculateSleepScore()', () => {
  it('returns high score for ideal sleep (8h, 20% deep, 25% REM, 95% efficiency)', () => {
    const score = calculateSleepScore({
      totalHours: 8, deepPct: 0.20, remPct: 0.25, efficiency: 0.95
    });
    expect(score).toBeGreaterThan(80);
  });
  
  it('handles missing sleep stages gracefully', () => {
    // Some devices don't report sleep stages
    expect(() => calculateSleepScore({ totalHours: 7 })).not.toThrow();
  });
  
  it('returns 0 for no sleep data', () => {
    expect(calculateSleepScore(null)).toBe(0);
  });
});
```

### Template: Strain Score
```typescript
// packages/algorithms/__tests__/strain.test.ts
describe('calculateStrainScore()', () => {
  it('returns 0 for rest day (no workout)', () => {
    expect(calculateStrainScore({ zoneMinutes: {} })).toBe(0);
  });
  
  it('caps at 21 for extreme workout', () => {
    expect(calculateStrainScore({
      zoneMinutes: { z6: 300 } // 5 hours at max intensity
    })).toBe(21);
  });
  
  it('calculates moderate workout correctly', () => {
    // 30 min z4 (weight 2.0) + 20 min z3 (weight 1.0) = 80 / (300/21) ≈ 5.6
    const score = calculateStrainScore({
      zoneMinutes: { z3: 20, z4: 30 }
    });
    expect(score).toBeGreaterThan(4);
    expect(score).toBeLessThan(8);
  });
});
```

---

## tRPC Integration Tests

```typescript
// apps/web/__tests__/scores.test.ts
import { createCaller } from '../src/server/trpc';
import { prismaMock } from './mocks/prisma';

describe('scores.today', () => {
  it('returns today\'s score for authenticated user', async () => {
    prismaMock.dailyScore.findFirst.mockResolvedValue({
      userId: 'user_123', date: '2026-04-15', recovery: 78, strain: 12, sleep: 82,
      components: {}, computedAt: new Date(),
    });
    
    const caller = createCaller({ user: { id: 'user_123' }, tier: 'free' });
    const result = await caller.scores.today({});
    
    expect(result.recovery).toBe(78);
  });
  
  it('throws UNAUTHORIZED for unauthenticated request', async () => {
    const caller = createCaller({ user: null });
    await expect(caller.scores.today({})).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });
  
  it('throws FORBIDDEN for free user requesting >7 days', async () => {
    const caller = createCaller({ user: { id: 'user_123' }, tier: 'free' });
    await expect(caller.scores.history({ days: 30 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
  
  it('allows pro user to request 90 days', async () => {
    prismaMock.dailyScore.findMany.mockResolvedValue([]);
    const caller = createCaller({ user: { id: 'user_123' }, tier: 'pro' });
    await expect(caller.scores.history({ days: 90 })).resolves.toBeDefined();
  });
});
```

---

## Webhook Tests

Based on BDD scenario US-012 from `docs/test-scenarios.md`:
```
Scenario: StoreKit webhook activates Pro subscription
  Given Apple sends a SUBSCRIBED event via webhook
  When the signature is valid and exp is in the future
  Then subscription record is upserted with tier="pro"
```

```typescript
// apps/web/__tests__/webhooks/apple.test.ts
import { POST } from '../../src/app/api/webhooks/apple/route';
import { createMockAppleJWS, createExpiredAppleJWS } from '../mocks/apple-jws';

describe('POST /api/webhooks/apple', () => {
  it('activates Pro subscription on SUBSCRIBED event', async () => {
    const jws = await createMockAppleJWS({
      notificationType: 'SUBSCRIBED',
      data: {
        appAccountToken: 'user_clerk_id_123',
        productId: 'com.whoopru.subscription.monthly',
        transactionId: 'txn_001',
        expiresDate: Date.now() + 30 * 24 * 60 * 60 * 1000,
      }
    });
    
    const req = new Request('/', { method: 'POST', body: jws });
    const res = await POST(req as any);
    expect(res.status).toBe(200);
    // verify DB was updated
  });
  
  it('rejects expired JWS (replay attack)', async () => {
    const jws = await createExpiredAppleJWS();
    const req = new Request('/', { method: 'POST', body: jws });
    const res = await POST(req as any);
    expect(res.status).toBe(400);
  });
  
  it('rejects invalid signature', async () => {
    const req = new Request('/', { method: 'POST', body: 'invalid.jws.payload' });
    const res = await POST(req as any);
    expect(res.status).toBe(400);
  });
});
```

---

## Performance Benchmarks

```typescript
// packages/algorithms/__tests__/perf.bench.ts
import { bench, describe } from 'vitest';
import { calculateRecoveryScore } from '../src/recovery';

const baseline = { hrv_p50: 45, rhr_p50: 65, resp_rate_p50: 15 };
const metrics = { hrv: 50, rhr: 62, sleep_score: 78, resp_rate: 14 };

describe('Score computation benchmarks', () => {
  bench('calculateRecoveryScore', () => {
    calculateRecoveryScore(metrics, baseline);
  });
  
  bench('calculateRecoveryScore × 100 users', () => {
    for (let i = 0; i < 100; i++) {
      calculateRecoveryScore(metrics, baseline);
    }
    // must complete in <200ms total
  });
});
```

Run benchmarks:
```bash
pnpm --filter @whoop-ru/algorithms exec vitest bench
```

---

## BDD Scenario → Test Mapping

| BDD Scenario (test-scenarios.md) | Test File |
|----------------------------------|---------|
| US-001: Apple Sign In success | `apps/mobile/__tests__/auth.test.tsx` |
| US-004: Recovery Score calculation | `packages/algorithms/__tests__/recovery.test.ts` |
| US-005: Sleep Score for multiple devices | `packages/algorithms/__tests__/sleep.test.ts` |
| US-006: Strain Score zones | `packages/algorithms/__tests__/strain.test.ts` |
| US-008: AI coaching message | `apps/web/__tests__/coaching.test.ts` |
| US-009: Push notification delivery | `apps/web/__tests__/push.test.ts` |
| US-011: Pro subscription activation | `apps/web/__tests__/webhooks/apple.test.ts` |
| US-012: Free tier enforcement | `apps/web/__tests__/scores.test.ts` |
