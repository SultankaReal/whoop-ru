---
description: On-demand code review using the code-reviewer agent. Reviews code quality,
  security, performance, and architecture consistency for a specific path or feature.
  $ARGUMENTS: file path, directory, or feature name to review
---

# /review $ARGUMENTS

## Purpose

Trigger the `@code-reviewer` agent on a specific path or feature.
Use after implementing a feature but before finalizing the PR.

## What Gets Reviewed

Based on the scope provided:

| Argument | What's Reviewed |
|---------|----------------|
| `path/to/file.ts` | Single file — security, quality, patterns |
| `apps/web/src/server/trpc/` | All tRPC routers — auth, input validation, N+1 |
| `packages/algorithms/` | Algorithm correctness, performance, no side effects |
| `apps/mobile/src/` | React Native patterns, HealthKit guards, navigation |
| `apps/web/src/app/api/webhooks/` | Webhook security — JWS verification, Svix |
| (no argument) | Review all files changed since last commit |

## Process

1. Identify files to review from `$ARGUMENTS`
2. Read each file
3. Apply `@code-reviewer` checklist:
   - Security (Clerk JWT, webhook verification, no raw health data in logs)
   - Performance (N+1 queries, score computation <200ms)
   - TypeScript (no `any`, strict patterns)
   - Architecture (correct package boundaries, protectedProcedure used)
   - Testing (tests exist for new code)
4. Output report with severity levels (🔴 Critical / 🟡 High / 🟢 Medium / ℹ️ Suggestion)

## Output Format

```markdown
## Code Review: [path/feature]
Date: YYYY-MM-DD

### 🔴 Critical (fix before merge)
- [file:line] description

### 🟡 High (fix in this sprint)
- [file:line] description

### 🟢 Medium (fix before launch)
- [file:line] description

### ℹ️ Suggestions (optional)
- description

### Summary
Critical: N | High: N | Medium: N | Suggestions: N
Verdict: BLOCKED | NEEDS WORK | APPROVED WITH COMMENTS | APPROVED
```

## Integration with `/feature` Phase 4

The `/feature` command calls `brutal-honesty-review` in Phase 4, which is more thorough.
Use `/review` for:
- Quick sanity checks during development
- Reviewing a specific security-sensitive file
- Pre-commit checks on webhook handlers
