---
name: secrets-management
description: Rules for handling API keys, tokens, and secrets in the WHOOP.RU monorepo.
  Covers Railway Secrets (backend), EAS Secrets (mobile), Clerk keys, and the rule that
  zero secrets ever touch source code or the app bundle.
type: rule
---

# Secrets Management — WHOOP.RU

## Principle

> **Zero secrets in source code. Zero secrets in the app bundle. Zero secrets in git.**

WHOOP.RU integrates with multiple external APIs: Clerk (auth), Anthropic (Claude coaching),
Apple APNS (push), Apple StoreKit (payment webhooks), Railway/Render (infra). Each has its own
secrets injection path.

---

## Secrets Inventory

| Secret | Type | Injected Via | Consumed By |
|--------|------|-------------|-------------|
| `DATABASE_URL` | Connection string | Railway env | apps/web (Prisma) |
| `REDIS_URL` | Connection string | Railway env | apps/web (BullMQ) |
| `CLERK_SECRET_KEY` | Private key | Railway env | apps/web (JWT verify) |
| `CLERK_WEBHOOK_SECRET` | Signing secret | Railway env | apps/web (Svix verify) |
| `ANTHROPIC_API_KEY` | API key | Railway env | apps/web (Claude coaching) |
| `CRON_SECRET` | Shared secret | Railway env | apps/web (cron auth) |
| `APPLE_WEBHOOK_CERT_ROOT` | Certificate PEM | Railway env | apps/web (JWS verify) |
| `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` | Publishable key | EAS Secrets | apps/mobile (client-safe) |
| `EXPO_PUBLIC_API_URL` | Backend URL | EAS Secrets | apps/mobile (tRPC client) |

---

## Backend Secrets (apps/web) — Railway Environment

### Rules
1. All backend secrets live in Railway project → Settings → Variables
2. **Never** commit `.env` files with real values to git
3. `.env.example` MUST exist with placeholder values (no real keys)
4. Access in code via `process.env.SECRET_NAME` — no other injection method

### Adding a New Secret
```bash
# Via Railway CLI
railway variables set SECRET_NAME=value

# Or via Railway Dashboard → Project → Variables
```

### Local Development
```bash
# Use .env.local (gitignored)
cp .env.example .env.local
# Fill in dev credentials only (never production keys)
```

### .env.example structure
```env
# Database
DATABASE_URL="postgresql://postgres:password@localhost:5432/whoopru"
REDIS_URL="redis://localhost:6379"

# Clerk
CLERK_SECRET_KEY="sk_test_..."
CLERK_WEBHOOK_SECRET="whsec_..."

# Anthropic
ANTHROPIC_API_KEY="sk-ant-..."

# Internal
CRON_SECRET="generate-a-random-32-char-string"

# Apple
APPLE_WEBHOOK_CERT_ROOT=""
```

---

## Mobile Secrets (apps/mobile) — EAS Secrets

### Rules
1. Mobile build-time secrets injected via EAS Secrets (not `.env` files)
2. **Only** `EXPO_PUBLIC_*` variables are safe to ship in the app bundle
3. **Never** ship backend API keys, database URLs, or private keys in the app bundle
4. Clerk Publishable Key starts with `pk_test_` or `pk_live_` — this is public/safe

### Managing EAS Secrets
```bash
# Create a secret
eas secret:create --scope project --name EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY --value "pk_live_..."
eas secret:create --scope project --name EXPO_PUBLIC_API_URL --value "https://api.whoop-ru.app"

# List secrets
eas secret:list

# Delete
eas secret:delete --id <id>
```

### Accessing in Mobile Code
```typescript
// ✅ Correct — EXPO_PUBLIC_ prefix available at build time
const clerkKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
const apiUrl = process.env.EXPO_PUBLIC_API_URL;

// ❌ Wrong — server-side keys must never be in mobile code
const anthropicKey = process.env.ANTHROPIC_API_KEY; // NEVER
```

---

## Key Rotation Protocol

### Routine Rotation (quarterly)
1. Generate new key from provider dashboard
2. Add new key to Railway/EAS with `_NEW` suffix
3. Deploy backend with both old and new keys accepted (overlap period)
4. Remove `_NEW` suffix, delete old key
5. Verify all services operational

### Emergency Rotation (breach suspected)
1. Immediately invalidate compromised key at provider
2. Generate new key
3. Update Railway/EAS variables (no deploy needed — hot reload)
4. Notify team

---

## Pre-commit Check

Add to CI pipeline (Sprint 5):
```bash
# Detect real secrets committed accidentally
git secrets --scan
# or: gitleaks detect --source . --verbose
```

Common patterns to block:
- `sk-ant-api03-` (Anthropic API key prefix)
- `sk_test_` / `sk_live_` (Clerk secret key prefix)
- `DATABASE_URL=postgresql://` with non-placeholder credentials

---

## Audit Trail

| Date | Action | Who |
|------|--------|-----|
| Sprint 1 | Initial secrets setup in Railway | Dev team |
| Sprint 5 | Add gitleaks to CI | Dev team |

---

## Common Mistakes

| Mistake | Consequence | Fix |
|---------|------------|-----|
| Hardcoding API key in component | Key exposed in bundle | Move to `process.env.EXPO_PUBLIC_*` via EAS |
| Committing `.env.local` | Credentials in git history | `git rm --cached .env.local`, rotate keys |
| Using `ANTHROPIC_API_KEY` in mobile app | Private key in IPA | Always proxy through backend tRPC |
| Not validating `CRON_SECRET` | Cron endpoint open to internet | Add header check immediately |
