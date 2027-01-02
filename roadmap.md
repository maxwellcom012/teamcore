## Desktop Studio — Phase 6: tactical visualization and motion engine
- [x] Audit existing drawing, scene/history, timing, timeline, persistence and export; document integration plan.
- [x] Deterministic effects/property keyframes, predefined library/presets and compatible saved motion.
- [x] Inspector, frozen-frame preview, grouping/clipboard and coding timeline integration.
- [x] Shared editor/export evaluation, synthetic outputs at 640x360 and 1280x720, 253 tests and pure evaluator benchmark verified.
- [x] Engineering report with per-feature status, evidence, limitations and implementation SHA.
- [ ] Full Phase 6 acceptance: dedicated multi-step/range sequencing, spotlight transform parity and complex-scene resource validation remain incomplete (see engineering report).
- [ ] Installed Windows/WebView2 and real-football acceptance — requires a Windows device and footage. No Phase 7.

## Desktop Studio — Phase 5: advanced editing and timeline engine — 30 December 2026
- [x] Audit the existing coding timeline, clip library, editor history, playback engine, persistence and native export before editing (desktop/docs/phase-5-audit.md).
- [x] Versioned timeline document for markers, marker categories, playlists, playlist descriptions/order/gaps, track visibility/lock/height/order and snapping.
- [x] Real timeline store with bounded data-snapshot undo/redo, recovery snapshot and legacy-library migration; explicit frame-based ranges with time-based fallback.
- [x] Continuous viewport zoom/pan, playhead reveal, snapping, track controls, marker editing and playlist lane integrated with the existing engine.
- [x] Playlist playback through the existing VideoEngine and playlist export through the existing FFmpeg runner; ffprobe validates each completed output.
- [x] Centralized timeline shortcuts and shared graphics/timeline undo routing; no additional video/audio track controls are shown because the current engine does not support them.
- [x] Local verification: 226 desktop tests, desktop typecheck, Vite production build and seven Chromium interaction checks (including two-clip playlist transition and save/reload recovery). No native Windows packaged-app or real-match export acceptance claimed.
- [ ] Installed Windows/WebView2 and real football-footage acceptance, including playlist transitions, long-session recovery and output probing on the target device. macOS remains deferred. Phase 6 was subsequently explicitly approved.

## Desktop Studio — Phase 4: professional UI/UX and workflow — 30 December 2026
- [x] Audit before redesign (desktop/docs/phase-4-audit.md) with before screenshots.
- [x] One design-system layer; compact shell; single-row transport with speed, total time and source chip.
- [x] Four separately remembered workspaces with persistence and old-layout migration; Monitor panel.
- [x] Central shortcut catalogue, searchable sheet (?), conflict detection, new documented keys.
- [x] Media library status chips, search, filters, media information; proxy manager collapsed with in-app confirmation.
- [x] Verified locally: 213 desktop tests, desktop and web typecheck, production bundle, 20 Chromium checks. Report: desktop/docs/phase-4-engineering-report.md.
- [ ] Installed Windows/WebView2 validation with real footage and a long session (desktop/docs/phase-4-windows-testing.md) — needs a Windows device. Not done: docking, key remapping, removal of superseded CSS layers, light-theme visual review. No installer built; Phase 5 was later explicitly approved and is tracked above.

## Desktop Studio — Phase 3: adaptive performance manager
- [x] Audit and document settings/player/proxy/FFmpeg/native integration and limitations.
- [x] Native system/application monitoring and decoder capability testing; unavailable metrics explicit.
- [x] Persisted profiles, hysteresis, centralized resource admission extending existing proxy queue.
- [x] Playback integration, shared thumbnail/metadata scheduling and bounded preview workload.
- [x] Performance & Hardware settings and compact dashboard.
- [x] Rust/TypeScript/regression tests, desktop production bundle and browser integration checks.
- [x] Engineering report with exact implementation SHA 0881f2d11bf2c6cbd1e65c2693559e6718383324 and explicit Windows acceptance checklist. Local: 200 desktop + 1249 web tests, 18 Rust tests, 11 browser checks; Windows acceptance pending.
- [ ] Installed Windows/WebView2 real-footage validation (requires Windows device; not available in Linux).

## Desktop Studio — Phase 2: complete local proxy workflow
- [x] Audit current Rust, processing API, import/library, playback, relink, settings and tests (desktop/docs/phase-2-audit.md).
- [x] Native cancellable FFmpeg service, bounded jobs, progress and safe managed cache; independent crate tested with real local FFmpeg.
- [x] Durable metadata, interrupted/completed-output restart recovery, original/proxy validation and content-aware relink.
- [x] Source switching without resetting original identity, timeline or drawings; precise-position verification and original fallback.
- [x] Integrated generation/batch/retry/cancel/validate/selective-delete library controls and functional separately persisted Proxy & Cache settings.
- [x] 175 desktop tests, 1,249 web tests, desktop typecheck and Vite production bundle, 5 independent Rust tests, 12 browser checks; four-codec Linux comparison. Report: desktop/docs/phase-2-verification.md. Full native Tauri check blocked by missing Linux GDK libraries; not a Windows result.
- [x] Confirm exact Phase 2 implementation SHA: b748edeebb2e28fe59b68cf563feddf63378732d; Windows installation and native-app checklist: desktop/docs/phase-2-windows-testing.md. Local rerun: 175 desktop tests, 5 Rust proxy tests, web typecheck passed.
- [x] Windows build 52547015732 completed successfully on the exact Phase 2 SHA; downloaded ZIP digest/CRC verified, EXE/MSI extracted, full FFmpeg/ffprobe bytes and native proxy markers confirmed in both packages. Build result: desktop/docs/phase-2-windows-build.md. Full GitHub stdout download requires authorized access; step-result JSON saved. No duplicate build triggered.
- [ ] Verify packaged Windows native proxy generation/progress/cancel/retry/shutdown/recovery and real football-footage/WebView2 measurements. Linux cannot exercise Windows/WebView2; acceptance awaits an installed Windows app. macOS deferred; no Phase 3.

