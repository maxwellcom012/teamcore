// Phase 3 — Video playback / match clock synchronization (pure logic).
//
// Every video file represents ONE HALF only. A video's 00:00 therefore maps to
// the match-clock position where that half starts:
//   1st half video 00:00 = match 00:00
//   2nd half video 00:00 = match 45:00
// The mapping is expressed as `clock_offset_ms` on the video source row so a
// half that kicked off from a non-standard point (extra time, a clip that
// starts late) can still be aligned without special-casing the UI.
//
// No React, no data access here: the server validator, the widget and the unit
// tests all consume these helpers.

import type { MatchPeriod } from "./clock";

/** Periods that own their own video file. */
export const VIDEO_PERIODS: readonly MatchPeriod[] = [
  "first_half",
  "second_half",
  "extra_time_first",
  "extra_time_second",
] as const;

export function isVideoPeriod(period: string): period is MatchPeriod {
  return (VIDEO_PERIODS as readonly string[]).includes(period);
}

const MINUTE = 60_000;

/** Match-clock milliseconds at which the given period starts. */
export function periodStartClockMs(period: MatchPeriod): number {
  switch (period) {
    case "second_half":
      return 45 * MINUTE;
    case "extra_time_first":
      return 90 * MINUTE;
    case "extra_time_second":
      return 105 * MINUTE;
    case "penalties":
      return 120 * MINUTE;
    default:
      return 0;
  }
}

/** Default video→clock offset for a half: video 00:00 = start of that half. */
export function defaultClockOffsetMs(period: MatchPeriod): number {
  return periodStartClockMs(period);
}

/** Absolute match clock (ms from kickoff) for an elapsed-in-period value. */
export function absoluteClockMs(period: MatchPeriod, elapsedMs: number): number {
  return periodStartClockMs(period) + Math.max(0, Math.round(elapsedMs));
}

/** Video position (ms) → absolute match clock (ms). */
export function videoMsToClockMs(videoMs: number, clockOffsetMs: number): number {
  return Math.max(0, Math.round(clockOffsetMs + videoMs));
}

/** Absolute match clock (ms) → video position (ms). Never negative. */
export function clockMsToVideoMs(clockMs: number, clockOffsetMs: number): number {
  return Math.max(0, Math.round(clockMs - clockOffsetMs));
}

export function formatVideoTime(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return "--:--";
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export type VideoSourceKind = "local_file" | "url" | "server";

export interface VideoSourceRow {
  id: string;
  match_id: string;
  period: string;
  kind: VideoSourceKind;
  source_url: string | null;
  file_name: string | null;
  file_size: number | null;
  mime_type: string | null;
  duration_ms: number | null;
  clock_offset_ms: number;
  label: string | null;
}

/**
 * Timestamp snapshot taken from the real HTML5 media element at the moment a
 * tag STARTS. Tagging time must never advance it, so callers snapshot once and
 * reuse the snapshot when the event is committed.
 */
export interface VideoStamp {
  sourceId: string;
  videoMs: number;
  durationMs: number | null;
}

/** Accepts http(s) video URLs only; blocks javascript:/data: and other schemes. */
export function isSafeVideoUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}
