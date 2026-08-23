# Phase 1 — Tagging Workspace Layout Customization

Make the Tagging Workspace fully arrangeable by the analyst: drag, resize, reorder, hide/show every widget, with the arrangement saved per match and per analyst. No tagging, event, analytics, statistics, or visualization logic changes.

## What the analyst gets

- A **Layout** button in the workspace top bar that turns on Layout mode.
- In Layout mode every widget grows a header strip with a drag handle, a resize corner, and a hide button. Outside Layout mode the workspace looks and behaves exactly as it does today.
- A Layout panel listing all widgets with show/hide switches, plus **Reset to default layout**.
- Free 12-column grid: widgets can be dragged anywhere, resized in width and height, and other widgets reflow around them. So an analyst can build e.g. a full-width pitch with the event palette as a full-width strip underneath and the timeline beside it.
- Arrangement is remembered per match: reload, leave and come back, or reopen the workspace and it is still there. It also follows the analyst to another laptop.

## Widgets in Phase 1

The current workspace regions become registered widgets, unchanged internally:

1. Event palette (tagging buttons)
2. Pitch (canvas + event overlay + its clutter controls)
3. Event details / player + possession panel (the right column, keeping its current pending-event switching)
4. Event timeline
5. Focus mode bar
6. Match info + clock strip

Default layout reproduces today's arrangement pixel-for-pixel: palette left (2 cols), pitch center, right panel (3 cols), timeline full width at the bottom.

## Persistence

Saved in two places, as requested:

- **Locally** first, so dragging feels instant and works offline.
- **In the database**, per analyst per match, synced in the background (debounced). On open, the newer of the two wins.

New table `match_workspace_layouts` (one row per user per match) holding the layout JSON, with row-level security so an analyst can only read and write their own rows. Server functions: load layout, save layout, reset layout — all requiring an authenticated session and the existing match-analysis tagging permission.

## Out of Phase 1

Video sources (local file object URLs, external URLs, per-half independent sources, stable video-source IDs and timestamps on events) are Phase 2. Phase 1 only reserves a slot in the widget registry so a video widget can be added later without touching the layout engine.

## Technical notes

- New folder `src/components/matches/tagging/layout/`:
  - `widget-registry.ts` — widget id, title, default grid box, min width/height, whether it can be hidden. Registry-based so future widgets register themselves.
  - `layout-types.ts` — `WidgetBox { id, x, y, w, h, hidden }`, `WorkspaceLayout { version, columns, widgets }`, plus validation and a migration path when the registry gains widgets.
  - `use-layout-store.ts` — layout state, local persistence (same `SHABANA_FC_` localStorage convention as `workspace-store.ts`), debounced server sync, reset, hide/show, move, resize.
  - `grid-canvas.tsx` — the free grid: CSS-grid based, pointer-event drag and resize written against the existing design tokens (no new dependency), collision push-down, snap to column/row units.
  - `widget-frame.tsx` — Card wrapper with the Layout-mode header, drag handle, resize handle, hide button.
  - `layout-toolbar.tsx` — Layout mode toggle, hidden-widget restore list, reset.
- `tagging-workspace.tsx` is refactored **structurally only**: its existing JSX regions are moved verbatim into widget render functions and the flex shell is replaced by `GridCanvas`. All hooks, queries, mutations, stores, keyboard shortcuts, and handlers stay exactly where they are.
- `src/lib/match-workspace-layout.functions.ts` — `getWorkspaceLayout`, `saveWorkspaceLayout`, `resetWorkspaceLayout` via `createServerFn` with `requireSupabaseAuth` and Zod validation of the layout shape (unknown widget ids and out-of-range boxes rejected).
- Responsive: the grid is column-fraction based, not pixel based. Below the `xl` breakpoint it falls back to a single stacked column in registry order so the workspace stays usable on smaller laptops.
- Read-only matches keep Layout mode available (it is a view preference, not match data).
- Tests: unit tests for layout validation, collision/reflow, hide/show and reset; existing tagging tests must stay green.

## Migration

```sql
CREATE TABLE public.match_workspace_layouts (...);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_workspace_layouts TO authenticated;
GRANT ALL ON public.match_workspace_layouts TO service_role;
ALTER TABLE ... ENABLE ROW LEVEL SECURITY;
-- policies: user_id = auth.uid() for select/insert/update/delete
-- unique (match_id, user_id); updated_at trigger
```