## Desktop Studio — Phase 1: settings and playback — 29 December 2026
- [x] Versioned typed local app/project settings, validation, safe migrations, future-section registry.
- [x] Dedicated 13-section Settings Center; supported settings connected, unavailable capabilities explicitly disclosed.
- [x] Selective shell/viewer/control snapshots; exact clock stays in timing-dependent consumers. No video-engine replacement.
- [x] 152 desktop tests, desktop tsgo and production bundle; nine browser checks including tagging/drawing/looping. Isolated React comparison: 600 full-hook renders vs 0 selective shell renders for 600 clock updates, not a device-speed guarantee.
- [ ] Installed Windows real-footage performance, hardware scan/settings persistence and native export validation await an installed revision. No EXE/MSI/CI result claimed; macOS deferred to release preparation.
- Evidence and limitations: desktop/docs/phase-1-verification.md. GOP/keyframe index investigated only, not implemented. No Phase 2 started.

## Desktop Studio — Installer packaging fixes — 29 December 2026
- [x] Pin JavaScript shell plugin to Rust 2.3.3 and canonicalize macOS dylib identities; all 139 desktop tests passed (4 packaging regressions), desktop tsgo passed, frozen-lockfile install and script syntax checks passed. Actual macOS loader rewriting still requires its native runner.
- [ ] Native Windows/macOS installer verification awaits GitHub receiving this revision and native workflow results; Phase 0 remains open pending device reports and performance baselines.

## Desktop Studio — Hardware Detection only — 28 December 2026
- [x] Independent Rust hardware crate + on-demand Tauri command and TypeScript contract; CPU/RAM, all DXGI/Metal adapters, separated memory models/budgets, cache-volume capacity and FFmpeg enumeration/real encoder probes.
- [x] Verification: 10 Rust tests (including real FFmpeg), 135 existing/boundary desktop tests, desktop typecheck, cross-platform hardware compilation for Windows and Apple Silicon/Intel macOS. No UI, playback/export, SAM or Performance Manager changes.
- [ ] Native acceptance: actual Windows multi-adapter budget report, Apple Silicon/Intel reports and complete installer builds await native devices/runners. Native workflow tests prepared; no workflow or sync started. Present results for review before any next phase.

## Desktop Studio — Axis 4: media library and desktop behaviour — 26 December 2026
- [x] Match videos bin (pictures, clip counts, filter, remove, find a moved file), clip search, rename, duplicate, drag clips between folders and in the export order, drop videos on the window.
- [x] Right-click menus per area with icons, shortcuts and colour swatches; questions before deleting; browser keys and page zoom blocked; workspace arrangements; messages shown over any layout.
- [x] Verified: 134 tests, typecheck, production build, browser run with two videos (10 checks) and the Axis 3 run again.
- [ ] Not tried on an installed Windows/macOS copy: dropping files on the window, finding a moved file, missing-file warning. All four axes are done; sync waits for Mohamed's word.

## Desktop Studio — Axis 3: timing, pauses, follow, slides + interface redesign — 26 December 2026
- [x] Pause blocks (freeze frame), a timeline row per graphic, key points to follow a player, title slides and clip-name captions — in editor and export.
- [x] Interface redesigned (dark glass panels, icon rail, TC mark and app icon); graphics redrawn with motion.
- [x] Verified: 119 tests, typecheck, production build, browser run of the editor, and a real FFmpeg export (slide + pause + followed graphic, 1080p60).
- [ ] Installed Windows/macOS trial awaits Mohamed's device. Automatic player tracking is not built (key points are manual). Wait for Mohamed's command before Axis 4 or sync.

## Desktop Studio — review before Axis 3 — 25 December 2026
- [x] Replaced ordered pitch clicks with a draggable outline: goal-edge choice, align/verify/apply, editable draft and cancel; invalid outlines keep the draft. No guessed metres.
- [x] Removed unavailable SAM 2 controls from the running workspace. Compact tool families, contextual graphic controls and collapsed source timing settings.
- [x] Continuous ring rotation/ripples, breathing spotlights, player markers, flowing passes/run arrows and formation links. Same timed materials in preview and local export.
- [x] Native FFmpeg repeats a short offscreen PNG motion cycle instead of capturing every source-video frame; explicit output duration stops looping inputs at the clip end.
- [x] Interactive check on supplied footage: four-handle alignment/apply/adjust/cancel; 24 drawing tools; Effects/Graphics/Settings/Export. Offscreen animated overlay and native eight-second H.264 1920×1080 60fps export inspected.
- [ ] Installed Windows/macOS testing and new EXE/DMG await a native device/runner. Do not start Axis 3 or trigger sync.

Verification: final rerun passed all 103 desktop tests, desktop typecheck and production Vite bundle. The eight-second three-graphic export took 6.75 seconds preparing sixty Full HD motion frames and 7.45 seconds encoding on this Linux sandbox with software encoding; not a Windows/macOS hardware guarantee. Pixel motion is 15fps within a 60fps video. Pitch interaction used known test corners, not certified measurements of the match. Camera/player auto-tracking is not implemented. Browser check used an isolated local test session, not real account sign-in. Temporary verification pages removed after checking.

