---
description: Deploy WHOOP.RU backend to Railway environment. Runs pre-deploy checks,
  triggers deployment, applies DB migrations, and verifies health.
  $ARGUMENTS: environment — "staging" (default) | "prod" | "production"
---

# /deploy $ARGUMENTS

## Environments

| Argument | Environment | URL | Requires Confirmation |
|---------|------------|-----|----------------------|
| `staging` (default) | Railway Staging | staging.whoop-ru.app | No |
| `prod` / `production` | Railway Production | api.whoop-ru.app | YES |

## Pre-Deploy Checklist

Run before every deployment:

```bash
# 1. TypeScript check
pnpm turbo type-check

# 2. Tests pass
pnpm turbo test

# 3. No uncommitted changes
git status --short

# 4. Current branch
git branch --show-current
```

If any check fails → STOP and report error before deploying.

## Deploy to Staging

```bash
# Trigger Railway staging deployment
railway up --environment staging

# Or if auto-deploy on push is configured:
git push origin HEAD
```

Post-deploy verification:
```bash
# Health check
curl https://staging.whoop-ru.app/api/trpc/auth.me
# Expected: 401 (unauthorized — not logged in, but server is responding)

# tRPC reachable
curl https://staging.whoop-ru.app/api/trpc/
# Expected: 200 or 404 (not 500)
```

## Deploy to Production

⚠️ **Production deployment requires explicit confirmation.**

Before deploying to production, confirm with the user:
```
⚠️ About to deploy to PRODUCTION (api.whoop-ru.app)
   Current branch: <branch>
   Last commit: <message>

   Pre-deploy checks:
   ✅ TypeScript: passed
   ✅ Tests: N passed
   ✅ No uncommitted changes

   Type "да, деплой на прод" to confirm
```

After confirmation:
```bash
railway up --environment production
```

## Database Migrations

After backend deployment, apply any pending migrations:

```bash
# Check pending migrations
railway run --environment <env> pnpm --filter @whoop-ru/db exec prisma migrate status

# Apply migrations
railway run --environment <env> pnpm --filter @whoop-ru/db exec prisma migrate deploy
```

⚠️ Migrations are irreversible — verify locally before deploying.

## Rollback

If deployment causes issues:

```bash
# Railway: roll back via dashboard or CLI
railway rollback --environment <env>

# Or redeploy previous commit
git revert HEAD
git push origin HEAD
```

## iOS Build (EAS)

Mobile app is deployed via EAS (TestFlight → App Store), not Railway:

```bash
# TestFlight build
eas build --platform ios --profile preview

# App Store submission
eas submit --platform ios --latest

# Update EAS secrets before build
eas secret:create --scope project --name EXPO_PUBLIC_API_URL --value "https://api.whoop-ru.app"
```

## Deployment Verification

After any deployment:

| Check | Command | Expected |
|-------|---------|---------|
| Backend health | `curl <url>/api/trpc/auth.me` | 401 |
| DB connection | Check Railway logs for Prisma | No connection errors |
| Redis connection | Check Railway logs for BullMQ | Worker connected |
| Cron endpoint | Test with correct secret | 200 |

## Monitoring

- Railway Dashboard: CPU, RAM, requests
- Sentry (Sprint 5): error tracking
- PostHog (Sprint 5): user analytics
