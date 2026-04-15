# BDD Test Scenarios: WHOOP.RU MVP

**Generated:** 2026-04-15  
**Stories covered:** US-001, US-004, US-011, US-013 (highest risk stories)

---

## Feature: Apple Sign In (US-001)

```gherkin
Feature: Apple Authentication

  Background:
    Given the WHOOP.RU app is installed on iPhone with iOS 16+
    And Clerk publishable key is configured

  Scenario: Successful Apple Sign In creates user and session
    Given user is on the sign-in screen
    When user taps "Войти через Apple" and completes Face ID
    Then user record is created in DB within 5 seconds via Clerk webhook
    And user is navigated to the Dashboard screen
    And Clerk session token is stored in iOS SecureStore

  Scenario: Network timeout during Apple Sign In shows Russian error
    Given user is on the sign-in screen
    And network is unavailable
    When user taps "Войти через Apple"
    Then Russian error message is visible within 3 seconds
    And a "Повторить" retry button is present
    And no crash occurs

  Scenario: Returning user session restored from SecureStore without re-auth
    Given user previously signed in successfully
    And SecureStore contains a valid Clerk token
    When user relaunches the app
    Then session is restored from SecureStore
    And user reaches Dashboard without Apple authentication dialog

  Scenario: Unauthorized tRPC call is rejected with 401
    Given a request is made to a protected tRPC endpoint
    And no valid Clerk JWT is present in Authorization header
    When the request reaches the server
    Then server returns HTTP 401 UNAUTHORIZED
    And no user data is returned
```

---

## Feature: Recovery Score Calculation (US-004)

```gherkin
Feature: Daily Recovery Score

  Background:
    Given user is authenticated
    And user has an Apple Watch Series 4+ paired

  Scenario: Recovery Score computed correctly from HRV and RHR (happy path)
    Given user's 30-day baseline HRV is 52ms and RHR is 63bpm
    And today's HRV sample is 58ms and RHR is 61bpm
    When scores.today tRPC procedure is called
    Then Recovery Score is returned within 200ms
    And score is between 60–80 (above baseline due to higher HRV, lower RHR)
    And ring color is yellow (#eab308) or green (#22c55e)

  Scenario: Population norms used as baseline for new user (<7 days data)
    Given user has 3 days of HRV/RHR history
    When Recovery Score is computed
    Then baseline HRV used is 45ms (population default)
    And baseline RHR used is 65bpm (population default)

  Scenario: Dashboard shows placeholder when no HealthKit data exists
    Given user has zero HRV and RHR samples for today
    When Dashboard screen renders
    Then Recovery Ring displays "—" instead of a number
    And no exception or error banner is shown

  Scenario: Score computation completes within performance budget
    Given user has 35 days of health samples in DB
    When scores.compute is triggered via tRPC mutation
    Then DailyScore is written to DB
    And computation time is logged; if >200ms a warning is logged to stdout
```

---

## Feature: HealthKit Data Synchronization (US-011)

```gherkin
Feature: Automatic Health Data Synchronization

  Background:
    Given user has granted HealthKit permissions for HRV, RHR, sleep, SpO2
    And Background Delivery observers are registered at app startup

  Scenario: Foreground sync runs automatically on app open
    Given app has been in background for >30 minutes
    When user brings app to foreground
    Then HealthKit sync for the last 2 days is triggered automatically
    And any new samples are sent to health.sync tRPC endpoint

  Scenario: Background Delivery wakes app and syncs new Apple Watch data
    Given Apple Watch writes new overnight HRV and sleep data at 6:30am
    And app is in background (iOS closed the process)
    When iOS Background Delivery fires
    Then app process is woken by iOS within 15 minutes of data write
    And 1-day HealthKit sync is triggered
    And daily score is enqueued for recomputation

  Scenario: Duplicate health samples are silently skipped
    Given health sample (type=hrv, value=54.2, recordedAt=2026-04-15T06:30:00Z) already in DB
    When sync sends same sample again
    Then DB INSERT uses skipDuplicates: true
    And total record count does not increase
    And no error is returned to mobile app

  Scenario: Sync error shows actionable error state (no crash)
    Given API server is unreachable
    When useHealthKit.syncData() is called
    Then isSyncing state returns to false
    And error state contains "Ошибка синхронизации"
    And UI shows "Повторить" button without crashing
```