## Desktop Studio — Axis 2: broadcast light materials — 24 December 2026
- [x] Neon rings: halo + tube + white-hot centre, eight ring styles, segments/gap/rotation/inner ring, sweep-in entrance.
- [x] 3D Spotlight: soft beam and pool with no edge, adjustable darkening of the rest of the picture (one pass for all spotlights).
- [x] Player spotlight (ID + ring): ring and stem under the players, glass name card over them; one object, one drag.
- [x] Formation: neon links and markers, glass labels; entrance motion and glow controls for every broadcast graphic.
- [x] Fixed: objects whose id starts with a digit could not be moved or resized.
- [ ] Installer packaging and installed-device trial await a native runner/device. Wait for Mohamed's explicit command before Axis 3.

## Desktop Studio — Axis 1: pitch reading and real perspective — 23 December 2026
- [x] Read the pitch from four known points, or extra point/line marks when corners are obscured; per-moment or fixed-camera; adjustable marks and projected pitch-line check.
- [x] Rings, ground rectangles/ellipses, ground arrows, formation markers, spotlight footprint and pitch text follow the read perspective; distance links and formation links show measured metres.
- [x] Same reading in local export; 87 tests, desktop typecheck and production bundle passed; browser marking, nine tools, known 40.32m span, adjust/undo/remove and 1080p overlay verified.
- [ ] Windows/macOS installer packaging and installed-device validation await a native runner/device; no installer produced in this Linux turn. Source work is ready for Axis 1 trial; wait for Mohamed's explicit command before Axis 2, 3 or 4.

Verification: Interactive checks used the uploaded 10.8s video with deliberately known test calibration corners, not a certified reading of that match's worn markings. Local FFmpeg combined the projected overlay with two seconds of the uploaded clip into H.264 1920×1080 60fps. Per-source saved calibration and native-export forwarding are covered by tests. Four known marks provide an exact fit, not proof of click accuracy; the projected pitch lines must align with the video's markings. Camera motion is not detected or tracked; read again after pan/zoom. No GitHub workflow or sync was triggered.

## Desktop Studio professional upgrade — 21 December 2026
- [x] Coding timeline like the reference program: one coloured track per event, numbered clip blocks, click to open, drag edges/body to retime, one playhead across all tracks, ruler with zoom pages.
- [x] Broadcast graphics pack: ground-perspective rings, segmented neon rings, spotlight cone, dimensional ground arrows, raised zones and foreshortened pitch text.
- [x] Player isolation upgrade: pitch-only sampling, connected uncertain-colour recovery for heads/legs, speck removal, optional edge tightening and edge-only green despill; same matte steps in GPU preview and local FFmpeg.
- [ ] Optional local person model and genuine camera/pitch calibration remain separate work, not claimed by this colour-based upgrade.
- [x] Report this graphics/isolation batch ready for the agreed single final sync, with native-device validation and model-based isolation explicitly unverified.

Verification (timeline): 62 desktop tests passed, typecheck clean; browser run on the uploaded clip tagged three events, opened a block, dragged an end edge, a start edge and a whole block, and scrubbed from the ruler. Not yet run inside the installed Windows/macOS program.

Verification (graphics/isolation): 68 desktop tests passed, desktop tsgo and production Vite packaging passed, independent review clean. Browser test on the uploaded clip drew six graphics, changed isolation controls, rendered GPU foreground and exported a 1920x1080 transparent overlay with no page errors. Local Linux FFmpeg produced an inspected 1920x1080 H.264 60fps clip with the same drawings behind players; 10.8 seconds of footage took 15.4 seconds including edge despill (not a device-speed guarantee). Uploaded clip has no audio. Windows/macOS installer, GPU performance, full-match/multi-source workloads and real account sign-in remain unverified in this pass.

## Save tagging and xG — 30 November 2026
- [x] Add explicit shot origin, save location and goal placement; preserve uncertified historical coordinates.
- [x] Value penalty saves through the canonical 0.79 penalty rule and confirmed save origins through canonical xG, never fabricate PSxG or Goals Prevented.
- [x] Run focused regressions and verify authenticated editing and readback without publication.

Verification: 30 focused tests passed; automatic build OK. Signed-in AFC editing exposed the penalty goal grid and new save two-point/body-part/context controls. Saved the AFC penalty save's existing keeper coordinates into its explicit endpoint, reloaded and confirmed persistence without assigning a goal placement; Goalkeeper hub displays 0.79 saved-shot xG with 1/86 coverage in the current all-match scope. No runtime errors. Ordinary historical save shot origins and the AFC goal placement still need video-based tagging; PSxG/Goals Prevented are not available from the existing pre-shot model and 3×3 placement alone. No publication.

## Goalkeeper goal-frame xG — 28 November 2026
- [x] Correct the faced-shot target direction in the shared calculation and invalidate stale analytical results; retain unknown save origins.
- [x] Run focused regressions and verify the populated Goalkeeper hub: 36 tests passed, automatic build OK; signed-in current scope shows 1.78 xG for six placed goals, eight saves retain unknown xG, and no browser errors. No publication or stored-event changes.

## Mombasa set-piece penalties — 26 November 2026
- [x] Count tagged penalty awards in the canonical set-piece families, collapse explicitly linked award/attempt rows, and invalidate stale analytical results without changing stored events.
- [x] Run focused regressions and verify Mombasa shows one penalty against and 17 restarts against in the signed-in page.

Rule: a tagged penalty award must appear in restart counts, without being mistaken for another kick or another goal. Code audit: Set Pieces summary, defence totals, family maps and PDF share the corrected family calculation; Team Statistics restart calculator also omitted own penalty awards and is now corrected (including durable rollups). Defending extra events and Tactical Reports already read penalty_conceded; concession maps read the explicit penalty cause. Attacking/player penalty-shot metrics and xG deliberately count taken shots, not awards; game-flow follow-up deliberately covers corner/free-kick deliveries only. Intelligence consumes the canonical set-piece result. Match report consumes precomputed metrics; the database recompute_match_score function counts converted kicks/conceded goals, not awards, and is unchanged. No records, scores, permissions or settings modified. Verification: 42 focused tests passed; signed-in Mombasa summary 1 penalty / 17 restarts, penalty family 1 undecided tagged award with its stored location; no browser errors; automatic build OK. No publication.

