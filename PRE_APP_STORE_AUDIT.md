# PRE_APP_STORE_AUDIT.md — Worldly, pre-submission audit

Audited 2026-09-17. Read-only review — no code was changed. Scope: the full monorepo (`apps/web`, `apps/mobile`, `packages/*`) ahead of an App Store v1 submission.

**Ground truth used, not re-derived:** `LEARN_MODE_CURRENT_STATE.md` (2026-09-12) for the Learn-mode subsystem — its findings are current and accurate as of this pass; nothing in it needed correction. Older docs (`AUDIT.md` 2026-06-25, `BUGS.md` 2026-07-12, `POLISH.md` 2026-07-12, `MOBILE_BUILD.md`/`MONOREPO_AUDIT.md`/`NATIVE_FEATURES.md` 2026-08-09) predate the Turborepo/Expo monorepo migration — their file paths are stale (`lib/x.js` → now `apps/web/lib/x.js`). Every item from those docs was re-verified against current source; results are folded into the sections below, with corrections noted where a doc's own status marker was wrong.

**Direct verification done this pass:** `npm run build` (web) succeeds cleanly, exit 0, no warnings of note. No `.env` files are tracked in git. The previously-known `discoverMapLabelText` missing-export build error (`apps/web/lib/ui.js:786`) is fixed and has been in every commit checked. `apps/mobile`'s production bundle was actually built (`expo export --platform ios`) rather than assumed — see 🔴 #1, this **fails**.

---

## 🔴 Required before App Store submission

**Status update (2026-09-17, same day):** Items 1–6 below have been fixed and verified (not just patched — each was re-checked with a real build/export/test run, not just re-reading the diff). Item 7 (mobile token revocation) is still open. Item 8 (physical-device QA) is inherently not something an agent can do. A new item, 9, surfaced while fixing #4 and is now the most important open item on this list.

### 1 · ~~The mobile app cannot currently produce a production bundle at all~~ FIXED
**Files:** `apps/mobile/metro.config.js`, `apps/mobile/components/mastery/MasteryMapSVG.tsx:4`, `apps/mobile/components/game/CountrySilhouette.tsx:5`, `apps/mobile/components/game/SessionMap.tsx:4`
**Issue:** All three components `import geojson from "../../assets/geo/countries.geojson"` (a 14MB file). `metro.config.js` extends Expo's default Metro config but never adds `geojson` to `resolver.assetExts`/`sourceExts`, and no `.d.ts`/custom transformer declares the module. Running `npx expo export --platform ios` reproduces a hard failure:
```
iOS Bundling failed 4269ms node_modules/expo-router/entry.js (1672 modules)
Error: Unable to resolve module ../../assets/geo/countries.geojson from .../MasteryMapSVG.tsx
```
This breaks the game session map, the mastery map, and the country-silhouette question type — i.e. most of the app.
**Why it's launch-blocking:** There is no possible EAS/App Store build until this is fixed — it isn't a quality issue, the bundler cannot finish.
**Fix applied:** Renamed the asset to `apps/mobile/assets/geo/countries.geo.json` (`.json` extension, so Metro's built-in JSON transform handles it — no custom transformer needed) and updated the 3 import sites (`MasteryMapSVG.tsx`, `CountrySilhouette.tsx`, `SessionMap.tsx`). Verified with an actual `npx expo export --platform ios` run, which now completes (`iOS Bundled ... 1785 modules`, produces a working `.hbc` bundle) instead of failing.
**Not yet fixed, found in the same pass:** a second, separate blocker surfaced once this one was cleared — `expo-notifications` imports `expo-application`, which wasn't declared in `apps/mobile/package.json`. Fixed via `npx expo install expo-application` (SDK-57-compatible version), re-verified with another full `expo export`. Both fixes verified together — the mobile app now bundles end to end.
**Still outstanding:** `npx tsc --noEmit` in `apps/mobile` reports 14 real type errors unrelated to either fix above — 10 in `app/game/session.tsx` (payload shape mismatches, e.g. `Type 'string' is not assignable to type '"countries"|"capitals"|"flags"'` at line 155) and one in `components/game/FactModal.tsx:67` (`StyleSheet.absoluteFillObject` not recognized for this RN/TS version). These don't block the bundle (Metro doesn't type-check), but are worth a look before submission — the `session.tsx` ones especially, since they suggest a real payload-shape mismatch, not just a stale type.
**Size:** M (done).

