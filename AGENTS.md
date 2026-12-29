<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Team defending decision analysis must consume the canonical sequence and action-taxonomy outputs; never redefine possession losses, recoveries, or orientation in presentation code.
- Shot maps reuse the presentation-only ShotGlyph and semantic shot-result tokens; callers retain canonical outcome, position and xG logic so styling cannot alter analytics.

- Usage analytics go through the single tracker in src/lib/activity (global route tracking + explicit trackActivity calls); never add per-page logging — keeps events consistent and deduplicated.

- Live Analysis offline sessions live in src/lib/live-analysis/local-sessions.ts (localStorage, `local-` ids) and upload step-by-step, idempotently, via src/components/live-analysis/local-sync.ts — keeps a full match taggable with no internet.
- Live Coach Report (time windows, map + numbers) is computed only in src/lib/live-analysis/window-report.ts from tagged live rows — one source for the report.
- Device-local Live Analysis queries and mutations use networkMode always while cloud operations retain online mode, so network status cannot pause local reads or saves.
- Player dashboard statistics use the self-scoped analysis payload and canonical player engine for the latest played match, so they cannot expose teammate statistics or drift from My Stats.
- Video library settings and video source mutations require explicit server permission gates matching database policies, so denied writes cannot silently report success.
- User directory filtering/counting/pagination uses the permission-gated users_directory RPC; lifecycle protections run in database triggers to protect the last active administrator under concurrent writes. Linked accounts use archive or auth soft deletion, never player deletion.
- Communications use recipient-scoped notification rows, a payload-bound atomic dispatch RPC and the existing Web Push sender; acknowledgment is separate from opening and push acceptance, so receipts cannot imply delivery or reading.
- Only the app shell owns the notification realtime subscription; inbox and urgent-popup observers share its query cache to avoid duplicate channels.
- Player comparison PDF legends consume the captured radar palette; deduplicate series IDs before colour collision resolution so capture cannot change a player's colour.
- Multi-match event reads use fetchRowsByMatch (keyset per match on the (match_id,id) index, never OFFSET) so request cost stays constant as match_events grows to millions.
- Whole-match event reads in analysis server functions go through src/lib/match-event-snapshots.server.ts (one trigger-invalidated row per match, read after the permission check) so concurrent page loads cost one row per match, not thousands.
- Team Profile analytical views request permission-gated, section-only canonical server results; Team Statistics merges durable per-match sufficient-statistic rollups, while non-additive map/sequence analyses retain exact server recomputation and revision-checked cached results. Keep raw inputs only in the snapshot store, include authorized roster scope in shared result keys, and bump the cache version on contract/engine changes; never average match percentages or rounded xG totals.
- AI Analyst lost-possession counts come only from src/lib/ai-analyst/possession-loss.ts, which reuses the Defending path (sequence engine → transitions → defensive possession-loss); parity and baselines are locked in ai-analyst-parity.test.ts against a frozen snapshot fixture, so the two pages cannot drift.
- Event-ordering experiments stay under src/tests/validation with test-process-only mocks; never import them into application code, so sensitivity measurements cannot change production chronology or baselines.
- Visual Football Intelligence workspaces derive every chart from one record array built from canonical engine output (loss: src/lib/visual-intelligence/loss-records.ts) and share one cross-filter (src/components/visual-intelligence/cross-filter.tsx), so linked views cannot disagree or recalculate.
- Loss-window metrics fail closed without event-bound canonical window certification; event clips require explicit persistent source identity and valid offsets, so legacy ordering and period fallback cannot imply evidence.
- Strict loss clip validation is reused by the drawer and playback provider, and asynchronous clip requests are cancelled by selection/close tokens so stale source reads cannot open another event.
- Player match/video authorization uses player_match_access (active profile, non-deleted match/player, participation or squad membership); library permissions qualify as staff only with an existing staff role, so player video grants cannot bypass membership.
- Raw event self-read is replaced by a sanitized own-actor RPC; collective outputs are calculated server-side and projected without teammate identities, while full registered team media remains playable independently of statistics.
- Query persistence excludes authenticated result payloads and identity transitions clear memory/persisted caches, preventing shared-device analytics leakage without deleting local offline sessions.