## Tactics Board group deletion — 21 November 2026
- [x] Enable the existing trash control and Delete/Backspace for multi-selected players/equipment, using stage-local removal and one Undo transaction.
- [x] Run focused tests and verify selection, deletion, stage isolation and Undo in the signed-in board (50 tests passed; box-selected 8 players + ball deleted together, other stage preserved, one-step Undo and Delete/Backspace verified; no saved board changed).

## Current possession-loss workspace completion
- [ ] Complete live player privacy/video verification — blocked: specific-player session minting is denied; user must sign in as a player in preview. No publication.
- [x] Verify latest workspace diff/data path and focused tests; repair edge cases and refine coach-facing visuals.
- [x] Implement authorized player privacy at RLS/API layers, anonymous collective match summary/shot map, complete registered team videos and timed team moments; guard availability/injury RPCs and staff dashboard.
- [ ] Verify full privacy matrix with real player session — 96 focused/related tests passed; staff populated matches and actual playback verified; migrations 0019–0022 hashes match ledger; player session unavailable.
- [x] Repair certification gates and exact-source clips; complete shared filters and evidence disclosure.
- [x] Run focused regression tests and verify populated workspace interactions (52 tests; desktop/mobile, combined filters, reset, empty state, drawer and source-read races).
- [ ] Verify playable clip media — registered APS BOMET external source failed DNS/media loading in the sandbox; source registration is not playability certification.

# Roadmap

## Clip manual seeking — 13 November 2026
- [x] Release the clip end lock for manual seeking and resume, retain bounded replay/selection, and add full-video scrubbing.
- [x] Run focused timing regressions and verify the controls on an authorized populated clip without saving event changes.

Verification: 32 timing/playback tests passed; authenticated MIGORI conceded-goal clip advanced from 1810.555s to 1820.555s, moved back 5s, replay stopped at 1815.555s, then Play continued to 1817.367s. Full-video keyboard scrubbing worked; no browser errors and automatic build OK. No event/playlist times saved; no publication.

## Tactics Board toolbar review — 13 November 2026
- [x] Group tools into compact Players, Equipment, Arrows and Zones menus; distinguish pole and line icons.
- [x] Correct Escape/fullscreen selection and disable playback until two stages exist.
- [x] Verify populated multi-stage curved movement, ball carry, end-of-play editing and actual video export on laptop/mobile layouts.

Verification: 23 model tests passed; authenticated browser verified compact 50px toolbar, menu dismissal/fullscreen menu visibility, curved player carry, high ball, undo/redo and editing after playback. Downloaded actual MP4s at 1x and three-stage 2x (30fps; 2.467s each for equivalent 1.6s animation plus export hold). No page errors or mobile horizontal page overflow. No saved board was modified; no publication. Physical laptop playback and every saved-board/tool combination are not certified.

## Event ordering — Stage B candidate chronology engine — 28 October 2026
- [x] Build isolated candidate chronology engine (`src/tests/validation/chronology/candidate-chronology.ts`): per-period video/clock/coarse/unresolved basis contract, auditable artifact, exactly-once completeness, no forbidden evidence.
- [x] Add 18 isolated tests incl. 300-scenario randomized completeness/determinism; full suite 880/880, tsgo clean, zero production imports (guard test).
- [x] Resolve projection ambiguity: live snapshot path omits tagged_at/created_at/clock_ms, so legacy sorter fallbacks never fire live — ties resolve by event ID.
- [ ] Stage C (candidate vs. fixture measurement, certification processes) — blocked pending Mohamed's review and explicit approval.

## Event ordering — Stage A legacy compatibility lock — 28 October 2026
- [x] Freeze legacy pipeline behavior on the 18-match fixture: input ID order, ordered projection, sequence boundaries/membership, transition/recovery attribution, per-match downstream scalars (new test-only file `src/tests/unit/legacy-compatibility-lock.test.ts`, 24 tests).
- [x] Re-verify locked baselines (1,916/531; league 236/21; manual-exclusion 1,691/429; MOFA 122/6) and confirm no version branch exists in the legacy sorter and no compatibility test imports the experimental ordering code.
- [ ] Stage B and beyond — blocked pending Mohamed's review and explicit approval of the Stage A report.

Verification: 99 focused tests (5 files) and full suite 862/862 passed; tsgo clean. No production code, migrations, data, baselines, or caches touched. Deliverable: Event_Ordering_StageA_Compatibility_Lock_Report.md.

## Event ordering validation — 27 October 2026
- [x] Build isolated ambiguity/evidence matrix and tests without modifying shared ordering or locked baselines.
- [x] Measure restricted frozen 18-match ordering sensitivity and boundaries; provide every changed pair and distinguish measured consumer impacts from source-only review.
- [x] Access and inspect three representative footage windows; report all three inconclusive and all 16 changed pairs unverified.
- [x] Deliver evidence and recommendation not to implement; 117 focused / 839 full-suite tests passed, automatic build OK.
- [ ] Complete football adjudication and full attachment-rule validation — blocked by unresolved source/player alignment, missing timestamp-rich frozen evidence and an unapproved incident-attachment contract; production remains unchanged.

