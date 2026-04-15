# PRD: WHOOP.RU — Software-only Wellness App for Russian IT Professionals

**Version:** 1.0 MVP  
**Date:** 2026-04-15  
**Status:** In Development (Sprint 2 / 10)

---

## 1. Problem Statement

Russian IT professionals suffer disproportionately from burnout. Existing wearable-based solutions like WHOOP ($239/year, US market, no Russian localization) are inaccessible. There is no Russian-language recovery analytics product that connects physiological data to workload patterns.

**Pain:** Developers don't know if their body is ready for a hard workout or needs rest. They overtrain, under-recover, burn out.

---

## 2. Product Vision

A software-only iOS app that calculates a personalized Recovery Score from Apple HealthKit data (HRV, RHR, sleep stages) and delivers daily AI coaching in Russian. No proprietary hardware. Works with any device that syncs to Apple Health.

**Tagline:** "Ваш спортивный аналитик"

---

## 3. Target Segments

| Segment | Description | Size |
|---------|-------------|------|
| IT Burnout Preventer | Dev/PM 28-40, 1-2 workouts/week, chronic stress, wants data-driven recovery | Primary |
| Sport Performance Optimizer | Dev/PM 25-38, 4+ workouts/week, wants training load analytics | Secondary |
| Biohacker | Tech-savvy, all metrics, experimentation focus | Tertiary |

**Primary persona:** Максим, 32, backend developer, runs 3×/week, uses Apple Watch Series 8. Wants to know if he can do a hard workout today or needs rest.

---

## 4. MVP Scope (60 days)

### 4.1 In MVP

| # | Feature | Priority |
|---|---------|----------|
| 1 | Auth: Email + Apple Sign In via Clerk | P0 |
| 2 | Apple HealthKit integration (HRV, RHR, sleep stages, SpO2, resp rate, workout HR) | P0 |
| 3 | Recovery Score (0–100%) | P0 |
| 4 | Strain Score (0–21) | P0 |
| 5 | Sleep Score (0–100%) | P0 |
| 6 | Personalized rolling 30-day baseline | P0 |
| 7 | Daily AI coaching message (Russian, Claude Haiku API) | P1 |
| 8 | Morning push notification with Recovery Score | P1 |
| 9 | 7-day history (free tier) | P1 |
| 10 | Pro subscription via StoreKit 2 (599₽/mo, 4990₽/yr) | P0 |
| 11 | Pro: unlimited history + detailed analytics | P1 |
| 12 | 3-screen onboarding (permissions → profile → first score) | P0 |

### 4.2 Out of MVP

- Calendar/Jira/GitHub integration (Phase 2)
- Android (Phase 2)
- Mi Band / Huawei / Garmin native SDKs (Phase 2, via Terra API)
- On-prem vLLM (Phase 2)
- YooKassa payments (Phase 2, iOS only uses StoreKit)
- Referral mechanics (Phase 2)
- English localization (Phase 2)

---

## 5. Success Metrics (Definition of Done)

| Metric | Target |
|--------|--------|
| Recovery Score computed correctly | 10+ beta users confirm correlation with subjective feel |
| Morning push delivered without app open | ✓ |
| Pro subscription via StoreKit 2 | Feature gates working |
| App Store approved | ✓ |
| D7 retention | ≥ 30% |
| Free→Pro conversion | ≥ 3% (month 1) |

---

## 6. Pricing

| Tier | Price | Features |
|------|-------|---------|
| Free | 0₽ | 7-day history, today's scores, AI coaching |
| Pro Monthly | 599₽/mo | Unlimited history, detailed analytics, trend charts |
| Pro Annual | 4990₽/yr | Same as Pro Monthly (17% discount) |

**StoreKit 2 product IDs:**  
- `com.whoopru.pro.monthly` — 599₽/month  
- `com.whoopru.pro.annual` — 4990₽/year

---

## 7. Constraints

- **Platform:** iOS only (MVP). Requires iOS 16+ and Apple Watch for HRV data.
- **Wearables:** Only Apple HealthKit (covers Apple Watch, Garmin, Polar via Health sync).
- **Auth:** Clerk. No custom auth implementation.
- **AI:** Claude Haiku API (Anthropic). No on-prem LLM in MVP.
- **Payments:** StoreKit 2 mandatory for iOS in-app subscriptions (Apple policy).
- **Infrastructure:** Railway/Render MVP → HOSTKEY VPS Phase 2.
- **Team:** 2 developers + 0.25 designer + 0.5 PM.
- **Timeline:** 60 days to TestFlight, 90 days to App Store.