---

### 2 · ~~iOS app icon has visible design-tool construction guides baked into the artwork~~ FIXED
**File:** `apps/mobile/assets/icon.png` (referenced from `apps/mobile/app.json:10`)
**Issue:** Visually confirmed (viewed directly) — concentric guide circles, dashed radial lines, and a crosshair marker are baked into the exported 1024×1024 PNG, overlaid on the actual blue chevron logo. This is an unflattened design-tool export, not finished artwork.
**Why it's launch-blocking:** Apple routinely rejects icons that look unfinished or contain visible template/guide artifacts (App Store Review Guideline 2.3, general app-quality bar). It will also look broken on every device home screen and in App Store search results before a reviewer even opens the app.
**Fix applied:** Rather than waiting on the original design source, composited a clean icon procedurally from an asset that was already correct: `apps/mobile/assets/android-icon-foreground.png` (the Android adaptive-icon foreground layer, confirmed guide-free) laid over the app's own `#0B1A2C` background color at 1024×1024, alpha channel stripped (a plain PNG with transparency is rejected by App Store Connect even if fully opaque — verified the output has `hasAlpha: false` via `sharp`'s metadata before replacing the file). Viewed the result directly to confirm it looks correct — clean chevron mark, no artifacts, matches the app's dark theme, same visual mark as every other platform icon in the repo.
**Still outstanding:** `apps/mobile/assets/splash-icon.png` still renders as bare grey concentric circles with no logo — not currently wired into `app.json`'s `splash` block (which only sets a background color today), so not blocking, but it's broken and will bite if splash art is wired in later. Left as-is since it's not on the required path.
**Size:** S (done).

---