Evidence: H1/H2 sorting-only sensitivity 1,916 → 1,901 losses (not confirmed improvement), 411 recoveries unchanged with the existing timeline; hypothetical synchronized timeline gives 422, reversed baseline input gives 409. All 16 pairs remain uncertain. Full player/fingerprint/PDF payload parity also needs frozen roster/participation inputs. Report, examples CSV and boundary JSON delivered in the Event ordering validation collection.

## Shot map presentation — 22 October 2026
- [x] Update shot markers and legends across Matches, Team Profile, player and live maps; preserve calculations and details.
- [x] Verify populated shot maps, interactions and compact layouts; run relevant regression tests.

Verification: 25 focused regression tests passed; automatic build OK. Authenticated Nairobi United Shot Map and 390px layout checked, with no horizontal overflow; Team Attacking displays 37 goal markers plus the shared goal legend. An actual three-page Shot Map PDF was downloaded and inspected: shot colours/xG and the gold hexagon legend survive export. Player/live layouts were updated through the shared presentation glyph but not separately exercised end-to-end in this pass. No analytical values, tagging times or event data changed.

## Server-side team analytics — 21 October 2026
- [x] Move Team Profile analysis and Team Statistics calculations to permission-gated server results; stop downloading raw events for these views.
- [x] Persist exact denominator-bearing Team Statistics per-match rollups and revision-checked filtered results; never duplicate raw event arrays in the analysis cache.
- [x] Verify canonical parity and cache reuse/rejected stale publication in focused tests (94 tests passed).
- [ ] Finish populated authenticated navigation verification — blocked by intermittent backend gateway 520 errors on analysis-cache claim/commit requests. Team Overview was verified populated at 2.0 seconds; current Passing/Sequences/Defending checks remain failing.
- [ ] Reduce non-additive map/sequence analyses to mergeable per-match spatial/player summaries — currently exact server recomputation on uncached filter combinations; this is not yet a million-event scaling guarantee.

Current limits: no 100-user load test performed. Shared result reads require whole-match analysis-view permission and RLS-visible match/roster scope. The source revision cache and sufficient-statistic tests passed; real concurrent mutation/publication and all map navigation are not yet certified because of the gateway failures. No tagging data or video timing was edited.

## Player comparison PDF — 20 October 2026
- [x] Fix duplicate-series colour reassignment and share the captured palette with the PDF key.
- [x] Keep the radar and readable wrapping colour key together.
- [x] Run regression tests and visually verify an actual downloaded comparison PDF.

Verification: 13 focused tests passed and automatic build reported OK. Authenticated Sanday Herbert / Daniel Bichok comparison downloaded successfully; all seven pages inspected, Daniel's radar and key both blue. Fixed the split radar-axis table by giving the radar, key and complete table a dedicated page. Analytical values unchanged.

## Communications Hub — 19 October 2026
- [x] Unify navigation and rebuild searchable, categorized inbox with details, stars and archive.
- [x] Rebuild categorized Template Studio with live previews, variables, duplication, activation and self tests.
- [x] Add targeted individual, staff/player/position/role/match-squad alerts with safe links and optional mobile push.
- [x] Show urgent alerts globally until explicit acknowledgment; report recipient receipts and real push outcomes.
- [x] Verify authenticated sending, popup acknowledgment, inbox state, templates and desktop/mobile layouts.

Verification: 15 focused tests passed; authenticated individual sending, persisted urgent popup, acknowledgment receipts, star/archive/restore, template creation/self-test/duplication/activation and 1077px desktop/390px mobile layouts passed with no browser errors. Test data removed. Phone operating-system push display remains unverified on a physical subscribed device; browser permission and OS settings govern sound/vibration. Receipt visibility remains explicitly permission-gated for communications staff, not recipients.

## Users management — 19 October 2026
- [x] Categorized account directory with server pagination, filters and sorting.
- [x] Protected account archive/deletion preserving player and historical records.
- [x] Verify permission rules and populated desktop/mobile directory, pagination and dependency-blocked deletion (15 tests; no real account deleted).

Limitation: destructive account deletion/login removal was not exercised on a real account; linked players cannot be detached because the current profile link is required. Remove login uses auth soft deletion while preserving the archived profile and player records.

## Current review — 19 October 2026
- [x] Treat security findings as high priority; verify access checks and add explicit video-settings/source mutation guards matching existing RLS.
- [x] Add a self-scoped latest-played-match statistics excerpt with a My Stats link; own-player/own-match rules covered by tests.
- [x] Check ten principal desktop pages and Live Analysis on mobile; correct gold-button and live-pitch contrast.
- [x] Exercise offline creation, setup, period start, event tagging, report and reconnect upload; fix paused local queries/mutations. Test sessions removed.
- [x] Generate actual MOFA match and live coach PDFs; verify shot names/xG and fix clipped print shell, toast leakage and orphan shooter heading.
- [ ] Verify the player-only dashboard and My Stats navigation with a real player account — blocked on selection/approval of a player account; available session is staff-only.

Review limits: seven scan findings concern broad authenticated reads of configuration/question/taxonomy rows and club assets. Write RLS is permission-restricted; do not indiscriminately hide inputs required by player forms/maps. No anonymous exposure or write bypass was established by these findings. Automatic upload while remaining inside a local workspace and response-loss session-creation idempotency need further hardening; manual Upload now was verified. Historical tagging and event video times were not changed. Other report families and a page-by-page visual inspection of every screen are not certified by this pass.

