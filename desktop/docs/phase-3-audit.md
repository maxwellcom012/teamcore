# Phase 3 audit — 29 December 2026

Read before implementation: runtime.ts, core/settings/model.ts, core/proxy/model.ts,
video-store/selection, element-video-engine, media-processor, clip-thumb,
settings-center, studio, editor-stage, hardware crate and proxy crate/native commands.

## Existing boundaries and conflicts
- Composition root creates services once. Settings are versioned local documents,
  separate from scenes and clip libraries. Performance preferences will use this store.
- The HTML media element owns decoding. Neither FFmpeg enumeration nor encoder tests
  reveal its decoder. Decoder selection/forced software fallback in WebView is unavailable.
  Native decode probes can test FFmpeg only and must be labelled separately.
- Existing proxy manager owns durable jobs, progress/cancel/retry/recovery. Extend its
  admission limit, not its durable format or storage safety. Active FFmpeg jobs finish;
  no portable safe process suspension is claimed.
- Thumbnail queue is independent and cache unbounded. Replace admission with the shared
  scheduler and bound the in-memory cache. No waveform producer exists; no fake control.
- Video store receives every presented frame; shell already uses selective subscriptions.
  Collect callback metrics outside React and publish monitoring at configurable intervals.
- Exact annotation chronology and export material timing must not be throttled. Limit
  preview notifications, not the canonical store or exported motion frames.
- Proxy source selector has local state and can compete with automatic decisions.
  One controller will own selection; manual overrides suppress automatic switching.
- Hardware detection is read-only, enumerates all adapters and probes encoders. CPU/RAM
  sampling must not repeatedly run costly hardware/FFmpeg enumeration.
- FFmpeg export already uses actual encode probes plus fallback; preserve it unchanged.

## Delivery boundary
Native monitoring is best-effort and cannot block launch. GPU utilization and WebView
process decoder identity are unavailable, not zero. Native application process-tree
usage does not include GPU-driver allocations. Windows/WebView2 runtime acceptance
requires an installed Windows app; Linux test results cannot substitute for it.
No AI, new media pipeline, macOS validation, workflow changes or Phase 4.
