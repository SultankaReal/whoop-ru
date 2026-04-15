---
description: Show next features to work on from the project sprint roadmap.
  Quick overview of sprint progress and top suggested tasks. 
  $ARGUMENTS: optional — "update" to refresh statuses, or feature-id to mark as done
---

# /next $ARGUMENTS

## Default: Show Next Steps

1. Read `.claude/feature-roadmap.json`
2. Show current sprint progress (% complete)
3. List top 3 suggested next tasks based on priority and dependencies
4. Show any blocking issues
5. Ask which task to start

Format:
```
═══════════════════════════════════════════════════════════
📋 WHOOP.RU — Sprint Progress
═══════════════════════════════════════════════════════════

Sprint N (wk X-Y): <focus>
  ✅ Done:       N features
  🔨 In Progress: N features  
  ⏳ Next:        N features
  🚫 Blocked:    N features

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

🔨 Currently In Progress:
  • [S1-F2] Feature name — [notes]

⏭️ Next Up (recommended):
  1. [S1-F3] Feature name ← START HERE
     US: US-001, US-002
  2. [S1-F4] Feature name
  3. [S1-F5] Feature name

🚫 Blocked:
  • [S1-F6] Feature name — blocked by: [S1-F5]

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

💡 To start: /feature S1-F3-name  or  /go S1-F3-name
💡 To mark done: /next done S1-F3
═══════════════════════════════════════════════════════════
```

## /next done [feature-id]

Mark a specific feature as done:
1. Read `.claude/feature-roadmap.json`
2. Find feature by ID (e.g., "S1-F3")
3. Update `status` → `"done"`, set `updated` timestamp
4. Check if this unblocks dependent features → update their status to `"next"`
5. Write back to `.claude/feature-roadmap.json`
6. Output:
```
✅ [S1-F3] Feature name — marked as completed
⬆️  [S1-F6] Feature name — now unblocked (was waiting on S1-F3)

Next: [S1-F4] Feature name
```

## /next update

Review current codebase state and update statuses:
1. Scan git log for recently touched features
2. Check which key files exist for each pending feature
3. Suggest status updates based on what appears implemented
4. Apply updates after user confirmation

## Priority Rules

- `in_progress` → show and suggest continuing (highest priority)
- `next` → suggest starting (second priority)
- `planned` → suggest only if no `next` items
- `blocked` → show but don't recommend (explain what's blocking)
- `done` → not shown in default view (show in summary only)

## Dependency Awareness

Never suggest a feature whose `depends_on` items are not all `"done"`.
When a feature completes, automatically unblock features that depended on it.