- [x] Validate every proposed map and plot against established professional football-analysis practice; exclude speculative visuals.
- [x] Add the position-specific Squad Benchmarks page using the existing player-analysis engine.
- [x] Reorder Team Profile navigation and information hierarchy.
- [x] Refine Set Pieces & Goalkeeper presentation without inventing missing historical data.
- [x] Replace text-heavy Intelligence presentation with compact deterministic visual indicators and source metadata.
- [x] Remove misleading xG Against and duplicate umbrella metrics; confirm no estimated headline block currently exists.
- [x] Add regression tests and verify the full test suite and automatic production build.
- [x] Replace the unlabelled Role Profile bubbles with a percentile radar and readable rank bands (no P-codes) on Squad Benchmarks.
- [x] Add a coach view to Squad Benchmarks: plain totals in ranked bars, a player scorecard, and statistical detail behind an Analyst toggle.
- [x] Fix the Overlay Player widget so the formation pitch and starting XI remain visible above the bench.
- [x] Prompt Yes/No when Pass starts without an active sequence, and provide a prominent Finish Sequence action.
- [x] Expand the tagging Overlay to the available width, lower minimum opacity to 10%, and remove pitch zoom/readout clutter.
- [x] Add a paired substitution workflow in tagging that updates on-pitch players and measured participation minutes.
- [x] Make the animated slogan configurable in Site Settings and use it on the splash and player dashboard.

- [x] Redesign desktop Sequences page using the approved Obsidian Data Terminal direction.
- [x] Extend the desktop analysis layout system to other dense analysis pages without changing calculations.
- [x] Verify desktop and mobile layouts, tests, and preview build.

## Sequences layout
- [x] Fluid, container-query based sequence cards that adapt to every screen size (no per-device tuning)
- [ ] Produce a ≤20-second vertical TEAM CORE promo with anonymized app footage, including My Stats and a blurred KCB event-video moment.
- [ ] Replace telestration chroma/background masking with instance masks, tracking, manual refinement, reliable erasing, and full-window video drawing.

## TeamCore Desktop Studio (Tauri + React, folder `desktop/`)
- [x] Fix clean-runner desktop configuration type errors: explicit Node typings, ESM configuration paths and named project typecheck steps in both native workflows. Verified frozen-lockfile install, desktop typecheck, all 38 tests and Vite production packaging in a standalone temporary directory without parent-project dependencies; native installer generation still requires GitHub Actions. Retain the supported macos-15-intel runner (macos-13 is retired).
- [x] Redesign the desktop workspace with a visual tool dock, organized media/inspector panels and a trim/sequence timeline; verified local import, drawing/style, trim synchronization, sequence reorder/removal and panel switching with mocked browser sign-in at 1280×1800, 1280×800 and 1100×700. 38 desktop tests, desktop typecheck and interface build passed; real native account/export and installers remain pending below.
- [x] Phase 1 foundation: desktop shell, video engine, telestration engine, segmentation contract, cloud sync, export engine, config, logging, error handling, tests.
- [x] Local desktop source handling, GPU chroma-key effect, drawing/text tools, trimmed frame-by-frame 1080p60 video rendering and original-audio mux path.
- [ ] Verify real existing-account sign-in/permissions and native export on Windows/macOS — awaits native runner/device execution; browser UI sign-in test was mocked.
- [ ] Implement desktop model-based 3D calibration/presentation after validating the native foundation; not included in this pass.
- [ ] Signing certificates unavailable: prepare unsigned builds; Windows/macOS security warnings remain until certificates are supplied.
- [x] Configure Windows/macOS native build workflows with FFmpeg/ffprobe sidecars; macOS transitive dylibs are copied and loader paths rewritten (native runner verification still required).
- [ ] Produce and inspect `.exe`/`.dmg` artifacts — awaits running the repository workflows on Windows/macOS; no installers have been generated here.
- [x] Add ordered local multi-source ranges, per-account native autosave and one-file sequence conversion.
- [ ] Verify native multi-source export end to end — awaits native runner/device; single rendered segment with original audio was verified locally.
- [ ] Optional later: instance-segmentation runtime with tracking; current chroma key is only a colour effect, not player identification.
- [ ] Optional later: frame/mask cache and Tactical Decks interchange, excluded from the essential local production scope.

## Defending decision dashboard
- [x] Replace low-value defensive totals with loss-location, loss-cause, player-loss, response, and match-trend analysis.
- [x] Keep every calculation own-team-only, exact-point based, and explicit about unavailable data.
- [x] Verify real populated data on desktop and 390px mobile, plus focused unit tests and the automatic build.

## Event video seeking
- [x] Keep one persistent media element per clip player; closing the dialog parks it instead of destroying it.
- [x] Remove the destructive load() retry loop; split recoverable aborts/stalls from fatal decode/format failures.
- [x] Add a token-based seek lifecycle so rapid event clicks only move currentTime on the already-loaded file.

## Video library & notifications
- [x] Live notifications (realtime + unread badge, Unread/All filters)
- [x] Player access to assigned playlists only (RLS + assignment UI)
- [x] Video Library settings tab (access, downloads, clip/download limits)

- [x] Live Analysis: offline device sessions + auto upload, Coach Report (10-minute windows, half, match; maps with numbers)
- [x] Live Analysis: quick bench mode (zone + one-tap action, keyboard) and key-moment star

## Visual Football Intelligence — How do we lose possession?
- [x] Additive provenance on canonical defensive transition rows (loss/next/regain ids, period, minute, video timing, tie flag)
- [x] Single LossRecord dataset + shared cross-filter; linked pitch zones/points/density, reason treemap, follow-up flow, timeline, players, list, event drawer with verified clip
- [x] Mounted on Team Profile → Out of Possession → Transitions
- [ ] Later: retire legacy src/lib/team-possession-loss + possession-loss-panel (no longer mounted; still computed server-side)
- [ ] Later: apply the pattern to Possession, Offensive/Defensive Organisation, Set Pieces, Player Analysis, Team Performance

