# Persistent Login + Sign-Out Re-Login Notifications

Goal: keep every account (admins, coaches, players) signed in indefinitely, and when a user signs out or their session finally expires, send a push notification to their installed PWA prompting them to sign back in.

## Part 1 — Never-expiring sessions

Supabase already refreshes access tokens automatically as long as the refresh token is valid and the app opens periodically. Today the client is fine, but a session can still be lost if the refresh token expires while the user is away for a long time.

Changes:

1. Raise refresh-token lifetime and enable rotation with a long reuse window in Supabase Auth config (JWT expiry stays short; refresh token becomes effectively long-lived, e.g. 1 year).
2. Confirm `src/integrations/supabase/client.ts` options (auto-generated) use `persistSession: true`, `autoRefreshToken: true`, `storage: localStorage` — already the default; no code edit needed.
3. Add a lightweight "session keeper" on app start: on every app open and on `visibilitychange`, call `supabase.auth.getSession()` so the client refreshes the token before it expires. This prevents silent expiry for users who open the PWA rarely.
4. Never call `signOut()` automatically on transient errors (audit current 401 handlers so a bad request doesn't kick the user out).

Result: as long as the user opens the app at least once inside the refresh-token window (1 year), they stay signed in forever. Sign-out only happens if they tap Sign Out or the refresh token is revoked.

## Part 2 — Web Push notifications to re-login

Web Push works in installed PWAs on Android/desktop, and on iOS 16.4+ **only when the app is installed to the Home Screen**. This is the platform limit — we cannot bypass it.

Setup:

1. Generate VAPID keys, store `VAPID_PUBLIC_KEY` (public) and `VAPID_PRIVATE_KEY` (secret) in Cloud secrets.
2. Add a push service worker registration in the existing `public/sw.js` (handle `push` and `notificationclick` events; clicking opens `/auth`).
3. On successful login, ask notification permission and subscribe the browser to push; POST the subscription to a server function that stores it in a new `push_subscriptions` table (`user_id`, `endpoint`, `p256dh`, `auth`, `user_agent`, `created_at`).
4. On explicit sign-out, keep the subscription (that's how we reach the user to bring them back). On subscription errors (410/404 from push service) delete the row.

Trigger points that fire the "please sign back in" push:

- User taps Sign Out in the app → server function sends push immediately (or after a configurable delay, e.g. 24h) to that user's subscriptions.
- Scheduled pg_cron job (daily) finds users whose refresh token is close to expiry or who haven't opened the app in N days and sends a reminder push.

Server:

- New TanStack server function `sendReloginPush({ userId })` using the `web-push` library with the VAPID keys, iterating that user's stored subscriptions.
- New cron endpoint `/api/public/hooks/relogin-reminders` scheduled via pg_cron.

## Technical notes

- Files to add: `public/push-sw.js` logic merged into `public/sw.js`; `src/lib/push.ts` (subscribe/unsubscribe helpers); `src/lib/push.functions.ts` (save subscription, send push); `src/routes/api/public/hooks/relogin-reminders.ts`.
- Migration: `push_subscriptions` table + RLS (users manage own rows; service role sends).
- Dependency: `web-push` (Node-compatible on Workers via nodejs_compat — will verify; if incompatible, fall back to raw `fetch` + JWT VAPID signing).
- iOS caveat: push only works after "Add to Home Screen" and after the user grants permission from inside the installed PWA. We surface a one-time prompt after first login.
- Permission UX: ask for notification permission right after successful login, not on page load.

## Open questions

1. How long after sign-out should the reminder push fire — immediately, after 1 day, or both (immediate + weekly reminder)?  
فورا بعد خروجه من التطبيق
2. Should the daily cron also nudge users who are technically still signed in but haven't opened the app in X days? If yes, what X?  
لا اريد هذه الخاصية لان هناك بالفعل تنبيهات خاصة مثل wellness يوميا