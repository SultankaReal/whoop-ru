---
description: Generate or update project documentation in Russian and English.
  Creates docs covering deployment, usage, architecture, and user flows.
  $ARGUMENTS: optional flags — "rus" (Russian only), "eng" (English only), "update" (refresh existing)
---

# /docs $ARGUMENTS

## Purpose

Generate professional, bilingual project documentation from SPARC docs, source code,
and development insights. Output: `README/rus/` and `README/eng/`.

## Step 1: Gather Context

Read all available sources:

**Primary (SPARC docs):**
- `docs/PRD.md` — product requirements, features, pricing
- `docs/Architecture.md` — system architecture, tech stack, DB schema
- `docs/Specification.md` — user stories, acceptance criteria, NFRs
- `docs/validation-report.md` — known gaps, fix tracker
- `CLAUDE.md` — project overview, commands, agents
- `DEVELOPMENT_GUIDE.md` — development workflow
- `docker-compose.yml` — infrastructure services

**Secondary (knowledge base):**
- `myinsights/1nsights.md` — development insights index (for gotchas section)
- `.claude/feature-roadmap.json` — feature list and statuses

**Tertiary (code):**
- `apps/mobile/src/app/` — actual screens for UI guide
- `apps/web/src/app/api/` — endpoints for admin guide
- `package.json` (root) — scripts, dependencies

## Step 2: Determine Scope

```
IF $ARGUMENTS contains "rus":  languages = ["rus"]
ELIF $ARGUMENTS contains "eng": languages = ["eng"]
ELSE: languages = ["rus", "eng"]

IF $ARGUMENTS contains "update":
    mode = "update"  — read existing /README/, update changed sections
ELSE:
    mode = "create"  — generate from scratch
```

## Step 3: Generate Documentation Set

For each language, generate in `README/<lang>/`:

| File | Content |
|------|---------|
| `deployment.md` | Quick start, Docker setup, Railway deploy, env vars |
| `user-guide.md` | App onboarding, screens walkthrough, FAQ |
| `architecture.md` | System diagram (Mermaid), tech stack, DB schema, security |
| `admin-guide.md` | Railway monitoring, DB migrations, webhook verification |
| `infrastructure.md` | Hardware requirements, Railway/EAS setup, APNS/Apple certs |
| `user-flows.md` | Auth flow, HealthKit sync, score computation, StoreKit purchase |

Plus `README/index.md` with links to both language sets.

## WHOOP.RU-Specific Sections

### architecture.md must include:
- Recovery Score algorithm diagram
- BullMQ queue topology (daily-scores + baseline queues)
- Monorepo package boundaries
- HealthKit → Backend → iOS data flow

### user-guide.md must include:
- Onboarding flow (3 screens: HealthKit → Profile → First Score)
- Dashboard: Recovery Ring, Strain card, Sleep card
- Free vs Pro feature comparison table (599₽/mo, 4990₽/yr)
- "Нет данных" state (baseline needs 7 days)

### deployment.md must include:
- Railway setup (postgres + redis + web + worker)
- EAS Secrets for mobile build
- `X-Cron-Secret` configuration
- Prisma migration commands

## Step 4: Generate and Commit

```bash
mkdir -p README/rus README/eng
# Generate all files...
git add README/
git commit -m "docs: generate project documentation (RU/EN)"
```

Report:
```
📚 Documentation generated: README/

🇷🇺 Russian (README/rus/): N files
🇬🇧 English (README/eng/): N files
📄 README/index.md — navigation index
```

## Update Mode

When `$ARGUMENTS` contains "update":
1. Read existing files
2. Compare with current project state
3. Update only changed sections
4. Preserve manual additions
5. Commit: `docs: update project documentation`
