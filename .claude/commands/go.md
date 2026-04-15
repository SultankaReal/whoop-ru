---
description: Intelligent feature implementation pipeline. Analyzes complexity and selects
  optimal approach (/plan for simple, /feature for complex), then executes autonomously
  with parallel agents and frequent commits.
  $ARGUMENTS: feature name, roadmap ID, or brief description (optional — defaults to next from roadmap)
---

# /go $ARGUMENTS

## Purpose

One-command feature implementation that automatically selects the right pipeline
based on feature complexity, then executes it without manual confirmations.

> **PROCESS COMPLIANCE — BLOCKING RULES:**
> - MUST use /plan or /feature commands — NEVER launch raw Agent tools directly
> - FORBIDDEN: Bypassing the skill chain by spawning parallel agents without commands
> - FORBIDDEN: Batching multiple features into a single commit wave
> - CRITICAL: Each feature MUST get its own plan, validation, and commit sequence

## Step 1: Determine Target Feature

IF $ARGUMENTS is provided:
  - Parse as feature name, roadmap ID, or description
  - Look up in `.claude/feature-roadmap.json` if it matches an ID
ELSE:
  - Run `/next` logic to find highest-priority `next` feature
  - Confirm selection before proceeding

## Step 2: Analyze Complexity

Evaluate the feature to determine the right pipeline:

| Signal | Score |
|--------|-------|
| Touches ≤3 files | -2 (simple) |
| Touches 4-10 files | 0 (medium) |
| Touches >10 files | +3 (complex) |
| Has external API integration | +2 |
| Requires new DB entities | +2 |
| Is a hotfix or minor improvement | -3 |
| Algorithm change (packages/algorithms/) | +1 |
| Full screen + backend + DB | +3 |
| Single tRPC endpoint | -2 |

**Decision:**
| Score | Pipeline |
|-------|----------|
| ≤ 0 | `/plan` — lightweight plan, implement immediately |
| 1 to +4 | `/feature` — standard SPARC lifecycle |
| ≥ +5 | `/feature` — complex, extra attention to architecture |

## Step 3: Execute Selected Pipeline

### If `/plan` selected:
1. Run `/plan <feature-name>`
2. Implement immediately after plan is saved
3. Use Task tool for parallel independent changes
4. Run tests after implementation
5. Commit: `feat(<scope>): <description>`

### If `/feature` selected:
1. Run `/feature <feature-name>` in AUTO mode (no confirmations between phases)
   - Phase 1: PLAN (sparc-prd-mini → docs/features/<n>/sparc/)
   - Phase 2: VALIDATE (requirements-validator swarm → score ≥70)
   - Phase 3: IMPLEMENT (parallel agents from validated docs)
   - Phase 4: REVIEW (brutal-honesty-review → fix criticals)
2. Parallelize where possible:
   - Test stubs + implementation (Task tool)
   - packages/algorithms changes ⟂ apps/mobile UI changes
3. Commit after each logical unit

## Step 4: Post-Implementation

1. Update `.claude/feature-roadmap.json` — set feature status to `"done"`
2. Commit: `docs(roadmap): mark <feature> as done`
3. Report:
```
✅ Feature completed: <feature-name>
   Pipeline: /plan | /feature
   Complexity score: N
   Files changed: N
   Commits: N
   Tests: N passed

Next: /next or /go for the next feature
```

## WHOOP.RU Parallelization Examples

```
# Recovery Score feature
Task 1: packages/algorithms/recovery.ts + tests
Task 2: apps/web/trpc/routers/scores.ts
Task 3: apps/mobile/components/RecoveryRing.tsx
→ Tasks 1 and 3 can run in parallel
→ Task 2 depends on Task 1 (algorithm must exist)
→ Task 3 depends on Task 2 (component fetches from tRPC)
```
