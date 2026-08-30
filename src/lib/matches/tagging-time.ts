// Single authoritative tagging time (pure logic).
//
// While a video is attached to the period on the clock, the media element is
// the ONLY source of match time: video.currentTime → workspace clock → event
// timestamp. When no video is attached the manual workspace clock is used as a
// fallback, so tagging without video keeps working exactly as before.
//
// Deterministic rounding rule used EVERYWHERE (event record, timeline, event
// list, visualization, clip resolver, exports): FLOOR to the whole second.
// Milliseconds are preserved separately in clock_ms / video_start_ms.

import type { MatchPeriod } from "./clock";
import { absoluteClockMs, periodStartClockMs } from "./video-sync";

export type TaggingTimeSource = "video" | "manual";

export interface TaggingTime {
  source: TaggingTimeSource;
  period: MatchPeriod;
  /** Elapsed milliseconds inside the current period. */
  elapsedMs: number;
  /** Floor-rounded match minute (period offset included). */
  minute: number;
  /** Floor-rounded second within the minute. */
  second: number;
  /** Absolute milliseconds from kickoff. */
  clockMs: number;
  /** Raw media position, only when a video drives the time. */
  videoMs: number | null;
  videoSourceId: string | null;
  videoDurationMs: number | null;
}

/** FLOOR is the single rounding rule for displayed/stored minute:second. */
export function floorToMinuteSecond(
  elapsedMs: number,
  period: MatchPeriod,
): { minute: number; second: number } {
  const totalSec = Math.floor(Math.max(0, elapsedMs) / 1000);
  const offsetMin = Math.round(periodStartClockMs(period) / 60_000);
  return { minute: offsetMin + Math.floor(totalSec / 60), second: totalSec % 60 };
}

/** Video position (ms) → elapsed ms inside `period`, honouring the source offset. */
export function videoMsToElapsedMs(
  videoMs: number,
  clockOffsetMs: number,
  period: MatchPeriod,
): number {
  return Math.max(0, Math.round(clockOffsetMs + videoMs - periodStartClockMs(period)));
}

export interface ResolveTaggingTimeInput {
  period: MatchPeriod;
  /** Live media position; null when no video is attached/ready. */
  videoMs: number | null;
  clockOffsetMs: number;
  videoSourceId: string | null;
  videoDurationMs: number | null;
  /** Manual workspace clock elapsed ms — the fallback. */
  manualElapsedMs: number;
}

export function resolveTaggingTime(input: ResolveTaggingTimeInput): TaggingTime {
  const videoDriven = input.videoMs != null && Number.isFinite(input.videoMs);
  const elapsedMs = videoDriven
    ? videoMsToElapsedMs(input.videoMs as number, input.clockOffsetMs, input.period)
    : Math.max(0, Math.round(input.manualElapsedMs));
  const { minute, second } = floorToMinuteSecond(elapsedMs, input.period);
  return {
    source: videoDriven ? "video" : "manual",
    period: input.period,
    elapsedMs,
    minute,
    second,
    clockMs: absoluteClockMs(input.period, elapsedMs),
    videoMs: videoDriven ? Math.max(0, Math.round(input.videoMs as number)) : null,
    videoSourceId: videoDriven ? input.videoSourceId : null,
    videoDurationMs: videoDriven ? input.videoDurationMs : null,
  };
}

/** mm:ss using the floor rule. */
export function formatTaggingTime(elapsedMs: number, period: MatchPeriod): string {
  const { minute, second } = floorToMinuteSecond(elapsedMs, period);
  return `${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}`;
}

/** Default keyboard / button seek step. */
export const SEEK_STEP_MS = 5000;
