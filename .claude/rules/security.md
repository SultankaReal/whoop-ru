# Security Rules — WHOOP.RU

## Authentication & Authorization

### Clerk JWT — Server Side
- Every tRPC `protectedProcedure` MUST verify Clerk JWT via `auth()` from `@clerk/nextjs/server`
- Never trust client-side user ID; always derive from verified JWT
- JWT is verified on every request — no caching of auth state on server
- Unauthorized tRPC calls must return HTTP 401, never 200 with empty data

### iOS Token Storage
- Clerk session token MUST be stored in iOS SecureStore via `@clerk/clerk-expo`
- **NEVER** use `AsyncStorage`, `MMKV`, or any plaintext storage for auth tokens
- Token must be available within 500ms of app start (AC-001.3)
- Session restoration from SecureStore happens without re-authentication dialog

## Webhook Security

### Apple StoreKit S2S Webhooks (`/api/webhooks/apple`)
- Parse and verify JWS (JSON Web Signature) payload before any DB operation
- Validate `exp` claim to prevent replay attacks (added per F-06)
- Any request with invalid/missing JWS signature → HTTP 400, no DB changes
- Log invalid signature attempts to error tracking (Sentry in Sprint 5)
- In Phase 2: verify Apple root certificate (CA pinning, F-06)

### Clerk Webhooks (`/api/webhooks/clerk`)
- Verify Svix signature on every incoming webhook
- Use `webhook.verify()` from `svix` package — never trust raw payload
- Invalid signatures → HTTP 400 immediately

### Cron Endpoints (`/api/cron/*`)
- All cron routes MUST validate `X-Cron-Secret` header
- Secret injected via Railway environment variable `CRON_SECRET`
- Missing or wrong secret → HTTP 401 immediately
- Never expose cron routes publicly without this check

## Data Protection

### Health Data
- Raw HealthKit samples MUST NOT be logged (stdout, error tracking, analytics)
- Only aggregated metrics stored (P50 baselines, daily scores, components)
- Health data at rest: PostgreSQL with Railway EU/RU region (NFR-003)
- Third-party transmission: Anthropic API receives coaching text ONLY — not raw HRV/RHR/sleep values

### API Keys & Secrets
- All API keys: Railway Secrets (backend) or EAS Secrets (mobile build-time)
- Zero secrets in source code, `.env` committed to git, or IPA/APK bundle
- Environment variable names: `ANTHROPIC_API_KEY`, `CRON_SECRET`, `CLERK_SECRET_KEY`, `DATABASE_URL`
- Mobile: `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` only (public key, not secret)

## Input Validation

### tRPC Procedures
- All inputs validated with Zod schemas before processing
- Numeric ranges: age 13–100 (AC-003.2), score bounds 0–100
- String inputs: maximum length constraints, no SQL in user-controlled fields
- Prisma parameterized queries only — never raw SQL interpolation

### StoreKit Purchase Validation
- `appAccountToken` in purchase metadata MUST equal the user's Clerk ID
- Verify this mapping in webhook handler before updating subscription tier
- Never trust client-reported purchase status — always use server-to-server webhooks

## Rate Limiting (Sprint 4, F-09)

Add rate limiting middleware to:
- tRPC endpoints: per-user rate limit (100 req/min)
- Webhook endpoints: per-IP rate limit
- Claude API calls: per-user per-day budget

## Dependencies

- Keep `@clerk/nextjs`, `@clerk/clerk-expo` up to date (security patches)
- `svix` for Clerk webhook verification
- Never disable `strict` mode in TypeScript
