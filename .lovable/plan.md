# Tablet / iPad Landscape UX (Dashboard + Tagging Workspace)

## Goal
Make the app comfortable on iPads, tablets and touch screens, with a real landscape mode where the workspace expands to fill the width. Priority: the Tagging Workspace.

## Current state (verified)
- `src/components/matches/tagging/tagging-workspace.tsx` uses a fixed 3-column desktop layout: left palette `w-64`, center pitch, right panel `w-96`, inside `h-[calc(100vh-4rem)]`. On a tablet (≈1024–1180px wide) the two fixed side columns eat ~640px, so the pitch is squeezed; in portrait it overflows.
- `src/components/layout/app-shell.tsx` wraps content in `max-w-7xl p-4 md:p-6 lg:p-8` — good for dashboards, but it caps and pads the tagging surface unnecessarily.
- Height uses `100vh`, not `100dvh`, so iOS Safari browser chrome clips the bottom row.

## What changes

### 1. Orientation-aware layout primitive
Add a small hook (`src/hooks/use-orientation.ts`) exposing `isLandscape`, `isTablet`, `isTouch` from `matchMedia` (`(orientation: landscape)`, width ranges, `(pointer: coarse)`), hydration-safe (read in `useEffect`).

### 2. Tagging workspace: three responsive modes
- **Tablet/desktop landscape (≥900px wide, landscape):** full-bleed 3-column layout using `grid grid-cols-[minmax(200px,15rem)_minmax(0,1fr)_minmax(280px,22rem)]` with fluid side columns instead of fixed `w-64`/`w-96`, so the pitch always gets the remaining space. Side panels become collapsible (chevron buttons) so the pitch can go near-fullwidth for tagging.
- **Portrait tablet / small screens:** single column — pitch first, palette as a bottom sheet/drawer trigger, right panel as a drawer. No horizontal overflow.
- Height switches to `h-[100dvh]` minus the header, with `min-h-0` on scroll regions so inner lists scroll with one finger (consistent with the pull-to-refresh fix already in place).
- Full-bleed: the tagging route opts out of the shell's `max-w-7xl` padding via a shell prop (`fullBleed`), keeping other pages unchanged.

### 3. Touch ergonomics in the workspace
- Larger hit targets on the event palette, player selector and clock controls at coarse pointers (min 44px).
- Pitch canvas keeps its aspect ratio and scales to available width/height (no stretching), tap-to-place unchanged.
- Suppress hover-only affordances on touch (hover cards become tap-to-open).

### 4. Landscape hint (optional, portrait only)
On phones/small portrait tablets opening the tagging workspace, show a dismissible one-line hint: "Rotate to landscape for the full tagging layout."

### 5. Dashboard and analysis pages
- Widen the shell cap on large landscape tablets/desktop (`max-w-7xl` → `xl:max-w-[110rem]`) so dashboards expand instead of leaving big side gutters.
- Audit dashboard/analysis grids to add a `lg:`/`xl:` column step where they currently stop at 2 columns, plus `min-w-0` on text containers per the responsive rules.

## Technical notes
- No database, permission or business-logic changes; presentation only.
- Files touched: new `src/hooks/use-orientation.ts`; `src/components/matches/tagging/tagging-workspace.tsx` (layout shell only, tagging logic untouched); `src/components/layout/app-shell.tsx` (fullBleed + wider cap); `src/routes/_authenticated/matches.$id.tag.tsx` (pass fullBleed); minor class tweaks in palette/selection/timeline panels and dashboard grids.
- Verification: Playwright screenshots at iPad landscape (1180×820), iPad portrait (820×1180) and desktop (1280) for the tagging workspace and dashboard.