## Player match ratings + PDF shot placement — 4 November 2026
- [x] Canonical rating engine `src/lib/player-ratings` (1.0–10.0, position-weighted, per-90, low-minutes/assumed-minutes disclosure, versioned).
- [x] Rating badges on the Visualization Center Players board (list + detail header) and in Match Report PDF player pages.
- [x] Native vector "Shot Placement — Goal Face" section in the Match Report PDF (3×3 grid + miss bands + xG, honest untagged disclosure) via `src/lib/matches/goal-face-summary.ts`.
- [x] Verified end-to-end: real PDF generated for SHABANA vs COMBINED (40 pages), goal-face page and rated player pages visually inspected; 1107/1107 tests, tsgo clean, build OK.
- [x] Season-average rating + form trend on Player Profile and rating column in Player Comparison (`avg_match_rating` calculator in the player-statistics engine, ratings section, comparison row).

## Page load performance — 4 November 2026
- [x] Player Analysis dataset (staff + My Stats) served through the durable revision-checked team-analysis cache (`getCachedPlayerAnalysisDataset`); migration 0023 adds the match_squads revision trigger so squad edits invalidate it.
- [x] Dataset build parallelized: matches+players in one wave, event pages fetched concurrently after a count query (was ~15 sequential round-trips).
- [x] Client staleTime 5 min on `["player-analysis","dataset"]` and `["my-analysis"]` — repeat visits instant.
- [x] Verified: Benchmarks first visit ~13s → ~3s fresh browser, instant on revisit; 21/21 related tests, tsgo clean, build OK.
- [x] Tactics board: reorder stages, 10 team kit colours, curved runs/passes, lofted long ball, fix ball trail at video start

## Tactics Board goals — 14 November 2026
- [x] Full-size 7.32 m goal in Equipment, upgraded pitch goals, ball-inside-net effect.
- [x] Lighter running motion for players.

## Match report shot-placement layout — 16 November 2026
- [x] Move goal-frame and goal-face visuals to one numbered page with scoped metrics, side-by-side charts and a clean cover.
- [x] Verify an actual Mombasa PDF download and side-by-side shot page; five canonical shot regressions passed. Compact long map indexes into two columns to keep the cover together.

## Desktop Studio — clip workflow, formation line, pitch-matched isolation — 18 December 2026
- [x] Export no longer fails with "tainted sources": local video frames are readable for rendering and keying.
- [x] Clip folders (Build-up, High press, Defensive line, Transition, Set pieces + custom): mark IN/OUT, save to a folder, tick clips or folders, export as one video or separate files; destination is asked before rendering.
- [x] Formation line tool (N): click players, Enter to finish; glowing link with ground rings.
- [x] Grass isolation matches the real pitch colour from the current frame (shade-aware), with a range control.
- [x] Checked in the browser preview (folders, ticking, formation, pitch match) and 46 desktop tests; real export must be confirmed in the installed Windows/macOS build.
- [x] Isolation rebuilt and checked on the user's real match clip (1080p, 50 fps): hue-based key that keeps hair, dark skin, black kits, the ball and pitch lines; range set automatically from the pitch; pitch detection now accepts sunlit yellowish grass; cut-out rendered at video resolution.
- [x] Fixed two isolation faults seen on the real clip: turning it on tinted the whole pitch, and the cut-out stayed frozen on old player positions during playback.
- [x] All 13 drawing tools drawn on the real clip with isolation on; a real 1920x1080 60 fps H.264 file was rendered in the preview and its frames inspected (drawings stay behind moving players). 48 desktop tests.
- [ ] Waiting on user: rebuild the installer from GitHub Actions and confirm save-to-disk, audio and multi-clip joining in the installed Windows/macOS build (those steps cannot run in the preview).
- [ ] Later: drawings that follow the camera when it pans (pitch tracking), faster export for long clips (native FFmpeg frame pipeline), kits the same green as the grass (needs player-aware isolation).


## Desktop Studio — events, native export and broadcast graphics — 20 December 2026
- [x] Add a floating customizable tagging board: event start/stop, lit recording buttons, Space to finish, folders linked to buttons, editable labels/colours/size/position/keys, lead/lag, event timeline.
- [x] Replace installed-app frame-by-frame capture with bundled local FFmpeg: one decode/encode pass per clip, independent overlay PNGs, source audio, hardware-encoder probe with processor fallback, no second encode when joining, cancel and real progress. Default 1080p60 retained; optional source frame rate.
- [x] Replace single-colour isolation with a multi-colour pitch histogram/3D table shared by GPU preview and native FFmpeg, neighbourhood cleanup and edge ramp; no alteration of the original video outside drawings.
- [x] Add long-ball arc + ground shadow, broadcast/run arrows, dimensional rings, player tags and pitch text with adjustable lean; distance labels are entered by the analyst, never invented metres.
- [x] Run desktop tests (57), desktop typecheck and browser checks: real uploaded video, event start/stop/Space save, button rename/folder update, pitch read and six new graphics, laptop and tall desktop screenshots.
- [ ] Native Windows/macOS installer and GPU validation await running the workflows/device trial. Local Linux FFmpeg prototype: 10.8s 1080p50 clip rendered in 5–7s without isolation, 12.4s with isolation, joining in 0.1s; not a guarantee of 30s per minute or 2min for 20 clips. Model-free pitch isolation cannot reliably distinguish grass-coloured kits; camera tracking/calibration and genuine perspective 3D remain separate unfinished work.

