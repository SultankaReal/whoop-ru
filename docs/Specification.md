# Specification: WHOOP.RU User Stories & Acceptance Criteria

**Version:** 1.0 MVP  
**Date:** 2026-04-15

---

## Epic 1: Authentication & Onboarding

### US-001: Apple Sign In
**As a** new user,  
**I want** to sign in with my Apple ID in one tap,  
**So that** I can start the app without creating a password.

**Acceptance Criteria:**
- AC-001.1: Given app is open and user taps "Войти через Apple", when Apple ID authentication completes, then user is signed in within 3 seconds
- AC-001.2: Given user completes Apple Sign In for the first time, when authentication succeeds, then user record is created in DB via Clerk webhook within 5 seconds
- AC-001.3: Given user has previously signed in, when user reopens app, then session is restored from SecureStore without re-authentication
- AC-001.4: Given Apple authentication fails (network error), when error occurs, then user sees Russian error message with retry option
- AC-001.5: Given user denies Apple Sign In, when denial occurs, then user is offered email sign-in alternative

**Security Criteria:**
- SC-001.1: Clerk token is stored in iOS SecureStore (not AsyncStorage/plaintext)
- SC-001.2: JWT is verified server-side on every tRPC protected procedure call

---

### US-002: HealthKit Permissions
**As a** new user on onboarding screen 1,  
**I want** to grant Apple Health access with clear explanation of why each data type is needed,  
**So that** I understand what data is used and trust the app.

**Acceptance Criteria:**
- AC-002.1: Given user is on permissions screen, when they tap "Открыть Apple Health", then iOS HealthKit permission dialog appears within 1 second
- AC-002.2: Given user grants all permissions, when onboarding continues, then app proceeds to profile screen
- AC-002.3: Given user denies HealthKit access, when denial occurs, then app shows explanation with "Настройки" deep link and "Продолжить без данных" option
- AC-002.4: Given permissions screen, all 4 data types (HRV, RHR, sleep, SpO2) are displayed with plain-Russian explanations before iOS dialog appears
- AC-002.5: Given user previously denied and then re-grants in iOS Settings, when user returns to app, then sync works without re-onboarding

---

### US-003: Profile Setup
**As a** new user on onboarding screen 2,  
**I want** to set my age, sex, and sport type,  
**So that** my Recovery Score is calibrated to my personal norms rather than population averages.

**Acceptance Criteria:**
- AC-003.1: Given user is on profile screen, when they tap "Продолжить" without filling fields, then app proceeds (all fields optional)
- AC-003.2: Given user enters age outside 13-100, when they attempt to save, then input is rejected with validation message
- AC-003.3: Given user selects sport type and saves, when profile is persisted, then server confirms save within 2 seconds
- AC-003.4: Given user taps "Пропустить", when skip is tapped, then app proceeds to first-score screen without saving

---

## Epic 2: Core Scores

### US-004: Recovery Score Calculation
**As a** user who has worn Apple Watch during sleep,  
**I want** to see a Recovery Score (0–100%) every morning,  
**So that** I can decide whether to train hard or rest today.

