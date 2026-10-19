# Roadmap

## Current review — 19 October 2026
- [ ] Treat security findings as high priority; verify access checks and report confirmed risks.
- [ ] Add a personal recent-statistics excerpt on the player dashboard with a My Stats link.
- [ ] Review player pages, Live Analysis and report colors; correct evidenced presentation defects.
- [ ] Exercise offline Live Analysis creation/tagging and reconnect synchronization.
- [ ] Generate and inspect actual PDF reports for content, colors and readable layouts.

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
- [x] Phase 1 foundation: desktop shell, video engine, telestration engine, segmentation contract, cloud sync, export engine, config, logging, error handling, tests.
- [ ] Connect a real player instance-segmentation runtime (local GPU or service) with tracking between keyframes.
- [ ] Add the FFmpeg media processor (proxies, clip cutting, video export) and local frame/mask caching.
- [ ] Bring the full drawing toolset and Tactical Decks into the desktop studio.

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