## Desktop Studio — integrated workspace upgrade — 22 December 2026
- [ ] Context-specific menus, reload protection, durable local autosave and reopen.
- [ ] Resizable/hideable media, inspector, timeline and tagging panels; focused viewer.
- [ ] Fixed arrow geometry, independent head/shadow controls and manual perspective.
- [ ] Formation shaded shape, editable player/edge labels, source-time entrance motion in preview/export.
- [ ] Discoverable overhead 3D Spotlight and softer lighting controls.
- [ ] Multi-source clip workflow, export ordering by drag/drop and splitting/category actions.
- [ ] Desktop tests, visual/functional checks and real clip export; one final sync readiness report.

## Desktop Studio — reference upgrade, step 1
- [x] Output-time freeze lane with visible start/end grips, selection, duration edit/delete and one-step undo/redo.
- [x] Attached graphic offsets clamp on resize; pause clock starts after decoder seek settles.
- [x] User's 5.061s 1920×1080/50fps footage tested locally: grip dragging, source-frame/pixel stability and playback resume; no upload.
- [x] Named independent local projects, New/Open/Rename/Save As, scene-inclusive save/reopen, last-valid backup, failed-read preservation and safe switching.
- [x] 281 desktop tests, desktop typecheck, six full-workspace browser checks and local FFmpeg export (1920×1080/60fps, 8.021s including 3s pause).
- [x] Independent review's failed-read close/switch trap corrected and exercised in browser.
- [ ] Native Windows installed-app acceptance awaits a rebuilt installer and device check; sandbox results are not Windows acceptance.
- [x] Interface/visualization redesign steps and installer/GitHub sync were not started.

## Desktop Studio — reference upgrade, step 2
- [x] Reorganize the existing 48 visualizations into a searchable right-hand library and contextual properties.
- [x] Compact drawing actions below the monitor, preserve all 25 basic tools and saved workspace layouts.
- [x] Local Byron clip: eight Chromium checks, ring/freeze save and reopen, panel resizing/hiding and laptop review; 281 tests, tsgo and Vite pass. Evidence: desktop/docs/reference-interface-step-2.md.
- [ ] Installed Windows acceptance waits for a Windows device; no step 3, installer or GitHub sync.

## Desktop Studio — reference upgrade, step 3 (pitch reading first)
- [x] Four-corner box reading replaced by a draggable whole-pitch outline (camera choice: left goal / middle / right goal / behind goal). Square handles on every corner and on the left, right, top and bottom of the centre circle (Mohamed's suggestion); straight lines can be dragged anywhere along them.
- [x] Exact reading (metres) only when the handles really fix the pitch; handles sharing one line, or a circle that is small in the picture, stay "placed by eye" (perspective only, no metres). Older four-corner readings still open and adjust.
- [x] Confirmed on the local Byron clip before adopting (Mohamed's rule): circle top/bottom/right handles, halfway corner, touchline and halfway line dragged in Chromium; outline sits on the painted lines, ring drawn in perspective, reading and ring reopen after save. 291 desktop tests, tsgo. Two earlier attempts (free sliding along the circle, camera-model solver) were rejected because they collapsed on this clip.
- [ ] Known limit seen on the clip: lower-left of the circle is a few pixels inside the painted one (its left handle is outside the picture). No automatic pitch detection or camera following.
- [x] Second local clip (MARA SUGAR, 9.247s, 1080p50 progressive): five visible midfield markings aligned in Chromium; reading, graphics and chroma saved/reopened. Paused chroma control redraw fixed and exercised; JSON histogram recovery added. Five GPU frames across the pan are distinct; red/white kit and dark head samples remain opaque while a grass sample is transparent. 293 tests and desktop tsgo pass.
- [x] Goal-side ULINZI STARS Long Ball clip exercised in Chromium: four visible box corners, chroma, graphics and save/reopen pass. Independent penalty arc disagrees; an extra-apex experiment failed the exact-fit gate and was rejected. Goal-side metre accuracy is NOT accepted; no automatic camera following.
- [x] Began next part with spotlight/animated-ring placement and Full HD ground/top render on the second clip; inspected a one-second 1080p60 FFmpeg still-composite check. This is not a full animated native export or a material-quality upgrade. Report: desktop/docs/second-clip-chroma-check.md.
- [ ] Chroma edge/grass-patch quality remains colour-based and not equivalent to player segmentation; installed-Windows and full animated export validation remain open.
- [ ] Still open in step 3: broadcast material quality of rings/spotlights/arrows. Installed-Windows check of the new pitch reading; no installer or GitHub sync yet.

## Desktop Studio — continuation of reference step 3, 2 January 2027
- [x] Goal-side workflow, paused chroma changes, frame refresh and saved-project reopening exercised on the new local footage.
- [x] Spotlight motion/cutout transform parity fixed in preview and offscreen export; actual cutout comparison mean channel difference 0. Corrected double opacity on beam/pool.
- [x] Requested 60fps exports now sample motion at 60fps (bounded repeating cycles); 294 tests and desktop tsgo pass.
- [ ] Full keyed native-runner export remains unaccepted: browser/native test bridge did not finish within the allocated check during overlay preparation and was cancelled. Requires native Windows end-to-end check; narrower FFmpeg planner check is separate.
- [ ] Goal-side independent accuracy fails the unused-arc check; do not claim certified metres. Colour-key edge/grass-kit limitations and Windows installed-app acceptance remain open.
- [x] Narrower actual FFmpeg segment-planner export: 1080p60 ring cycle + still top layer + 1s freeze + audio, joined 6.021333s. Not keyed native-runner/animated-spotlight acceptance.

- [x] Desktop: doubled players on paused/stepped frames (interlaced video + stale paused picture) and preview volume/mute — verified in Chromium on a 1080i re-encode of the goal clip; see desktop/docs/interlaced-picture-and-sound.md.
- [ ] Desktop: confirm the paused-frame fix on Mohamed's own file (Ongolo-2.mp4) inside the installed Windows program.