**Acceptance Criteria:**
- AC-004.1: Given user has ≥1 HRV sample and ≥1 RHR sample for the day, when scores.today is queried, then Recovery Score is returned within 200ms
- AC-004.2: Given user has <7 days of data (no personal baseline), when Recovery Score is calculated, then population norms (HRV=45ms, RHR=65bpm) are used as baseline
- AC-004.3: Given user has ≥30 days of data, when Recovery Score is calculated, then rolling 30-day personal median is used as baseline
- AC-004.4: Given Recovery Score ≥67, then ring color is green (#22c55e); 34-66 = yellow (#eab308); 0-33 = red (#ef4444)
- AC-004.5: Given no HealthKit data for the day, when dashboard loads, then "—" is shown instead of a score (no crash)
- AC-004.6: Given score computed, then components (HRV contribution, RHR contribution, sleep contribution, resp rate contribution) are stored in DB for transparency

**Algorithm Spec:**
```
Recovery = HRV_score × 0.40 + RHR_score × 0.30 + Sleep_score × 0.20 + RespRate_score × 0.10
HRV_score   = normalize(current_hrv / baseline_hrv)   // higher = better
RHR_score   = normalize(baseline_rhr / current_rhr)   // lower RHR = better (inverted)
normalize(x) = clamp(x, 0.5, 1.5) → rescale to 0–100
```

---

### US-005: Sleep Score
**As a** user,  
**I want** to see a Sleep Score (0–100%) each morning,  
**So that** I understand how restorative my sleep was, not just how long.

**Acceptance Criteria:**
- AC-005.1: Given sleep stage data (deep, REM, light, awake) from HealthKit, when Sleep Score is computed, then score reflects: duration 40%, deep sleep 25%, REM 25%, efficiency 10%
- AC-005.2: Given 8 hours with 20% deep sleep and 22% REM, when score is computed, then score is ≥75
- AC-005.3: Given no sleep data for the night, when Sleep Score is requested, then null is returned (not 0)
- AC-005.4: Given Sleep Score, then minutes of deep, REM, light, and awake sleep are stored alongside the score

---

### US-006: Strain Score
**As a** user who logged a workout,  
**I want** to see a Strain Score (0–21) for the day,  
**So that** I can understand my training load relative to my capacity.

**Acceptance Criteria:**
- AC-006.1: Given workout HR samples covering 6 zones, when Strain Score is computed, then zones with higher HR percentages contribute more weight (zone 6 × 5.0 vs zone 2 × 0.5)
- AC-006.2: Given no workout HR samples for the day, when Strain is requested, then null is returned (not 0)
- AC-006.3: Given Strain Score ≥16, then level is "very-hard"; 12-15 = "hard"; 7-11 = "moderate"; <7 = "light"
- AC-006.4: Given user profile with maxHr=185, when zone boundaries are calculated, then zone 4 = 70-80% of maxHr = 129-148 bpm

---

### US-007: Personalized Baseline
**As a** user who has used the app for 30+ days,  
**I want** my scores to be calculated against my personal rolling median (not population averages),  
**So that** my Recovery Score reflects MY body's normal, not a generic reference.

**Acceptance Criteria:**
- AC-007.1: Given ≥7 days of HRV samples, when baseline is computed, then rolling 30-day median (P50) is stored
- AC-007.2: Given baseline computation, then P25 and P75 are also stored for future trend visualization
- AC-007.3: Given new HealthKit sync completes, when baseline queue job runs, then baseline is updated within 5 minutes
- AC-007.4: Given <7 days of samples for a metric, when baseline is computed, then population default is used with sampleCount tracked

---

## Epic 3: Daily Experience

### US-008: Morning Push Notification
**As a** user,  
**I want** to receive a push notification at ~7am with my Recovery Score,  
**So that** I know my recovery status before starting my day without opening the app.

**Acceptance Criteria:**
- AC-008.1: Given user has granted push permissions, when 7:00am user timezone arrives, then push is delivered with Recovery Score, color emoji, and 1-line coaching hint
- AC-008.2: Given push notification is tapped, when notification is tapped, then app opens directly to Dashboard screen
- AC-008.3: Given user has Recovery Score = null (no data), when morning cron runs, then push is skipped (no "null%" notification sent)
- AC-008.4: Given user has not opened the app for 3+ days, when push is due, then it is still delivered (Background Delivery keeps data fresh)

---

### US-009: AI Coaching Message
**As a** user,  
**I want** to see a 1–2 sentence personalized coaching message each morning in Russian,  
**So that** I get actionable recovery advice tailored to today's specific scores.

**Acceptance Criteria:**
- AC-009.1: Given Recovery Score is computed, when coaching.today is queried, then message is returned within 3 seconds (cached or freshly generated)
- AC-009.2: Given message already generated for today, when user queries coaching.today again, then cached message is returned (no duplicate API call)
- AC-009.3: Given all three scores (recovery, sleep, strain) are available, when prompt is built, then all three are included in context
- AC-009.4: Given Claude API call fails, when failure occurs, then fallback message based on recovery score band is returned (not an error)
- AC-009.5: Message length: 1–2 sentences, maximum 120 tokens, always in Russian

---

### US-010: Dashboard
**As a** user,  
**I want** to see today's Recovery Ring, Strain card, Sleep card, and AI message on one screen,  
**So that** I get my complete wellness summary at a glance in under 5 seconds after opening the app.

**Acceptance Criteria:**
- AC-010.1: Given user opens app while signed in, when Dashboard renders, then Recovery Ring, Strain card, Sleep card are visible within 3 seconds
- AC-010.2: Given user pulls to refresh, when refresh completes, then HealthKit sync runs, scores recompute, and screen updates within 10 seconds
- AC-010.3: Given scores are null (no data yet), when Dashboard renders, then "—" is shown in cards without crash or spinner loop
- AC-010.4: Given user has free tier, when score history tab is opened, then 7-day limit is enforced with Pro upgrade prompt

---

## Epic 4: HealthKit Data Sync

### US-011: Manual & Automatic HealthKit Sync
**As a** user,  
**I want** my health data to sync automatically when I open the app AND when Apple Watch writes new data in the background,  
**So that** my scores are always up to date without me having to manually tap sync.

**Acceptance Criteria:**
- AC-011.1: Given user opens app, when app enters foreground, then HealthKit sync for last 2 days runs automatically
- AC-011.2: Given Background Delivery is registered, when Apple Watch writes new HRV/sleep data (typically 6-8am), then app is woken and sync runs within 15 minutes
- AC-011.3: Given sync completes with new samples, when samples are stored, then DailyScore computation is enqueued within 1 second
- AC-011.4: Given same sample already exists in DB, when sync runs again, then duplicate is skipped (skipDuplicates: true)
- AC-011.5: Given network error during sync, when error occurs, then user sees "Ошибка синхронизации" with manual retry button

---

## Epic 5: Monetization

### US-012: Free Tier Feature Gates
**As a** free-tier user,  
**I want** access to today's scores and 7-day history,  
**So that** I can evaluate the product value before subscribing.

**Acceptance Criteria:**
- AC-012.1: Given free tier user, when scores.history is queried with days=30, then only 7 days of data are returned
- AC-012.2: Given free tier user viewing history, when they scroll past 7 days, then Pro upgrade prompt appears
- AC-012.3: Given free tier user, when they access today's scores and AI coaching, then full access is granted (no gating on daily use)

---

### US-013: Pro Subscription via StoreKit 2
**As a** user who wants full history and analytics,  
**I want** to subscribe to Pro (599₽/mo or 4990₽/yr) via Apple Pay,  
**So that** I get unlimited history without leaving the iOS ecosystem.

**Acceptance Criteria:**
- AC-013.1: Given user taps "Подписаться" on paywall, when StoreKit purchase completes, then Pro tier is activated within 5 seconds
- AC-013.2: Given Apple sends DID_RENEW notification to /api/webhooks/apple, when webhook is received, then subscription expiry is updated in DB
- AC-013.3: Given subscription expires and Apple sends EXPIRED notification, when webhook is received, then user tier reverts to "free" within 1 minute of webhook
- AC-013.4: Given purchase flow, when appAccountToken is set, then it equals the user's Clerk ID (enables webhook-to-user mapping)
- AC-013.5: Given sandbox test environment, when purchase is made, then StoreKit sandbox transaction is handled identically to production

---

## Non-Functional Requirements

### NFR-001: Performance
- Recovery Score computation: < 200ms per user
- tRPC endpoint p95 response time: < 500ms
- App cold start to Dashboard visible: < 3 seconds on iPhone 12+

### NFR-002: Availability
- API uptime: ≥ 99.5% (Railway/Render SLA)
- Nightly batch completion: ≥ 99% of active users scored by 5:00am MSK

### NFR-003: Data Privacy
- Health data stored in Russia (Railway EU/RU region) or declared to App Store review
- No health data sent to third parties except: Anthropic API (coaching text only, not raw metrics)
- Apple HealthKit privacy nutrition label: category "Health & Fitness"

### NFR-004: Security
- All tRPC protected procedures verify Clerk JWT
- Apple webhook payloads verified via Svix signature (Clerk) and JWS parsing (Apple)
- CRON_SECRET required for /api/cron/* endpoints
- No API keys in client-side code (Expo app uses ENV from EAS Secrets)

### NFR-005: Compatibility
- iOS 16.0 minimum (HealthKit sleep stages require watchOS 9+)
- React Native 0.73 / Expo SDK 50
- Apple Watch Series 4+ for HRV data
