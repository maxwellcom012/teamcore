# Plan — 4 improvements

## 1) Replace default favicon (TC → SHABANA FC)

- Generate SHABANA FC favicon PNG from the club mark:
  - `public/favicon.png` (32×32)
  - Overwrite `public/icons/apple-touch-icon-180.png` with the SHABANA FC mark
- Delete stale `public/favicon.ico` (the TC file).
- In `src/routes/__root.tsx` `head().links`, replace the `/favicon.ico` entry with `{ rel: "icon", type: "image/png", href: "/favicon.png" }`.
- `DynamicManifest` keeps swapping to the uploaded club logo at runtime — this only fixes the pre-load fallback.

## 2) Consistent, fast player photos & club logo

**Problems:** avatars render at inconsistent aspect ratios; club logo and player photos load slowly (originals up to 2 MB served as-is).

**Changes:**
- **Uniform display** — force `aspect-square`, `object-cover`, fixed sizes on:
  - `src/components/common/avatar-uploader.tsx`
  - `src/components/players/player-photo.tsx`
  - Sidebar/header avatar (`app-shell` / `app-sidebar`)
  - Club logo renderer (fixed square, `object-contain`)
- **Client-side compression before upload** (new `src/lib/image-compress.ts`, canvas-based, no deps):
  - Avatars → max 512×512, WebP q=0.82 (JPEG q=0.85 fallback)
  - Club logo → max 1024×1024, same encoder
  - Target ~80–150 KB instead of 1–2 MB
  - Wired into `avatar-uploader.tsx` and the club-logo uploader in site-settings.
- **Signed URL caching** — bump `getAvatarSignedUrl` `staleTime` to 55 min (URL TTL is 1 h); add `loading="lazy"` and `decoding="async"` to `<img>`s.
- **Preload the logo** in `__root.tsx` via `<link rel="preload" as="image">` once branding query resolves.

No backend/schema changes.

## 3) Player dashboard — highlight pending daily actions

Frontend-only, in `src/routes/_authenticated/dashboard.tsx` and its card subcomponents.

Add per-card status queries (reuse existing fns):
- **Wellness today** — has today's survey been submitted?
- **Training load (sRPE)** — is there an attended session today with no sRPE yet?
- **My correctives** — any active assignment not yet `completed`?

Two visual states per card:

**Pending:**
- `ring-2 ring-primary/60 shadow-[0_0_0_4px_hsl(var(--primary)/0.12)]`
- Subtle `animate-pulse` on the icon badge; small red dot on the icon.
- Arabic copy examples (mirror existing i18n):
  - Wellness: "لم تُجب على استبيان اليوم — اضغط للإجابة الآن"
  - sRPE: "لم تُقيّم تمرين اليوم — أضف تقييم الجهد"
  - Correctives: "لديك برنامج علاجي لم يكتمل — تابع التمارين"
- CTA: "أجب الآن" / "قيّم الآن" / "تابع الآن".

**Done (neutral):**
- No ring/pulse/dot, standard card.
- Copy:
  - Wellness: "تم إرسال إجابات اليوم ✓ — عرض النتائج" → `/wellness/history`
  - sRPE: "تم تسجيل تقييم اليوم ✓ — عرض حِمل التدريب" → `/training-load`
  - Correctives: "أكملت تمارينك ✓ — عرض السجل" → `/my-correctives/history`

Statuses fetched via `ensureQueryData` in the dashboard loader so first paint already shows the correct state (no flash).

Uses semantic tokens only (`--primary`, `--ring`). No DB / notifications / business-logic changes.

## 4) Fix mobile top nav overlapping the status bar (regression from PWA work)

**Problem:** After the recent PWA changes (status-bar style `black-translucent`, `viewport-fit=cover`), the header in `src/components/layout/app-shell.tsx` sits flush against the top of the phone — the sidebar toggle and notifications/avatar icons are unreachable under the notch / status bar.

**Root cause:** `apple-mobile-web-app-status-bar-style: "black-translucent"` makes iOS draw the app under the status bar. Without safe-area padding, the header renders behind it.

**Changes:**
- In `src/routes/__root.tsx`, ensure the viewport meta includes `viewport-fit=cover` (already needed by `black-translucent`) and add global safe-area CSS in `src/styles.css`:
  ```css
  @supports (padding: env(safe-area-inset-top)) {
    .safe-top    { padding-top:    env(safe-area-inset-top); }
    .safe-bottom { padding-bottom: env(safe-area-inset-bottom); }
  }
  ```
- In `src/components/layout/app-shell.tsx` header wrapper: add `pt-[env(safe-area-inset-top)]` (or the `safe-top` utility) and `sticky top-0 z-40 bg-background/95 backdrop-blur` so it stays tappable and no longer clips under the iOS status bar.
- Any bottom-fixed elements (install prompt, mobile nav if present) get `pb-[env(safe-area-inset-bottom)]` for symmetry.
- Verify on the mobile preview after change (viewport switch to mobile) that the sidebar trigger, bell, and avatar are fully tappable.

No changes to routing, auth, or business logic.

---

## Technical notes

- Canvas compression helper: `src/lib/image-compress.ts` (~40 lines, no deps).
- Dashboard uses existing QueryClient; loader `ensureQueryData` for the three status queries.
- Safe-area fix uses standard `env(safe-area-inset-*)` — works on iOS PWA, Android with display cutouts, and is a no-op on desktop.

## Out of scope

- Notification crons / push logic / announcements — untouched.
- Server functions, schema, RLS — untouched (only reuse existing read fns).
- Splash screen / install prompt behavior — untouched (only bottom-inset padding on the prompt).
