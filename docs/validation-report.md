# Validation Report: WHOOP.RU MVP

**Date:** 2026-04-15  
**Validators:** requirements-validator (5 agents: stories, acceptance, architecture, coherence, security+BDD)  
**Docs validated:** PRD.md, Specification.md, Architecture.md  

---

## 🟡 VERDICT: CAVEATS — Proceed with noted fixes

> Warnings exist. No BLOCKED items. Proceed to toolkit generation with fixes tracked below.

---

## Summary

| Agent | Stories / Items | Avg Score | Blocked | Warnings |
|-------|----------------|-----------|---------|---------|
| INVEST (user stories) | 13 stories | 69/100 | 0 | 5 (score 33-50) |
| SMART (acceptance criteria) | 58 ACs | 20/30 | 0 | 20 weak ACs |
| Architecture | 8 checks | 6/8 pass | 0 | 1 partial, 1 fail |
| Cross-doc coherence | 5 checks | 4/5 pass | 0 | 1 critical gap |
| Security | 4 stories | 20/25 avg | 0 | 2 stories at 15/25 |
| **OVERALL** | | **68/100** | **0** | **28 items** |

---

## A. INVEST Analysis (User Stories)

| Story | Title | I | N | V | E | S | T | Score | Status |
|-------|-------|---|---|---|---|---|---|-------|--------|
| US-001 | Apple Sign In | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 100 | READY |
| US-002 | HealthKit Permissions | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 100 | READY |
| US-003 | Profile Setup | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 100 | READY |
| US-004 | Recovery Score | ⚠️ | ✅ | ✅ | ⚠️ | ⚠️ | ✅ | 50 | ⚠️ WARN |
| US-005 | Sleep Score | ✅ | ✅ | ✅ | ⚠️ | ✅ | ✅ | 83 | READY |
| US-006 | Strain Score | ✅ | ✅ | ✅ | ⚠️ | ✅ | ✅ | 83 | READY |
| US-007 | Personalized Baseline | ⚠️ | ⚠️ | ✅ | ⚠️ | ⚠️ | ✅ | 33 | ⚠️ WARN |
| US-008 | Morning Push | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 100 | READY |
| US-009 | AI Coaching | ⚠️ | ✅ | ✅ | ⚠️ | ⚠️ | ✅ | 50 | ⚠️ WARN |
| US-010 | Dashboard | ⚠️ | ⚠️ | ✅ | ⚠️ | ⚠️ | ✅ | 33 | ⚠️ WARN |
| US-011 | HealthKit Sync | ⚠️ | ✅ | ✅ | ⚠️ | ⚠️ | ✅ | 50 | ⚠️ WARN |
| US-012 | Free Tier Gates | ✅ | ✅ | ✅ | ⚠️ | ✅ | ✅ | 83 | READY |
| US-013 | Pro Subscription | ⚠️ | ⚠️ | ✅ | ⚠️ | ⚠️ | ✅ | 33 | ⚠️ WARN |

**Average INVEST score: 69/100** — 8 READY, 5 WARN, 0 BLOCKED

**Primary concern:** US-004, US-007, US-009, US-010, US-011, US-013 score low on I (Independent) and S (Small) because they have deep prerequisite dependencies. This is expected for a 5-story epic cascade — not a design flaw, but a sequencing risk. **Mitigation:** Sprint 2→3 sequencing follows natural dependency order.

---

## B. SMART Analysis (Acceptance Criteria)

**58 ACs analyzed. 20 weak (34%). 0 blocked.**

### Well-written ACs (score ≥24/30)
- AC-001.1/2, AC-002.1/4, AC-003.3, AC-004.1/2/3/4, AC-005.1/2/3/4, AC-006.1/2/3/4, AC-007.1/2/3/4, AC-008.3/4, AC-009.1/2/5, AC-010.1/2/4, AC-011.1/2/3/4, AC-012.1, AC-013.1/3/4, NFR-001/002

### Weak ACs requiring strengthening

| AC | Issue | Fix |
|----|-------|-----|
| AC-001.3 | "session restored" — no timing | Add: "session token available within 500ms of app start" |
| AC-001.4/5 | "message shown", "offered" — not measurable | Add: "error banner visible within 1s; tap navigates to sign-in-email screen" |
| AC-002.2/3/5 | "proceeds" — undefined | Add explicit navigation target + timing |
| AC-003.1/4 | "proceeds" — vague | Define: "next screen loads within 1 second" |
| AC-004.5/6 | "shows —", "stored" — not measurable | Add: "no exception thrown; null rendered as em dash in ScoreCard" |
| AC-008.1 | "~7am" imprecise | Change to "between 07:00–07:30 user timezone" |
| AC-008.2 | "opens dashboard" — no timing | Add: "dashboard renders within 3 seconds of tap" |
| AC-009.3/4 | "all 3 scores in prompt" — unverifiable | Add logging assertion; define fallback text explicitly |
| AC-010.3 | "no crash" — not measurable | Add: "ScoreCard renders '—' and no exception logged" |
| AC-011.5 | "error shown" — vague | Add: "toast with 'Ошибка синхронизации' visible ≥3 seconds with 'Повторить' button" |
| AC-012.2/3 | "prompt appears", "full access" | Add scroll position trigger; enumerate which features are ungated |
| AC-013.2 | "updated" — no timing | Add: "expires_at updated in DB within 30 seconds of webhook receipt" |
| AC-013.5 | "sandbox identical" — not measurable | Add: "StoreKit sandbox test matrix: monthly, annual, renewal, cancellation" |

