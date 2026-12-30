# Phase 3 Windows acceptance checklist

Status: NOT RUN. Linux/Chromium checks do not certify Windows/WebView2.
Use a Windows installer built from the implementation SHA in the engineering report.
No Phase 3 installer or Windows CI result is claimed in this delivery.

## Setup
1. Keep the prior installed revision and back up local project metadata.
2. Use a COPY of one real football recording on local disk. Keep original footage local.
3. Record SHA256 with `Get-FileHash -Algorithm SHA256 "C:\Matches\match.mp4"`.
4. Test 1080p25/30, 1080p50/60 and long-GOP/full-match recordings. Include audio,
   two sources, graphics, follow points, period marks and event clips.
5. Open Settings Center → Performance & Hardware. Detect hardware while playback is paused.
   Record all adapters and encoder probes. NVENC/QSV enumeration alone is not proof.

## Required checks (all pending)
- Native `performance_sample`: first CPU sample unavailable, later values measured.
  Separate system and TeamCore process-tree CPU/RAM; GPU utilization remains unavailable.
- Native `detect_hardware`: CPU, all adapters, memory models, cache volume and probes.
- Native `test_decoder`: explicitly test software, QSV, D3D11VA on a local copy.
  These are FFmpeg diagnostics, NOT the decoder used by WebView.
- Balanced default restored on first launch. Each of Performance/Balanced/Quality/Custom
  changes actual preview notification ceilings and background admission. Apply, Cancel,
  Restore Defaults and restart persistence work. Invalid thresholds do not write.
- Automatic source mode: sustained CPU/RAM/drop pressure adopts only a timing-validated
  proxy. No repeated switching inside cooldown. Quality returns to Original only after
  sustained recovery. Manual Original/Proxy overrides suppress automatic selection.
- Check actual time, speed, audio sync, period marks, event clips, drawings, tracking
  points and timeline before/after switching. A brief pause is allowed, not gapless promised.
- With playback-first priority, new proxy/thumbnail work waits during playback and resumes
  on pause. Already-running FFmpeg jobs finish. Cancellation/retry, missing/outdated proxy,
  storage caps, relink, shutdown and interrupted-job recovery still work.
- Controlled resource pressure: use other local applications, never fill disk/RAM to crash
  the machine. Record measured pressure/state, queue deferral, recovery and playback drops.
- Monitoring off leaves values unavailable. No native failure blocks editing. Test unavailable
  hardware accelerator; FFmpeg diagnostic reports failure rather than selecting it.
- Export uses canonical originals and its existing tested-encoder/software fallback.
- Compare 3 × 60-second playback runs with monitoring on/off, same source/rate and graphics.
  Record CPU, available RAM, TeamCore memory, FPS/drops, native sample cost and responsiveness.
  Do not infer Windows overhead from the Linux sample measurement.
- Re-run Get-FileHash on original and compare saved projects/annotations. No optimization
  may delete or overwrite original media or scene data.

## Capture evidence
Keep local screenshots, local logs and before/after hash values. Provide the exact build SHA,
Windows version, WebView2 version, GPU driver versions, source codec/resolution/FPS,
profile/threshold settings and observed behavior. Do not upload football footage.
Mac validation and Phase 4 remain deferred.