## Architecture rules
- Set-piece penalty families and Team Statistics restart totals include own-team award tags and collapse award/kick rows only through explicit canonical parent identity per match; summaries, maps and PDFs consume the canonical families while taken-shot metrics remain separate, so awards cannot disappear or be merged by guessed timing.
- Clip overlays use ClipPlaybackBoundary for transient replay/selection stops; manual seeking releases that boundary without changing canonical event times or saved playlist trims.
- Player match ratings (1.0–10.0) come only from `src/lib/player-ratings` (position-weighted, per-90 normalized, versioned `player-rating-v1`); UI badges and PDF reports consume `matchRating()`, never recompute — keeps every shown rating identical.
- Match-level goal-face summaries come only from `src/lib/matches/goal-face-summary.ts` (exact `metadata.goal_placement` reads, canonical `calculateShotXG`); never infer placement or re-derive xG in presentation code.
- Tactics Board boards are stored as a versioned JSON document (`tcboard:v1:` prefix) in `tactical_decks.description`, parsed only via src/lib/tactics-board/model.ts; animation maths lives there too, so the board UI never redefines interpolation or storage format.
- Tactics Board tool menus share the existing tool registry and portal into the fullscreen board when active, so editor tools stay accessible without duplicating tool definitions.
- Tactics Board playback cameras are computed only in src/lib/tactics-board/camera.ts as bounded world windows framed whole (vertical boards keep both touchlines; orbit refits the rotated window), so zoom or orbit can never cut pitch boundaries.
- Tactical Reports (defensive breakdown) compute every number in src/lib/defensive-review/engine.ts from tagged chains (25s window, penalty goals anchored on the award) and take defensive-third losses from the canonical Defending path; the AI only narrates the computed payload, so the text cannot invent causes.
- Tactical Reports build-up numbers come only from src/lib/buildup-review/engine.ts (own team, oriented events; build-up losses reuse the canonical Defending-path loss points); the AI only narrates the computed payload, so text cannot invent numbers.
- Tactical Reports final-third numbers come only from src/lib/final-third-review/engine.ts, which consumes canonical analyseTeamAttacking / analyseAttackingSequences / shotsWithXG (shot origins read from tagged order, never presented as assists); the AI only narrates the computed payload, so text cannot invent numbers.
- Tactical Reports transition numbers come only from src/lib/transition-review/engine.ts, which consumes analyseTeamTransitions and the Defending-path analyseDefensivePossessionLoss (tempo only from sequence fast_attack, null = unknown); the AI only narrates, so text cannot invent numbers.
- Tactical Reports print as one document: results render inside .tactical-report-print (cover + one .report-section per pillar) and the print CSS in src/styles.css isolates that container from the app shell, so the PDF is never cut to the visible viewport.

- Match visualization PDFs share one numbered section header for captured maps and the dedicated native shot-placement page; shot metrics retain their canonical placed-shot scope so layout cannot imply whole-match totals.
- Tactics Board drawing edits (move, resize, colour, label, delete) go through editArrowForward/removeArrowAt in src/lib/tactics-board/model.ts (delete affects the current stage only); edits cascade to later stage copies by arrowKey while they still hold the old value, so earlier stages and deliberate later changes are never overwritten.
- Tactics Board single and group item deletion share removeItemsAt in the board model and one editor history transaction, so stage-local removal and Undo stay consistent.
- Goalkeeper save rate = saves/(saves + non-own-goal conceded goals) and save/goal placement come only from analyseTeamGoalkeeping (tagged goal_placement, never inferred), so screen and PDF cannot disagree.
- Faced goal-frame xG rotates already own-team-oriented shot origins toward the canonical model's right-hand goal; save-geometry.ts certifies new save start=shooter/end=save points and reuses canonical xG (penalty rule for penalty_save), while legacy keeper-only coordinates remain unknown, so retagging cannot fabricate danger or PSxG.
- Progressive passes use only isProgressivePass in src/lib/player-analysis/core/metrics.ts (international rule: exclude our first 35%, ≥25% closer to goal or box entry); every engine, map and PDF consumes it so counts cannot diverge.
- Progressive carries use only isProgressiveCarry (same metrics.ts, same international 25% rule as passes); attacking, build-up, maps and the analytics/football-context isProgressiveAction (axis-swapped wrapper) all consume it so counts cannot diverge.
- Second Ball uses the existing configurable `second_ball` event with stable `successful`/`unsuccessful` outcome keys; display labels may be Won/Lost, so settings never fork the analytics or Live Analysis taxonomy.
- Half vs Half comparison numbers come only from src/lib/half-comparison/engine.ts, which splits oriented events by period and reuses analyseTeamDefending / shotsWithXG; 15-minute windows hide when match minutes are missing, so the view cannot disagree with Team Defending or invent timing.
- Attacking corner zones (Front/Centre/Back by side) come only from src/lib/team-set-pieces/corner-tactics.ts (grouping the canonical cornerZoneOf in corner-zones.ts); set-piece contributors (deliverers, finishers, second balls) come only from analyseSetPieceContributors in src/lib/team-game-flow, sharing the follow-up window with analyseSetPieceFollowUp so counts cannot disagree.

- Desktop Studio remains a separate Tauri module under `desktop/`; native video processing uses bundled FFmpeg sidecars and local cache only, keeping desktop media out of the web deployment.

- Desktop Studio native export uses the local FFmpeg planner/runner and the preview pitch colour table; shared materials define short repeating motion cycles rendered offscreen and looped by FFmpeg with an explicit output-duration boundary, never per-frame editor seeking/capture, so export cost does not grow with source-video seeks.
- Desktop Studio light materials (halo passes, ring layouts, spotlight shape, stage darkening, under/over-player split) come only from `desktop/src/editor/materials.ts`; editor preview and offscreen export both consume it, so the exported video cannot differ from the preview.
- Desktop Studio pause blocks, per-graphic timing and player-follow key points resolve only through `desktop/src/editor/timing.ts`; the editor, timeline and FFmpeg export all consume it, so a paused or followed graphic cannot appear at a different moment in the export than in the preview.
- Desktop Studio clip dragging uses pointer events (`desktop/src/ui/clip-drag.tsx`), never HTML5 drag-and-drop: the Tauri window owns OS file drops (used to import videos), so browser drags do not arrive on Windows.

- Desktop Studio settings live in `desktop/src/core/settings` as versioned typed local documents separate from clips/scenes; only implemented consumers get controls, and frame-clock consumers stay isolated from the Studio shell via selective video subscriptions.