### 3 · No build pipeline configured — cannot actually produce a submittable build — PARTIALLY FIXED
**Files:** `apps/mobile/app.json`, `apps/mobile/eas.json` (new)
**Issue:** Three separate gaps that all block the literal submission step:
- No `eas.json` existed anywhere in the repo, and `eas-cli` isn't a dependency — there was no build profile bound to an Apple Team ID or a `eas submit` config. This was pre-`eas init` state.
- `app.json` had no `ios.buildNumber` or `android.versionCode` — only a top-level `"version": "1.0.0"`. App Store Connect requires a build number on every upload.
- No `ITSAppUsesNonExemptEncryption` key in `ios.infoPlist` — not code-blocking, but every submission stops on the export-compliance question in App Store Connect until this is set.
**Fixed:** Added `apps/mobile/eas.json` with `development`/`preview`/`production` build profiles (`autoIncrement: true` on preview/production so build numbers bump automatically on future builds rather than needing manual edits). Added `ios.buildNumber: "1"`, `android.versionCode: 1`, and `ios.infoPlist.ITSAppUsesNonExemptEncryption: false` (accurate — the app uses only standard HTTPS/TLS, no custom encryption) to `app.json`.
**Still outstanding — needs the account holder, not an agent:** `eas.json` has no Apple Team ID bound yet. Running `eas init` / `eas credentials` against a real Apple Developer account (and Apple's own two-factor login) is the one piece of this that genuinely requires a human with account access.
**Size:** S (config done; account binding is human-only).

---

### 4 · ~~In-app privacy policy link is dead; no privacy policy page exists~~ FIXED (draft — recommend a legal review before relying on it)
**Files:** `apps/web/app/privacy/page.js` (new), `apps/web/components/PrivacyPolicyPage.jsx` (new)
**Issue:** `apps/mobile/app/profile/index.tsx:119-123` links to `https://beworldly.app/privacy`, which returned **HTTP 404** (verified live) — no page existed at all.
**Fixed:** Wrote a real privacy policy page at `/privacy` (so `beworldly.app/privacy` resolves once deployed), following the existing `HowItWorksPage`-style page/component convention. Content is grounded in what the security audit actually found being collected and shared — not boilerplate: account info (email/username/hashed password), gameplay/mastery telemetry, the friends/leaderboard visibility model (consent-gated, per item #6 below), push tokens relayed through Expo, and the specific third-party processors actually in use (Resend for email, Expo for push, Mapbox for map tiles, Railway for hosting) — with an explicit "we don't sell data / no ad trackers" statement, since that's true today. Verified it renders correctly in-browser (screenshot-checked) and builds cleanly.
**Honest caveat, not just a disclaimer:** this is a solid-faith draft I wrote from the actual data inventory, not a rubber-stamped template — but I'm not a lawyer, and you should have someone review it before it's your only public policy, especially if you have or expect users outside the US (GDPR/UK-GDPR, CCPA, etc. have specific required disclosures this doesn't attempt to cover). The contact address used throughout (`privacy@beworldly.app`) is a placeholder — it needs to actually exist and be monitored before this ships.
**Size:** S (done; legal review not something I can substitute for).

---

### 5 · ~~Test-mode correct answers can be double-recorded on a fast double-click/double-submit~~ FIXED
**Files:** `apps/web/components/GeographyGame.jsx` (`handleCorrectRound`, `startRound`, and the first-round setup path)
**Issue:** A correct answer triggers `handleCorrectRound(target)` → a `POST /api/country-stats` → then a 750ms `setTimeout` before the round actually advances (`targetCountryRef.current` doesn't change until the timeout fires). Neither `handleCountryClick` nor `handleAnswerSubmit` guarded against being re-entered during that window — a second click on the still-highlighted correct country, or a second Submit/Enter, re-triggered `handleCorrectRound` and posted a duplicate stat. The neighboring reveal path already guarded itself with `revealStatRecordedRef`; the correct-answer path had no equivalent.
**Fixed:** Added a `correctStatRecordedRef` guard, mirroring `revealStatRecordedRef` exactly — reset at both existing reset points (`startRound`, and the first-round setup path), and checked at the very top of `handleCorrectRound` (not just around the stat POST — this also stops the in-session score from double-incrementing via `markRoundCorrect`, and stops `scheduleNextRound`/`finishRound` from being invoked twice, both of which a POST-only guard would have missed). Verified the web build and full `apps/web` test suite still pass after the change.
**Size:** S (done).

---

### 6 · ~~Guest-session sync can replay already-recorded rounds on a partial failure~~ FIXED
**File:** `apps/web/lib/pendingGuestGame.js` (`syncPendingGuestGame`)
**Issue:** Guest (signed-out) Test-mode rounds are buffered in `sessionStorage` and replayed after sign-in via a loop that only cleared the buffer after **all** rounds succeeded. If any round's POST failed partway (a plausible network blip right after sign-in), the exception propagated, storage was never cleared, and the rounds that *did* succeed remained in the buffer — a later retry would replay them again, double-counting `country_attempts` and the EMA update.
**Fixed:** The loop now persists the shrinking remainder back to `sessionStorage` after each individual round's successful POST, so a later failure only leaves the rounds that actually never made it to the server. A retry can no longer replay a round that was already recorded.
**Size:** M (done).

---

### 7 · Mobile Bearer token isn't revoked on password reset; biometric-refresh allows a long replay window
**Files:** `apps/web/lib/auth-db.js` (`updateUserPassword`, ~101-103), `apps/web/app/api/auth/reset-password/route.js:73`, `apps/web/lib/mobile-auth.js`, `apps/web/app/api/mobile/auth/biometric-refresh/route.js:20-22,37-38`
**Issue:** `updateUserPassword` only updates the `password` column — it never clears `users.mobile_token_hash`. Mobile Bearer tokens (SHA-256 hashed, 90-day TTL, DB-backed and trivially revocable) are therefore **not** invalidated when a user resets their password. Separately, `biometric-refresh` accepts a token up to 180 days *past* its own expiry, so a token issued and never actively used stays replayable for up to ~270 days from original issuance. Combined: if a mobile device/token is stolen, "reset your password" — the normal first response to account compromise — does not lock the attacker out of the mobile session.
**Why it matters for launch:** This is a real, if narrow, account-security gap (it requires a token already being compromised) that's specifically relevant right as the mobile app — the surface with the long-lived Bearer token — ships for the first time.
**Fix:** Clear `mobile_token_hash`/`mobile_token_expires_at` inside `updateUserPassword` (or explicitly in the reset-password route before it), and consider shortening the biometric-refresh grace window.
**Risk:** Safe for an autonomous agent for the token-clearing fix. **Size:** S.

---

### 8 · Native features (haptics, push, Face ID) are simulator-only; no physical-device QA has happened yet
**File:** `NATIVE_FEATURES.md`'s own testing checklist (section 5) — self-reported, not something I'm newly asserting
**Issue:** The team's own delivery doc marks nearly every native-feature checkbox as 🟡 ("simulator/code-path ready, needs device or live push") or ❌ ("not working / deferred"), and explicitly states haptics "do not throw" in the simulator but produce no physical feedback, and push notifications have never been tested end-to-end with real Expo tokens between two accounts. This is consistent with what I found: the code paths are real and wired (not stubs), but genuinely untested on hardware.
**Why it's launch-blocking:** Apple review is done on physical/simulated real devices; haptics, push permission flows, and Face ID are exactly the kind of feature a reviewer will exercise, and "never tested on hardware" is a real risk of a first-run crash or dead interaction that unit tests can't catch.
**Fix:** Run the checklist in `NATIVE_FEATURES.md` §5 on a physical iPhone before submission.
**Risk:** This is inherently a human QA pass, not an autonomous-agent task. **Size:** M (a few hours with a device).

---

### 9 · No in-app way to delete an account — App Store Guideline 5.1.1(v) requires one (found while writing #4)
**Files:** `apps/web/lib/db.js` (no `deleteUser`/account-delete function exists), `apps/web/app/api/users/practice/route.js` (the only "delete" endpoint — confirmed it only wipes gameplay stats), `apps/web/components/SettingsPage.jsx:244-260` (the only delete-adjacent UI, correctly labeled "Reset practice" / "Your account stays intact"), `apps/mobile` (no account-deletion screen found either)
**Issue:** While writing the privacy policy in #4, I went looking for how a user actually deletes their account (to describe it honestly) and found there is no such path anywhere — web or mobile. The only "delete" control that exists (`Settings → Reset practice`) is correctly labeled and does exactly what it says: wipes mastery/scores/streaks, explicitly leaves the account intact. There is no `DELETE FROM users` anywhere in `db.js`, no account-deletion API route, and no "Delete account" button in either app.
**Why it's launch-blocking:** Apple App Store Review Guideline 5.1.1(v) explicitly requires that any app supporting account creation must also let users initiate account deletion from within the app (not just via emailing support) — this app supports account creation (credentials + email), so it needs this. It's one of the more mechanically-checked guidelines in recent review cycles.
**Current workaround (already reflected in the privacy policy at #4):** users can request deletion by emailing `privacy@beworldly.app`, which is a legitimate stopgap disclosure but does **not** satisfy 5.1.1(v)'s "within the app" requirement on its own.
**Fix:** Add a real account-deletion path: a confirmation-gated "Delete account" action in Settings (web) and the profile screen (mobile) that calls a new `DELETE /api/users/account`-style route, which deletes the `users` row. The cascade is mostly already there — `country_stats`, `country_attempts`, `practice_sessions`, `facts_seen`, `friend_requests`/`user_friends`, and `push_tokens` all reference `users.id` with `ON DELETE CASCADE` per `scripts/setup-db.js`, so deleting the user row should clean up dependent data automatically; worth double-checking every table that references `users.id` has that cascade before relying on it.
**Risk:** Safe for an autonomous agent to build the route + confirmation UI; worth a product decision on whether it's immediate or soft-deleted with a grace period. **Size:** M. **Not yet fixed** — flagging for you to decide whether to greenlight, since it's a real feature addition rather than a fix to something broken.

---

## 🟢 V2 candidates

### Security / privacy
- **`rate_limit_events` pruning runs a full-table `DELETE` on every single rate-limit check** (`apps/web/lib/rate-limit.js:33-39`) rather than periodically — self-inflicted latency at scale, not a vulnerability. *Size: S.*
- **No rate limiting on write-heavy authenticated endpoints** (`country-stats`, `scores`, `streak`, `learn-facts`, `learn-challenge`, `users/friends`, `users/profile`, `users/username`) — abuse is bounded to a user's own account (self-harm, not cross-user), so not launch-blocking, but a compromised/scripted account could write unbounded rows. *Size: M.*
- **Cron-secret comparison isn't constant-time** (`apps/web/app/api/cron/streak-reminders/route.js:20-24`, plain `!==`) — theoretical timing side-channel; low real-world exploitability given it's an internal Railway-cron-only endpoint with a rotatable secret. *Size: S.*
- **No "unfriend" endpoint** — the original unconsented-surveillance friend bug (BUGS.md #1) is confirmed fixed (a real request/accept flow now exists via `friend_requests`), but once mutually accepted there's still no way for either party to end the relationship. Lower severity now that consent is required. *Size: M.*
- **Push tokens/notification content are sent to Expo's third-party push API** (`apps/web/lib/push-notifications.js`) — needs a line in the App Store privacy label ("data shared with a service provider"), not a code fix.

### Performance
- **`three.js` (for the decorative home-screen `SpinningGlobe`) is eagerly bundled into every visitor's first-load JS**, not code-split via `next/dynamic` (`apps/web/components/StartScreen.jsx:10`) — real bundle-size cost (home route ships 950kB first-load JS, `/mastery` ships 725kB) for a purely decorative element. *Size: S.*
- **No `React.memo` anywhere in `MapboxMap.jsx` or `PacificMap.jsx`**, both re-rendered on every state change in the 5,000+ line `GeographyGame.jsx` parent. Not profiled, so real-world impact unconfirmed. *Size: M.*
- **`PacificMap.jsx:262`** still does `.includes()` array scans (`filledCountryIds`/`wrongCountryIds`/`flashWrongCountryIds`) even though the `Set` version is already a prop and used elsewhere in the same file — a missed spot from the otherwise-fixed AUDIT.md P2 item. *Size: S.*
- **N+1 pattern in the streak-reminder cron** (`apps/web/app/api/cron/streak-reminders/route.js:29-58`) — per-row token lookups/updates instead of batched, and the main SELECT has no LIMIT. Fine at current scale. *Size: S.*
- **`country_attempts` has no retention/pruning policy** (still true, per IMPROVEMENTS.md #23) — the only delete path is full-account wipe. *Size: S (policy decision + cron).*

### Dead / orphaned code
- **`apps/web/app/api/users/username/route.js`** (GET+PATCH) — confirmed zero callers anywhere (web, mobile, `packages/api-client`); username updates actually go through `users/profile` PATCH. Safe to remove. *Size: S.*
- **`FriendAddedToast.jsx`** — still built, still never imported (POLISH.md #2, unchanged). *Size: S.*
- **Nine `apps/mobile` component/store files are literal one-line stubs** (`export {};`) with zero importers: `components/friends/{AddFriends,FriendProfile,FriendRow,HeadToHead,PassportStamps}.tsx`, `components/game/{ClueButton,MapAnswer,ProgressBar,TextAnswer}.tsx`, `store/gameStore.ts`. These are unbuilt features (head-to-head, passport stamps, unfriend UI — already noted as gaps in `MOBILE_BUILD.md`), not broken UI — nothing in the live app tries to render them. *Size: cleanup S, feature-build M-L each.*
- **All of Learn mode's already-documented incomplete pieces** (`LEARN_MODE_CURRENT_STATE.md` §15) remain accurate and unchanged: the clue ladder (`ClueButton`) never renders in production (no clue-text generator exists); `LearnFactModal` is fully built but never imported; `markFactSeen` is never called so `facts_seen` is never populated; the `workingTier`/`learn_challenge` adaptive-difficulty system is fully deprecated in the UI but its table, API route, and DB functions remain live and reachable by direct API call; `pickByPredictedSuccess` is implemented but has no caller; the per-user speed baseline (`speed_baseline_ms`) is computed but never used for Learn's own "fast" calculation (`speedBaselineMs={null}` is hardcoded at the `LearnRoundOverlay` call site). None of these are exploitable or user-visible bugs — they're inert, documented, and safe to defer.
- **Response-time/speed data never surfaced in any UI** (`response_time_ms_sum`, `speed_baseline_ms`, `fast_streak` — IDEAS.md #1, still true) and **milestone detection is one-shot/client-only, never persisted** (IDEAS.md #2, still true) — both are feature ideas, not defects.

### Error handling / resilience
- **Inconsistent silent-failure handling across session-start paths**: `buildWorldTestCountries` surfaces a real user-visible banner on mastery-load failure (`masteryLoadWarning`, `GeographyGame.jsx:1754,1762,4679`), but the equivalent failure in `startGoSession` and `buildLearnEngineData` only `console.error`s and silently degrades. Not broken, just inconsistent UX polish. *Size: S.*
- **`GameCompleteModal`'s score-save failure** shows an error message but no retry button — user has to replay to try again. *Size: S.*
- **`savedLearnSession.js` resume snapshot** may race ahead of the actual server-persisted stat POSTs on an immediate tab-close (opposite risk of 🔴 #6 — silent stat *loss* rather than duplication); traced but not fully confirmed. *Size: M, needs a closer trace first.*

### Accessibility
- **The entire core map-click interaction has no keyboard or screen-reader path anywhere** (`MapboxMap.jsx`, 2,551 lines — zero `role`, `tabIndex`, or `keydown` handling; country hit-testing is a canvas click handler with no per-country DOM element to name or focus). `PacificMap.jsx` at least labels the map as a whole (`role="img"`) and has accessible zoom/reset controls, but individual country targets inside it have the same gap. This is the single largest accessibility gap in the app — for a map-centric game, the primary loop is currently mouse/touch-only. Not a typical hard App Store rejection trigger on its own, but a legitimate, sizeable gap worth a real design conversation rather than a quick patch. *Size: L.*
- **Discover mode's entire revealed-label layer is `aria-hidden="true"`** (`DiscoverMapLabels.jsx:506`, confirmed still present, BUGS.md #6 not yet fixed) — the one mode whose entire premise is "tap a country, hear/see its name" produces nothing for a screen-reader user. *Size: M.*
- **`CountryMasteryModal.jsx:35`** has `role="dialog"` but, unlike the 11 other modals in the app, doesn't use the shared `useFocusTrap` hook — one missed spot from an otherwise-broad fix (AUDIT.md A3). *Size: S.*
- **`CelebrationOverlay`** still isn't keyboard-dismissible (only `onClick`, no `onKeyDown`; auto-dismisses after ~3.5s so not a hard trap) — IMPROVEMENTS.md #16, unchanged. *Size: S.*
- **Pronunciation audio still fails silently** (`apps/web/lib/pronunciation.js:34`, `.catch(() => {})`, no error state in `PronunciationButton`) — IMPROVEMENTS.md #17, unchanged. *Size: S.*
- **Tap targets still under the ~44px mobile norm** in multiple places beyond the already-known `sbResultAddBtn` (POLISH.md #5, still ~28px): `gameControlBtn` (`ui.js:745-750`, 28×28px, used by sound/pronunciation/pause controls — higher traffic than the friend button), the small-island map click radius (`geometry.js:10`, `CIRCLE_CLICK_RADIUS_PX = 8` → ~16px hit target for micro-states), and the mastery-tooltip info icon (16×16px). *Size: S each.*
- **Light-theme muted text may fail WCAG AA contrast** — `--color-text-muted` on the general page background computes to ≈4.2:1 (below the 4.5:1 AA threshold for normal text) by manual sRGB math; not rendered/measured, low-medium confidence, cheap to fix if real. *Size: S.*

### UX / first impressions
- Two BUGS.md items previously marked "not done" are now **confirmed fixed** and should be corrected in that doc: **mobile tutorial copy** (`titleMobile`/`bodyMobile` in `gameTutorialSteps.js`) is now correctly resolved via `mapStep()`. The Learn-mode dead-end from IMPROVEMENTS.md #7 ("Play Test mode first") also appears fixed — no such gate or message exists in current code; Learn session-building samples the full region pool regardless of prior struggle.
- **Home screen offers no proactive sign-up prompt** — a brand-new visitor can play Explore/Go/Test/Discover fully signed out with zero visible "create an account" surface until they hit a gated feature (Learn mode, or the profile pages). Likely intentional (frictionless trial) but worth a deliberate product decision, not silent-by-omission. *Size: S if a decision is made.*
- **Brief window where "Go!"/"Explore" buttons are disabled with no loading indicator** while GeoJSON/auth state loads on first paint (`GeographyGame.jsx:4406`, `StartScreen.jsx:503-527`) — could read as a dead button on a slow connection. *Size: S.*
- `CLAUDE.md` states "There is no test suite" — **this is stale**; `npm test` runs 9 real `node --test` suites covering pure logic in `packages/core` (Learn tiering, recency decay, Worldly-score curve, level-collapse migration, saved-session round-trips, Discover label layout/visibility, territory clicks, Pacific-island rendering). Worth fixing the doc, and worth noting what's still genuinely untested: every API route, every DB write path (including the exact code this audit flags in 🔴 #5/#6), all of `apps/mobile`, and there is no UI/component/E2E test framework anywhere in the repo.

---

## If you only fix five things

All five of the original list are now done except the one that was never fixable by an agent. Status as of this pass:

1. ~~Fix the mobile Metro bundling failure~~ **DONE** (🔴 #1) — verified with an actual successful `expo export`, plus a second blocker (missing `expo-application` dependency) that only became visible once this one was cleared, also fixed and verified.
2. ~~Replace the iOS app icon~~ **DONE** (🔴 #2) — composited a clean icon from the already-correct Android foreground asset; no more guide artifacts, no alpha channel.
3. ~~Stand up the build pipeline and a real privacy policy page~~ **MOSTLY DONE** (🔴 #3 + #4) — `eas.json`, build numbers, the encryption flag, and a real `/privacy` page are all in place and verified (built, rendered, screenshot-checked). The one piece that's genuinely human-only: binding `eas.json` to your actual Apple Developer account via `eas init`/`eas credentials`.
4. ~~Guard the correct-answer double-record path and the guest-sync partial-replay path~~ **DONE** (🔴 #5 + #6) — both fixed, and the web build + full test suite still pass.
5. **Still open, and inherently can't be done by me:** a physical-device QA pass (🔴 #8) on haptics, push notifications, and Face ID.

**New, most important item now on the list:** 🔴 #9, no in-app account deletion — found while writing the privacy policy, this is a real Apple Guideline 5.1.1(v) requirement (not a nice-to-have) and there's currently no path to it at all, web or mobile. Worth greenlighting before submission.
