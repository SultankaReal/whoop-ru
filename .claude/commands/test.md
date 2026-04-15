---
description: Generate or run tests for a feature, package, or scope.
  Creates Vitest unit tests for algorithms, tRPC integration tests, and
  references BDD scenarios from docs/test-scenarios.md.
  $ARGUMENTS: scope (feature name, package name, or "all")
---

# /test $ARGUMENTS

## Scopes

| Argument | What Runs |
|---------|---------|
| `algorithms` | `pnpm --filter @whoop-ru/algorithms test` |
| `web` | `pnpm --filter apps/web test` |
| `mobile` | `pnpm --filter apps/mobile test` |
| `all` | `pnpm turbo test` |
| `<feature-name>` | Tests related to that feature across packages |
| `bench` | Performance benchmarks (`vitest bench`) |
| (no argument) | Run all tests + show coverage |

## Step 1: Parse Scope and Run

```bash
# Run appropriate test command
pnpm --filter @whoop-ru/algorithms test         # Unit tests
pnpm --filter apps/web test                      # Integration tests
pnpm turbo test                                  # All tests

# With coverage
pnpm turbo test -- --coverage

# Benchmarks
pnpm --filter @whoop-ru/algorithms exec vitest bench
```

## Step 2: Generate Missing Tests (if argument is a feature name)

If `$ARGUMENTS` is a feature name and tests don't exist yet:

1. Read `docs/test-scenarios.md` — find BDD scenarios for this feature
2. Read the feature implementation files
3. Generate tests based on BDD scenarios:

### Algorithm Tests Template
```typescript
// packages/algorithms/__tests__/<feature>.test.ts
import { describe, it, expect } from 'vitest';
import { <function> } from '../src/<file>';

describe('<function>()', () => {
  it('<BDD scenario happy path>', () => {
    // Given
    const input = { ... };
    // When
    const result = <function>(input);
    // Then
    expect(result).toBe(<expected>);
  });
  
  it('handles edge case: <case>', () => { ... });
  
  it('uses population defaults when baseline is null', () => { ... });
  
  it('computes within 200ms (NFR-001)', () => {
    const start = Date.now();
    for (let i = 0; i < 1000; i++) { <function>(input); }
    expect(Date.now() - start).toBeLessThan(200);
  });
});
```

### tRPC Integration Tests Template
```typescript
// apps/web/__tests__/<router>.test.ts
import { describe, it, expect } from 'vitest';
import { createCaller } from '../src/server/trpc';

describe('<router>.<procedure>', () => {
  it('returns data for authenticated user', async () => { ... });
  it('throws UNAUTHORIZED for unauthenticated', async () => { ... });
  it('throws FORBIDDEN for free user (Pro feature)', async () => { ... });
});
```

## Step 3: Report Results

```
🧪 Test Results: <scope>

✅ Passing: N tests
❌ Failing: N tests
⏭️ Skipped: N tests
📊 Coverage: XX% (statements/branches/functions/lines)

Performance:
- Total time: Xms
- Slowest test: <name> (Xms)

Failed tests:
- <test name> — <error message>
  File: path/to/test.ts:line
```

## BDD Scenario → Test Mapping (docs/test-scenarios.md)

When generating tests, map to these existing BDD scenarios:

| Feature | BDD Scenario IDs | Test File |
|---------|-----------------|---------|
| Auth (US-001) | TC-001, TC-002 | `apps/mobile/__tests__/auth.test.tsx` |
| HealthKit Sync (US-002) | TC-003, TC-004 | `apps/web/__tests__/health.test.ts` |
| Recovery Score (US-004) | TC-007, TC-008 | `packages/algorithms/__tests__/recovery.test.ts` |
| Sleep Score (US-005) | TC-009 | `packages/algorithms/__tests__/sleep.test.ts` |
| Strain Score (US-006) | TC-010 | `packages/algorithms/__tests__/strain.test.ts` |
| AI Coaching (US-008) | TC-013, TC-014 | `apps/web/__tests__/coaching.test.ts` |
| Push Notifications (US-009) | TC-015 | `apps/web/__tests__/push.test.ts` |
| StoreKit Webhook (US-011) | TC-017, TC-018, TC-019 | `apps/web/__tests__/webhooks/apple.test.ts` |
| Feature Gates (US-012) | TC-020, TC-021 | `apps/web/__tests__/scores.test.ts` |

## Performance Benchmarks

```bash
# Run benchmarks
pnpm --filter @whoop-ru/algorithms exec vitest bench

# Expected output:
# calculateRecoveryScore × 100 users: ~5ms (well under 200ms)
# calculateSleepScore × 100 users: ~3ms
# calculateStrainScore × 100 users: ~2ms
```

NFR-001: All score computations for a single user MUST complete in <200ms.
