# RPE Scale Guide + Mobile UI Fixes

## 1. RPE 0–10 meaning shown to players

Today the player sees eleven bare number buttons on **Submit RPE**; the meaning of each number only appears as small text after they tap.

Changes on the Submit RPE page:
- Add a visual intensity indicator under the number row: a 0→10 gradient bar (green → amber → red) with anchor labels at 0 / 5 / 10 ("Rest", "Hard", "Maximal").
- Each number button gets a subtle intensity tint so higher numbers read as harder at a glance.
- Show a permanent short caption under every group of numbers (0–2 easy, 3–5 moderate, 6–8 hard, 9–10 maximal) so the meaning is visible before choosing.
- When a number is selected, show a clear description line: number, label, and a plain-language example ("could talk easily", "could barely speak"), plus the resulting session load.
- Same labels reused on the dashboard task card so a player knows what to expect.
- Full-width, tap-friendly buttons on mobile (grid wraps to two rows instead of 11 tiny columns).

## 2. Mobile UI/UX fixes

- **Close (X) button hidden under the phone browser bar**: dialogs and sheets pin the X at a fixed top offset that sits under the mobile browser chrome / notch. Fix by offsetting the close button and dialog/sheet content with the device safe-area inset, and enlarging its hit area to a comfortable tap target. Applies globally to `Dialog` and `Sheet`, so every screen using them is fixed at once.
- **Side menu stays open after choosing an item**: the mobile sidebar is a sheet that is never closed on navigation. Fix by closing the mobile sidebar when a nav link is tapped (and on route change), so it dismisses automatically.
- Also verify long sheets/dialogs remain scrollable with the new insets and that the sidebar still behaves normally on desktop (no auto-collapse there).

## 3. Answer to your question: where to see players' raw RPE answers

The Training Load dashboard intentionally shows derived numbers (AU = arbitrary units of session load = RPE × real session minutes), not the raw answers.

The individual answers already exist in the app:
- **Attendance → open the session → session report**: lists every player with the RPE they submitted, their notes, and the computed load for that session.
- **Players → a player → their load/analytics view**: session-by-session history of that player's RPE values.

No code change is needed for this; if you'd like the Training Load page to also link directly to "see raw answers per session", say so and I'll add that link as part of this work.

## Technical notes

- Presentation-only changes to `src/routes/_authenticated/training-load.submit.tsx` plus a small shared RPE-scale component (labels/descriptors/colors) reused by the dashboard task card.
- `src/components/ui/dialog.tsx` and `src/components/ui/sheet.tsx`: safe-area-aware close button placement and larger tap target.
- `src/components/layout/app-sidebar.tsx`: close mobile sidebar via `useSidebar().setOpenMobile(false)` on link tap.
- No database, permission, or business-logic changes; RPE values, load formula, and windows stay exactly as they are.
