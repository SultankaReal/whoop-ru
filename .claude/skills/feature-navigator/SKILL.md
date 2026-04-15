---
name: feature-navigator
description: >
  Sprint and feature navigation for WHOOP.RU. Reads .claude/feature-roadmap.json
  to show current sprint progress, next features to implement, and blocked items.
  Updates feature status when work completes. Used by /next command and session
  start injection via feature-context.py.
version: "1.0"
maturity: production
---

# Feature Navigator — WHOOP.RU

## Purpose

Navigate the WHOOP.RU feature roadmap, track sprint progress, and suggest next work.
The single source of truth is `.claude/feature-roadmap.json`.

## Reading the Roadmap

```typescript
// .claude/feature-roadmap.json structure
interface Roadmap {
  project: string;
  version: string;
  updated: string; // ISO date
  sprints: Sprint[];
}

interface Sprint {
  id: number;          // 1-5
  name: string;
  weeks: string;       // "1-2"
  focus: string;
  status: "completed" | "in_progress" | "pending";
  features: Feature[];
}

interface Feature {
  id: string;          // "S1-F1" = Sprint 1, Feature 1
  name: string;
  description: string;
  status: "completed" | "in_progress" | "blocked" | "pending";
  priority: "critical" | "high" | "medium" | "low";
  us: string[];        // ["US-001", "US-002"] — user story refs
  blocked_by?: string; // feature ID this is blocked on
  notes?: string;
}
```

## /next — Show Sprint Progress

When `/next` is called, read `.claude/feature-roadmap.json` and output:

```markdown
## Sprint Progress — WHOOP.RU

### Current Sprint: Sprint N — [Focus]

✅ **Completed** (N features):
- [S1-F1] Feature name

🚀 **In Progress** (N features):
- [S1-F2] Feature name — [notes if any]

⏳ **Next Up** (N features, by priority):
1. [S1-F3] Feature name ← **START HERE**
2. [S1-F4] Feature name
3. [S1-F5] Feature name

🚫 **Blocked** (N features):
- [S1-F6] Feature name — blocked by: [S1-F5]

---

### Upcoming Sprints
- Sprint 2 (wk 3-4): Core algorithms — N features pending
- Sprint 3 (wk 5-6): App UI — N features pending

---

💡 To start next feature: `/feature S1-F3-name` or `/go S1-F3-name`
💡 To mark done: `/next done S1-F3`
```

## /next done [feature-id] — Mark Feature Complete

1. Read `.claude/feature-roadmap.json`
2. Find feature by ID (e.g., "S1-F3")
3. Update `status` → `"completed"`
4. Update `updated` timestamp
5. Write back to `.claude/feature-roadmap.json`
6. Output: `✅ [S1-F3] Feature name marked as completed`
7. Show next feature to work on

## /next update — Refresh All Statuses

Prompts to review each in-progress feature and confirm completion or update status.

## Session Start Context (feature-context.py)

The `feature-context.py` hook (called at SessionStart) reads the roadmap and injects:

```
=== WHOOP.RU Sprint Context ===
Sprint 1 (Foundation): 3/6 features complete
Next: [S1-F4] HealthKit raw data sync (US-002, US-003)
Blocked: [S1-F6] Background Delivery (needs S1-F4 first)
=================================
```

This prints to stdout and appears in Claude Code's context at session start.

## Roadmap Source

The roadmap is populated from `docs/PRD.md` MVP sprint plan. See initial
`.claude/feature-roadmap.json` for the pre-populated features from:
- Sprint 1: Foundation (6 features)
- Sprint 2: Core Algorithms (5 features)
- Sprint 3: App UI (6 features)
- Sprint 4: Monetisation (5 features)
- Sprint 5: Polish + Launch (5 features)

## Update Rules

- Only update `status` field — never delete features from roadmap
- When a feature is in_progress, update `notes` with current state
- `blocked_by` must reference an existing feature ID
- `updated` date must be updated on every write
- Auto-commit via Stop hook (settings.json) on session end
