---
description: Autonomous project build loop. Bootstraps project and implements features
  one by one until MVP (default) or all features are done.
  $ARGUMENTS: "mvp" (default) | "all" — scope of features to implement
---

# /run $ARGUMENTS

## Purpose

End-to-end autonomous project build: bootstrap → implement features in loop → done.
Combines `/start`, `/next`, and `/go` into a single continuous pipeline.

> **AUTONOMOUS EXECUTION — BLOCKING RULES:**
> - MUST execute features ONE AT A TIME through the full /go pipeline
> - NEVER batch features into parallel waves without individual plans
> - NEVER skip the /next → /go pipeline by launching raw implementation agents
> - CRITICAL: If a feature fails 3 times, skip it and log — NEVER retry indefinitely

## Step 0: Parse Scope

```
IF $ARGUMENTS is empty OR $ARGUMENTS == "mvp":
    scope = "mvp"
    → Implement features with status "next" or "in_progress"
    → Stop when no more "next" features remain

IF $ARGUMENTS == "all":
    scope = "all"
    → Implement ALL features regardless of status
    → Stop only when every feature is "done"
```

## Step 1: Bootstrap Project

1. Check if already bootstrapped:
   - IF `apps/web/package.json` exists AND `docker-compose.yml` exists → skip to Step 2
   - ELSE → run `/start`
2. Verify bootstrap:
   - Docker services running: `docker compose ps`
   - DB migration applied
   - Health check: `curl localhost:3000/api/trpc/auth.me` → 401 expected

## Step 2: Feature Implementation Loop

```
LOOP:
  1. /next → get current sprint status
  2. Get next feature (status: "next" or "in_progress" for mvp, any non-done for all)
  3. IF no eligible feature → EXIT (scope complete)
  4. /go <feature-name> → implement with correct pipeline
  5. Run tests: pnpm turbo test (verify no regressions)
  6. IF tests fail → fix before continuing
  7. Feature marked "done" in roadmap (handled by /go)
  8. CONTINUE LOOP
```

## Step 3: Finalize

```bash
pnpm turbo test          # Final full test suite
git add -A
git commit -m "milestone: <scope> complete"
git tag v0.1.0-mvp       # for mvp scope
git tag v1.0.0            # for all scope
```

Final report:
```
🏁 /run <scope> — COMPLETE

📊 Summary:
   Features: N implemented
   Total commits: N
   Test results: N passed
   
📋 Implemented:
   ✅ <feature-1> (via /plan)
   ✅ <feature-2> (via /feature)
   ...

🏷️ Tagged: v0.1.0-mvp
```

## Error Recovery

- Each feature committed independently → partial progress is preserved
- If a feature fails 3 attempts → mark as "blocked", log reason, continue
- If `/start` fails → stop (bootstrap is critical)
- Always push current state before giving up

## Command Hierarchy

```
/run mvp
  └── /start (bootstrap, skip if done)
  └── LOOP:
      ├── /next (find next feature)
      └── /go <feature>
          ├── /plan (simple tasks)
          └── /feature (complex features)
```
