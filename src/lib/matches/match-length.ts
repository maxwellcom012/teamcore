// Derived match length.
//
// Match length is no longer typed by hand when a match is created. It is
// derived, in this order:
//   1. the real duration of the attached half videos (authoritative);
//   2. the last tagged event minute (what actually got tagged);
//   3. the competition/season default (silent fallback).
//
// Pure logic: no data access, no React. Consumers are the video step, the
// match page readiness strip and the participation screen.

export type MatchLengthSource = "video" | "tagging" | "default";

export interface DerivedMatchLength {
  minutes: number;
  source: MatchLengthSource;
  /** Human sentence explaining where the number came from. */
  label: string;
}

export const DEFAULT_MATCH_MINUTES = 90;

export interface DeriveMatchLengthInput {
  /** Duration of each attached half video, in milliseconds (nulls ignored). */
  videoDurationsMs?: Array<number | null | undefined>;
  /** Highest tagged minute across the match, if anything is tagged. */
  lastTaggedMinute?: number | null;
  /** Competition default (falls back to 90). */
  fallbackMinutes?: number | null;
}

export function deriveMatchLength(input: DeriveMatchLengthInput): DerivedMatchLength {
  const fallback = clampMinutes(input.fallbackMinutes ?? DEFAULT_MATCH_MINUTES);

  const videoMs = (input.videoDurationsMs ?? []).filter(
    (ms): ms is number => typeof ms === "number" && Number.isFinite(ms) && ms > 0,
  );
  if (videoMs.length) {
    const total = videoMs.reduce((a, b) => a + b, 0);
    const minutes = clampMinutes(Math.round(total / 60_000));
    return {
      minutes,
      source: "video",
      label:
        videoMs.length === 1
          ? "From the attached video length"
          : `From the attached video lengths (${videoMs.length} halves)`,
    };
  }

  const tagged = input.lastTaggedMinute;
  if (typeof tagged === "number" && Number.isFinite(tagged) && tagged > 0) {
    return {
      minutes: clampMinutes(Math.ceil(tagged)),
      source: "tagging",
      label: "From the last tagged moment",
    };
  }

  return { minutes: fallback, source: "default", label: `Default length (${fallback} minutes)` };
}

function clampMinutes(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_MATCH_MINUTES;
  return Math.min(200, Math.max(1, Math.round(n)));
}
