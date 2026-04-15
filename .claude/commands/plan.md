---
description: Create a lightweight implementation plan for a feature or task.
  Saves plan to docs/plans/<slug>.md. Faster than /feature — no SPARC docs generated.
  Use for small-medium tasks (single component, new tRPC endpoint, DB migration).
  $ARGUMENTS: feature or task name
---

# /plan $ARGUMENTS

## When to Use

- Single component or hook addition
- New tRPC procedure (not a full router)
- DB migration + Prisma schema change
- Configuration changes
- Refactoring a specific file
- Bug investigation + fix

For features that span multiple packages or require design decisions → use `/feature` instead.

## Process

### Step 1: Read Context

1. Read relevant SPARC docs if they exist for this feature:
   - `docs/features/<feature>/sparc/Pseudocode.md`
   - `docs/features/<feature>/sparc/Architecture.md`
2. Read `docs/Architecture.md` — confirm package boundaries
3. Read related source files (check existing patterns)

### Step 2: Create Plan

Save to `docs/plans/<slug>.md` where slug is kebab-case of feature name.

```markdown
# Plan: <Feature Name>

**Date:** YYYY-MM-DD  
**Scope:** [package(s) touched]  
**Estimated tasks:** N  
**Status:** 🔵 In Progress

## Context

[Brief description of what and why]

## Tasks

### Task 1: [Name] — [package]
- **File:** `path/to/file.ts`
- **Changes:** [what to add/modify]
- **Dependencies:** [other tasks this requires]

### Task 2: [Name] — [package]
- **File:** `path/to/file.ts`
- **Changes:** [what to add/modify]
- **Parallel with:** Task 1 (no dependency)

## NFR Checks
- [ ] Auth: protectedProcedure for new tRPC routes (if applicable)
- [ ] Performance: score computation <200ms (if algorithms touched)
- [ ] No raw health data in logs (if HealthKit data touched)
- [ ] Tests added for new algorithm functions

## Commit Plan
1. `feat(<scope>): <task 1 description>`
2. `feat(<scope>): <task 2 description>`
```

### Step 3: Show Plan + Ask to Implement

Show the saved plan and ask:
```
📋 Plan saved: docs/plans/<slug>.md
N tasks identified.

Ready to implement? (да / нет / изменить)
```

### Step 4: Implement (if confirmed)

1. Execute tasks in dependency order
2. Parallel tasks → use Task tool
3. Commit after each logical change
4. Update plan status to `✅ Complete`

## Plan Status Values

- `🔵 In Progress` — being implemented now
- `✅ Complete` — all tasks done
- `⏸️ Paused` — partially done, will continue later
- `❌ Cancelled` — won't implement

## List Plans

If called as `/plan list`:
- List all files in `docs/plans/` with their status lines

## Mark Done

If called as `/plan done <slug>`:
- Update status to `✅ Complete` in `docs/plans/<slug>.md`