---

## Feature: Pro Subscription via StoreKit 2 (US-013)

```gherkin
Feature: In-App Subscription Purchase

  Background:
    Given user is authenticated with Clerk
    And app runs in production or StoreKit sandbox
    And Apple server-to-server webhook is configured at /api/webhooks/apple

  Scenario: Monthly subscription purchased and Pro tier activates
    Given user is on the paywall screen
    When user taps "Подписаться" for 599₽/month product
    And StoreKit transaction completes successfully
    Then tRPC receives subscription activation signal
    And user.tier becomes "pro" in DB within 5 seconds
    And Pro features (unlimited history) are accessible immediately

  Scenario: DID_RENEW webhook updates subscription expiry
    Given user has an active Pro subscription
    When Apple sends signed DID_RENEW notification to /api/webhooks/apple
    And Svix/JWS signature is valid
    Then subscription.expires_at is updated in DB within 30 seconds
    And user tier remains "pro"

  Scenario: EXPIRED webhook downgrades user to free tier
    Given user's subscription has expired
    When Apple sends signed EXPIRED notification to /api/webhooks/apple
    Then user tier is set to "free" within 1 minute of webhook receipt
    And history access is limited to 7 days on next scores.history query

  Scenario: Webhook with invalid signature is rejected
    Given a POST request arrives at /api/webhooks/apple
    And the JWS signature is forged or tampered
    When the webhook handler parses the payload
    Then HTTP 400 is returned
    And no DB changes are made
    And incident is logged to error tracking

  Scenario: StoreKit sandbox purchase handled identically to production
    Given app is in TestFlight (sandbox mode)
    When monthly sandbox purchase completes
    Then appAccountToken = user's Clerk ID is passed in purchase metadata
    And Apple sandbox webhook fires to /api/webhooks/apple
    And user tier becomes "pro" in staging DB within 5 seconds
```

---

## Feature: AI Coaching Message (US-009)

```gherkin
Feature: Daily AI Health Coaching

  Scenario: Coaching message generated and cached for the day
    Given today's Recovery Score is 72, Sleep Score 68, Strain 8.5
    When coaching.today tRPC procedure is called
    Then Claude Haiku API is called with all three scores in prompt
    And response is a 1–2 sentence Russian message
    And message is stored in coaching_messages table for today
    And response time is under 3 seconds

  Scenario: Cached message returned on second call (no duplicate API request)
    Given coaching message already stored for today
    When coaching.today is called a second time
    Then cached message from DB is returned
    And no Anthropic API call is made

  Scenario: Claude API failure returns score-based fallback message
    Given Claude API returns HTTP 500 error
    When coaching.today is called
    Then fallback message is returned based on recovery score band
    And no error is exposed to the mobile app
    And API failure is logged to server error tracking
```

---

## Feature: Morning Push Notifications (US-008)

```gherkin
Feature: Morning Recovery Push Notification

  Scenario: Push delivered at 7am with correct score and emoji
    Given user has Recovery Score of 81 (green) computed for today
    And user has granted push notification permissions
    When nightly cron sends morning push at 07:00–07:30 user timezone
    Then push notification is delivered to device
    And notification body contains score "81%" and green emoji "🟢"

  Scenario: Push skipped when Recovery Score is null
    Given user has no HealthKit data for today
    And Recovery Score is null
    When morning push cron runs
    Then no push notification is sent to this user
    And skip is logged without error

  Scenario: Tapping push opens Dashboard directly
    Given push notification is delivered with today's Recovery Score
    When user taps the notification
    Then app opens to Dashboard tab (not sign-in screen)
    And Dashboard renders within 3 seconds
```
