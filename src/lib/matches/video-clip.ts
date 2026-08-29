// Phase 4 — Event → video clip resolution (pure logic).
//
// Phase 3 stored, on every tagged event: the video source id, the video start
// timestamp and (where the verb has duration) the video end timestamp, all in
// milliseconds read off the real media element. This module turns one of those
// events into "which file do I load, and which window do I play?".
//
// Rules:
//  - The stored timestamps are authoritative and are NEVER modified. Pre-roll
//    and post-roll are playback padding only.
//  - A source is resolved by id first (the event is linked to the exact file
//    used while tagging) and only falls back to the event's period.
//  - Local files live in a session-scoped object-URL registry; when the session
//    no longer holds the bytes we say so instead of pretending.

import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { VideoSourceRow } from "./video-sync";

export interface ClipRoll {
  /** Seconds of context played before the stored start. */
  preRollMs: number;
  /** Seconds of context played after the stored end. */
  postRollMs: number;
}

export const DEFAULT_CLIP_ROLL: ClipRoll = { preRollMs: 3000, postRollMs: 2000 };

export const MIN_CLIP_MS = 800;

export type ClipStatus =
  | "ready"
  /** Event has no video timing (tagged without video, or historical). */
  | "no-timing"
  /** Timing exists but the referenced half has no video source row. */
  | "no-source"
  /** Local file source whose bytes are not attached in this browser session. */
  | "local-missing";

export interface ResolvedClip {
  status: ClipStatus;
  event: OverlayEvent;
  source: VideoSourceRow | null;
  /** Playable src, only set when status === "ready". */
  url: string | null;
  /** Stored, unpadded event window. */
  eventStartMs: number | null;
  eventEndMs: number | null;
  /** Padded playback window. */
  playStartMs: number;
  playEndMs: number;
}

export function hasVideoTiming(event: OverlayEvent): boolean {
  return typeof event.video_start_ms === "number" && Number.isFinite(event.video_start_ms);
}

/** The exact source used while tagging, else the source that owns the period. */
export function resolveClipSource(
  event: OverlayEvent,
  sources: readonly VideoSourceRow[],
): VideoSourceRow | null {
  if (event.video_source_id) {
    const byId = sources.find((s) => s.id === event.video_source_id);
    if (byId) return byId;
  }
  if (event.period) {
    const byPeriod = sources.find((s) => s.period === event.period);
    if (byPeriod) return byPeriod;
  }
  return null;
}

/**
 * Playback window with padding applied and clamped to the media bounds.
 * Instant events (start === end, or no end) still get a watchable window.
 */
export function computeClipWindow(
  startMs: number,
  endMs: number | null | undefined,
  roll: ClipRoll = DEFAULT_CLIP_ROLL,
  durationMs?: number | null,
): { playStartMs: number; playEndMs: number } {
  const start = Math.max(0, Math.round(startMs));
  const rawEnd =
    typeof endMs === "number" && Number.isFinite(endMs) && endMs > start
      ? Math.round(endMs)
      : start;
  let playStart = Math.max(0, start - Math.max(0, roll.preRollMs));
  let playEnd = rawEnd + Math.max(0, roll.postRollMs);
  if (playEnd - playStart < MIN_CLIP_MS) playEnd = playStart + MIN_CLIP_MS;
  if (durationMs != null && Number.isFinite(durationMs) && durationMs > 0) {
    playEnd = Math.min(playEnd, Math.round(durationMs));
    playStart = Math.min(playStart, Math.max(0, playEnd - MIN_CLIP_MS));
  }
  return { playStartMs: playStart, playEndMs: playEnd };
}

export interface ClipResolverInput {
  event: OverlayEvent;
  sources: readonly VideoSourceRow[];
  /** (matchId, period) → session object URL for local files. */
  sessionUrl: (source: VideoSourceRow) => string | null;
  roll?: ClipRoll;
}

export function resolveClip({
  event,
  sources,
  sessionUrl,
  roll = DEFAULT_CLIP_ROLL,
}: ClipResolverInput): ResolvedClip {
  const base: ResolvedClip = {
    status: "no-timing",
    event,
    source: null,
    url: null,
    eventStartMs: null,
    eventEndMs: null,
    playStartMs: 0,
    playEndMs: 0,
  };
  if (!hasVideoTiming(event)) return base;

  const startMs = Math.max(0, Math.round(event.video_start_ms as number));
  const endMs =
    typeof event.video_end_ms === "number" && Number.isFinite(event.video_end_ms)
      ? Math.round(event.video_end_ms)
      : null;

  const source = resolveClipSource(event, sources);
  const window = computeClipWindow(startMs, endMs, roll, source?.duration_ms ?? null);
  const withTiming: ResolvedClip = {
    ...base,
    source,
    eventStartMs: startMs,
    eventEndMs: endMs,
    ...window,
  };
  if (!source) return { ...withTiming, status: "no-source" };

  const url =
    source.kind === "local_file" ? sessionUrl(source) : (source.source_url ?? null);
  if (!url) {
    return { ...withTiming, status: source.kind === "local_file" ? "local-missing" : "no-source" };
  }
  return { ...withTiming, status: "ready", url };
}

export function clipStatusMessage(status: ClipStatus): string {
  switch (status) {
    case "ready":
      return "";
    case "no-timing":
      return "Video unavailable — this event was tagged without video.";
    case "no-source":
      return "No video source is attached for this half.";
    case "local-missing":
      return "Local video source is not available in this session.";
  }
}