---

## C. Architecture Validation

| Check | Result |
|-------|--------|
| Distributed Monolith + Docker Compose | ✅ PASS |
| All PRD features have architectural home | ✅ PASS |
| Data flows documented | ✅ PASS |
| Security concerns addressed | ✅ PASS |
| Scalability path documented | ✅ PASS |
| DB schema covers all entities | ⚠️ PARTIAL (missing: push delivery logs, workout metadata, schema enum types) |
| Worker/async architecture | ✅ PASS |
| Monitoring, CI/CD, rate limiting | ❌ FAIL |

### Critical gaps (Sprint 3–5 scope)
1. **Push notification backend** — No APNS cert flow, delivery queue, or retry strategy documented. Add to Sprint 3.
2. **Observability** — No Sentry, structured logging, or APM. Add to Sprint 5 (pre-launch).
3. **CI/CD** — GitHub Actions workflow not defined. Add before Sprint 4.
4. **Rate limiting** — No middleware on tRPC or webhook endpoints. Add to NFR-004.
5. **Claude API error budget** — No documented timeout, retry count, or cost cap. Add to Specification.

---

## D. Cross-Document Coherence

| Check | Result |
|-------|--------|
| All PRD features → user stories | ✅ All 12 mapped |
| All spec entities → DB schema | ✅ All 7 tables mapped |
| Timing contradictions | ⚠️ 3 timing mismatches (acceptable) |
| Undefined dependencies | ⚠️ 3 artifacts (Pro upgrade prompt, fallback message, coaching snapshot schema) |
| Orphan artifacts | ⚠️ 2 (max_hr in profile, resp_rate in onboarding scope) |

### Critical gap: Onboarding scope vs Recovery algorithm
- AC-002.4 lists 4 data types (HRV, RHR, sleep, SpO2) but excludes respiratory rate
- Recovery algorithm uses RespRate at 10% weight
- **Fix:** Add respiratory rate to onboarding explanation, or note it as "collected silently"

### Action items
1. Define "Pro upgrade prompt" component in Specification (where, when, what text)
2. Define fallback coaching messages per recovery band in Specification
3. Add coaching `score_snapshot` schema: `{ recovery: number|null, strain: number|null, sleep: number|null }`
4. Add `max_hr` to US-003 profile setup (currently user profiles mention age/sex/sport, not max_hr)

---

## E. Security Validation

| Story | Input Val | Auth | AuthZ | Data Prot | Webhook | Secrets | Score |
|-------|-----------|------|-------|-----------|---------|---------|-------|
| US-001 | ✅ | ✅ | ✅ | ✅ | N/A | ✅ | 25/25 |
| US-011 | ✅ | ✅ | ✅ | ✅ | N/A | ✅ | 25/25 |
| US-013 | ✅ | ✅ | ✅ | ✅ | ⚠️ | ✅ | 15/25 |
| NFR-004 | ✅ | ✅ | ✅ | ✅ | ⚠️ | ✅ | 15/25 |

**Webhook gaps (US-013, NFR-004):** JWS parsing implemented but no timestamp validation (replay attack prevention) or explicit CA pinning for Apple's root certificate. **Fix:** Add `exp` claim validation in webhook handler; add `APPLE_ROOT_CERT` verification in Phase 2.

---

## F. BDD Scenarios

See `docs/test-scenarios.md` for full Gherkin scenario set.

---

## G. Fix Tracker

| # | Issue | Severity | Sprint | Owner |
|---|-------|----------|--------|-------|
| F-01 | Add resp_rate to onboarding scope (AC-002.4) | HIGH | 3 | Mobile dev |
| F-02 | Define Pro upgrade prompt component | MEDIUM | 4 | PM |
| F-03 | Define fallback coaching messages (3 bands) | MEDIUM | 3 | Backend dev |
| F-04 | Tighten 20 weak ACs with timing/measurability | MEDIUM | ongoing | PM |
| F-05 | Add push notification backend architecture | HIGH | 3 | Backend dev |
| F-06 | Add Apple webhook replay attack prevention | HIGH | 4 | Backend dev |
| F-07 | Add Sentry + structured logging | MEDIUM | 5 | Backend dev |
| F-08 | Define GitHub Actions CI/CD workflow | LOW | 4 | Any |
| F-09 | Add rate limiting middleware to tRPC | MEDIUM | 4 | Backend dev |
| F-10 | Add coaching snapshot schema to Specification | LOW | immediate | PM |

---

> ⚠️ **Disclaimer:** This analysis is generated by AI based on project documentation.
> Validation scores are heuristic estimates. For production-readiness, conduct manual review with domain experts.
