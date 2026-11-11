// "Play full sequence" — one clip from the first to the last timed event of a
// sequence, padded 3 s before / 2 s after and clamped to the video by the
// existing clip resolver. Stored timestamps are never modified.

import { useCallback, useMemo } from "react";
import { useClipPlayer } from "@/components/matches/maps/video/clip-player-provider";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import {
  FULL_SEQUENCE_POST_ROLL_MS,
  FULL_SEQUENCE_PRE_ROLL_MS,
  fullSequenceClipWindow,
} from "@/lib/sequences";

/** Attached to the anchor event when a whole sequence is played, so the
 *  player can save exactly that situation (not just its first action). */
export interface SequenceClipContext {
  label: string;
}

export function useFullSequenceClip(events: readonly OverlayEvent[], label?: string) {
  const { openClip, clipStatus } = useClipPlayer();
  const window = useMemo(
    () => fullSequenceClipWindow(events as unknown as Parameters<typeof fullSequenceClipWindow>[0]),
    [events],
  );
  const anchor = useMemo(
    () =>
      window.status === "ready"
        ? (events.find((e) => typeof e.video_start_ms === "number" && clipStatus(e) === "ready") ??
          null)
        : null,
    [events, window, clipStatus],
  );
  const available = window.status === "ready" && anchor != null;
  const title = available
    ? "Play the whole sequence as one clip (3 s before, 2 s after)"
    : window.status === "mixed-sources"
      ? "This sequence spans two video files — play events individually"
      : window.status === "no-timing"
        ? "No event in this sequence has a video timestamp"
        : "No video source is available for this sequence";

  const play = useCallback(() => {
    if (window.status !== "ready" || !anchor) return;
    openClip(
      {
        ...anchor,
        video_start_ms: window.startMs,
        video_end_ms: window.endMs,
        __sequence: { label: label ?? "Full sequence" } satisfies SequenceClipContext,
      } as OverlayEvent,
      { preRollMs: FULL_SEQUENCE_PRE_ROLL_MS, postRollMs: FULL_SEQUENCE_POST_ROLL_MS },
    );
  }, [window, anchor, openClip, label]);

  return { available, title, play };
}
