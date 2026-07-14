# Plan: Fix iOS PWA Background Push Notifications

## Problem

On iPhone (iOS 18), push notifications only appear while the installed PWA is open in the foreground. When the app is closed or backgrounded, no notification is delivered — even though the server reports a successful send (201 from Apple's push service).

## Root Cause Analysis

iOS is uniquely strict about Web Push. The most common causes of "works in foreground only" behaviour are:

1. **Silent push rejection by iOS** — every push payload must produce a user-visible notification. If the `push` handler in `sw.js` fails to call `showNotification` synchronously inside `event.waitUntil`, iOS silently drops the notification when the app is closed (foreground shows nothing needed, so it "works"). Our current handler wraps `showNotification` in a `.catch()` that returns another `showNotification`, which can race the `waitUntil` promise on iOS.
2. **VAPID `TTL` / `Urgency` headers** — iOS requires a non-zero TTL and rejects `urgency: very-low`. If TTL is 0 while the phone is asleep, Apple drops the message.
3. **Service worker not actually installed for the standalone app** — iOS installs a *separate* SW instance for the Home Screen app vs. Safari. If the user enabled notifications from Safari (not the installed PWA), the subscription endpoint belongs to Safari and never fires when the installed app is closed.
4. **Subscription endpoint reused across contexts** — if we re-use an existing `PushSubscription` from Safari inside the standalone PWA, background delivery breaks on iOS.
5. **`payload.aps` shape** — Apple's web push bridge expects a standards-compliant encrypted payload; missing `title` at top level or oversized body can cause silent drops.

## Investigation Steps (before coding)

1. Read `src/lib/push.functions.ts` and `src/lib/webpush.ts` end-to-end to confirm TTL, urgency, and payload shape sent to Apple.
2. Read the push subscription flow in `src/components/mobile-app/enable-push-card.tsx` to check whether we detect standalone vs. Safari and re-subscribe when the context changes.
3. Read current `public/sw.js` `push` handler and confirm `event.waitUntil` wraps the entire promise chain, and that a notification is *always* shown (even on malformed payload) synchronously.
4. Query `push_subscriptions` for user `xml_55@hotmail.com` to inspect endpoint host (`web.push.apple.com` vs other) and `user_agent` — verify subscription was created from the installed PWA, not Safari.
5. Check server logs of the last test send to confirm 201 response and TTL/urgency headers actually sent.

## Fix (planned changes)

### 1. Service worker `push` handler (`public/sw.js`)
- Guarantee `event.waitUntil(showNotification(...))` is the single top-level promise; move the fallback into the same chain via `.catch` returning another `showNotification` (already partially done — verify no early return path).
- Always show a notification even when `event.data` is empty (iOS sends "wake" pushes).
- Bump `CACHE_VERSION` to `v5` so iOS reinstalls the worker.

### 2. Server-side send (`src/lib/webpush.ts`)
- Force `TTL >= 60` and `urgency: "high"` for iOS endpoints (`web.push.apple.com`).
- Ensure payload includes both `title` and `body` as top-level strings and stays under 3KB.
- Log Apple's response headers (`apns-id`, `apns-unique-id`) into server logs so we can trace delivery.

### 3. Subscription lifecycle (`src/components/mobile-app/enable-push-card.tsx` + `src/lib/push.functions.ts`)
- Detect `display-mode: standalone` when subscribing; refuse to save an iOS subscription created outside the installed PWA and prompt the user to open the Home Screen app first.
- On enable, always call `pushManager.getSubscription()` → `unsubscribe()` → `subscribe()` to guarantee a fresh endpoint bound to the installed SW.
- Store `is_standalone` + `platform` (`ios` / `android` / `desktop`) columns on `push_subscriptions` for future debugging (migration adds nullable columns; no data loss).

### 4. User-facing guidance (`src/components/mobile-app/enable-push-card.tsx`)
- On iOS, show a short checklist before the Enable button: (1) install to Home Screen, (2) open from Home Screen icon, (3) allow notifications, (4) keep Focus Mode off.

### 5. Verification
- After deploy, from the user's iPhone: uninstall the PWA, reinstall, enable notifications, close the app fully, send a test from another device — expect banner within a few seconds.
- Confirm server logs show `apns-id` header and 201 status.

## Out of Scope
- No changes to unrelated notification schedules, templates, or admin UI.
- No changes to Android / desktop push flow beyond the shared TTL/urgency fix (which is safe for both).

## Technical Notes
- iOS 16.4+ requires: installed PWA, user gesture to request permission, `showNotification` called on every push, non-zero TTL, valid VAPID subject (already fine).
- Endpoint host for Apple is `https://web.push.apple.com/...`; use this to key the iOS-specific TTL/urgency policy server-side.
