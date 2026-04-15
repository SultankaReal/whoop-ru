# Git Workflow — WHOOP.RU

## Commit Format

```
type(scope): description
```

## Types

| Type | When to Use |
|------|------------|
| `feat` | New feature or capability |
| `fix` | Bug fix |
| `refactor` | Code restructuring, no behavior change |
| `test` | Adding or updating tests |
| `docs` | Documentation changes |
| `chore` | Build, CI, config, dependency updates |

## Scopes

| Scope | Area |
|-------|------|
| `mobile` | apps/mobile (React Native, Expo) |
| `web` | apps/web (Next.js backend) |
| `algorithms` | packages/algorithms |
| `db` | packages/db (Prisma schema, migrations) |
| `trpc` | packages/trpc (shared types) |
| `feature` | Feature-specific docs (combined) |
| `insights` | myinsights/ knowledge base |
| `roadmap` | .claude/feature-roadmap.json |

## Rules

- Commit after each logical change — not at end of session
- Never combine unrelated changes in one commit
- Use imperative mood: "add endpoint" not "added endpoint"
- Scope from monorepo package names where applicable
- Each sprint milestone: `chore: Sprint N complete`

## Examples

```bash
feat(mobile): add Recovery Ring SVG component
feat(web): add scores.today tRPC endpoint
feat(algorithms): implement rolling 30-day baseline calculator
fix(mobile): prevent duplicate HealthKit background delivery observers
refactor(web): extract score computation to BullMQ worker
test(algorithms): add unit tests for Recovery Score normalize()
docs(feature): SPARC planning for AI coaching
chore(db): add coaching_messages Prisma migration
```

## Branch Strategy (MVP)

- `main` — production-ready code
- Feature branches optional for larger features
- Direct commits to `main` acceptable during sprint development
