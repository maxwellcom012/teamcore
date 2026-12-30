# Phase 4 — UI/UX audit (before any redesign)

Scope: `desktop/src/ui`, `desktop/src/editor/editor-panels.tsx`, `desktop/src/styles.css`. Evidence: Chromium screenshots at 1440×900 and 1280×720 of the revision before this phase (`before-*.png`).

## Findings

| # | Area | Finding | Evidence |
|---|------|---------|----------|
| 1 | Screen use | At 1280×720 the video monitor was about 642×143 px (≈10% of the window). Chrome above and below it: 60 px top bar, 44 px "Preview monitor" heading, 56 px tool dock, 275 px timeline, a two-row transport, 10 px card gutters. | `before-1280-open.png` (size read from the picture) |
| 2 | Tagging board | First-open position placed the floating board over the centre of the picture. | same |
| 3 | Transport | Wrapped onto two rows below ~1500 px; the speed buttons were hidden below 1700 px with no replacement; no total duration; the playback source lived in the top bar, away from playback. | `styles.css` media rules, screenshot |
| 4 | Duplication | Import in three places; "On this computer" stated three times; workspace arrangements in three places (top bar, right-click, Settings); panel tabs duplicated by rail buttons. | `studio.tsx` |
| 5 | Naming | The Pitch tab was labelled "Settings", next to a rail button also called "Settings" that opens the Settings Center. | `studio.tsx` |
| 6 | Design system | `styles.css` holds four stacked redesigns: `.shell`, `.topbar`, `.transport` and the colour tokens are each defined 3–4 times. The last layer used gradients (buttons, play, avatar, tabs, body), glass blur, 12–16 px radii and drop shadows. | `styles.css` |
| 7 | Shortcuts | Four independent key handlers with three different "is the user typing" tests (one ignored `<select>`, one ignored dialogs). The Settings list was a hand-written partial list: none of the 25 tool keys appeared. No conflict detection with user-assigned event-button keys, which run first. | `player.tsx`, `editor-panels.tsx`, `studio.tsx` |
| 8 | Media library | Proxy management was a long text list inside the library using the browser's own confirm box; a video's proxy state was not visible on its card; no search or filter for videos; no media information. | `proxy-controls.tsx` |
| 9 | Performance | Hidden side panels stayed mounted (`display:none`) with their subscriptions; `PitchChip` re-rendered on every frame; the status-bar monitor was one dense text line. | `studio.tsx` |
| 10 | Bug | A loading thumbnail (`.clip-thumb.empty`) inherited `position:absolute; inset:0` from the monitor's `.empty` rule and jumped to the window's top-left corner. | DOM probe |
| 11 | Workspaces | Four arrangements existed but shared one saved layout: switching overwrote the previous arrangement, and none covered performance monitoring. | `workspace.tsx` |

## How the parts connect (kept as is)

`Studio` owns session state and passes stores down; the video engine store, editor store, proxy manager and performance manager live outside React. Layout is one persisted document read through `useWorkspace`. None of these boundaries changed in Phase 4.

## Decisions

- No docking library: resizable, hideable panels plus four separately remembered workspaces deliver the requirement reliably in the current architecture.
- No rewrite of `styles.css`: one final token-and-chrome layer becomes the source of truth; removing the three superseded layers is separate clean-up.
- No shortcut remapping: a central catalogue with conflict detection first; remapping needs a dispatcher and is not claimed.
