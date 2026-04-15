---
name: testing
description: Testing rules for WHOOP.RU. Covers what must be tested, how to test algorithms
  vs tRPC vs webhooks, NFR-001 performance validation, and BDD scenario coverage.
type: rule
---

# Testing Rules — WHOOP.RU

## What MUST Be Tested

### Required (block PR if missing)

| Component | Test Type | Minimum Coverage |
|-----------|---------|----------------|
| Algorithm functions (`packages/algorithms/`) | Unit | Happy path + edge cases + perf bench |
| tRPC auth/scores/health/coaching procedures | Integration | Happy path + UNAUTHORIZED + FORBIDDEN |
| Apple StoreKit webhook handler | Unit | Valid JWS + expired JWS + invalid sig |
| Clerk webhook handler | Unit | Valid Svix + invalid Svix |
| Score computation performance | Benchmark | <200ms for 1 user (NFR-001) |

### Recommended (complete before launch)

| Component | Test Type |
|-----------|---------|
| React Native screens | RNTL snapshot + interaction |
| HealthKit hook | Mocked HealthKit + Platform.OS guard |
| BullMQ worker | Job processing + deduplication |
| Feature gate enforcement | tRPC integration |

### Skip (not worth testing)

- Prisma schema syntax (Prisma validates this)
- Third-party library behavior (Clerk, StoreKit)
- Type definitions with no logic

---

## Algorithm Tests (packages/algorithms/)

### Always Test

```typescript
// 1. normalize() utility — foundation of all scores
normalize(1.0) === 50  // at baseline
normalize(0.3) === 0   // clamped minimum
normalize(1.8) === 100 // clamped maximum

// 2. Happy path (known-good inputs → expected score range)
// 3. Poor metrics (all low → score <34, color red)
// 4. Baseline fallback (null baseline → uses POPULATION_DEFAULTS)
// 5. Performance (1000 computations < 200ms)
```

### Performance Test Pattern

```typescript
it('computes within 200ms for 1000 calls (NFR-001)', () => {
  const start = Date.now();
  for (let i = 0; i < 1000; i++) {
    calculateRecoveryScore(metrics, baseline);
  }
  expect(Date.now() - start).toBeLessThan(200);
});
```

---

## tRPC Tests (apps/web/)

### Auth Pattern (every procedure)

```typescript
// 1. Authenticated → returns data
// 2. Unauthenticated → throws UNAUTHORIZED
// 3. Free user + Pro feature → throws FORBIDDEN (for gated procedures)
```

### Webhook Tests

For Apple webhook:
- Valid JWS + `exp` in future → `200`, DB updated
- Valid JWS + `exp` in past → `400` (replay attack)
- Invalid signature → `400`
- Missing body → `400`

For Clerk webhook:
- Valid Svix headers → `200`, DB updated
- Invalid Svix headers → `400`

For cron endpoint:
- Correct `X-Cron-Secret` → `200`
- Wrong/missing secret → `401`

---

## Test Organization

```
packages/algorithms/__tests__/
├── recovery.test.ts     ← RecoveryScore tests
├── sleep.test.ts        ← SleepScore tests
├── strain.test.ts       ← StrainScore tests
├── baseline.test.ts     ← Baseline calculation tests
├── utils.test.ts        ← normalize() tests
└── perf.bench.ts        ← Vitest benchmarks

apps/web/__tests__/
├── scores.test.ts       ← scores tRPC tests + feature gates
├── health.test.ts       ← health.sync tRPC tests
├── coaching.test.ts     ← coaching.today + caching
├── webhooks/
│   ├── apple.test.ts    ← StoreKit JWS tests
│   └── clerk.test.ts    ← Svix verification tests
└── mocks/
    ├── prisma.ts        ← Prisma mock via vi.mock
    └── apple-jws.ts     ← JWS test helpers

apps/mobile/__tests__/
├── auth.test.tsx        ← Sign-in screen
└── dashboard.test.tsx   ← Dashboard screen rendering
```

---

## BDD Scenario Coverage

The 21 scenarios in `docs/test-scenarios.md` map to these test files.
Every new feature MUST have at least its happy path BDD scenario covered:

| Priority | BDD Coverage Required |
|----------|----------------------|
| Critical (US-004, US-011) | Happy path + error path + edge case |
| High (US-001, US-005, US-006) | Happy path + error path |
| Medium | Happy path |

---

## Test Commands

```bash
# Unit tests (algorithms)
pnpm --filter @whoop-ru/algorithms test

# Integration tests (web)
pnpm --filter apps/web test

# All tests
pnpm turbo test

# With coverage
pnpm turbo test -- --coverage

# Performance benchmarks
pnpm --filter @whoop-ru/algorithms exec vitest bench

# Watch mode
pnpm --filter @whoop-ru/algorithms test --watch
```

---

## Mocking Rules

- **Prisma:** Mock via `vi.mock` or use test DB (prefer test DB for webhook tests)
- **Clerk auth:** Mock `auth()` to return `{ userId: 'test_user' }`
- **HealthKit:** Mock `react-native-health` methods entirely (iOS-only, unavailable in test env)
- **Apple JWS:** Create test helpers that generate valid/expired/invalid payloads
- **Never mock algorithms** — test the real implementation

---

## CI Integration (Sprint 5)

```yaml
# .github/workflows/test.yml (future)
- pnpm turbo test
- pnpm turbo type-check
- pnpm --filter @whoop-ru/algorithms exec vitest bench
```

Fail the build if:
- Any test fails
- TypeScript errors
- Benchmark exceeds 200ms threshold
