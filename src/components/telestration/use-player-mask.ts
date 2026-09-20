// React binding for the player-mask pipeline.
//
// Keeps one controller per mounted editor, asks for a new mask when the visible
// frame changes, and slows down while the video is playing so playback always
// wins over analysis.

import { useEffect, useMemo, useRef, useState } from "react";
import { PlayerMaskController, type MaskState } from "@/lib/telestration/mask-controller";
import type { SegmentationQuality } from "@/lib/telestration/segmentation";

const IDLE: MaskState = { canvas: null, confidence: 0, busy: false, unreadable: false };

export function usePlayerMask(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  enabled: boolean,
  quality: SegmentationQuality,
) {
  const controller = useMemo(() => new PlayerMaskController(quality), []);
  const [state, setState] = useState<MaskState>(IDLE);
  const rafRef = useRef<number | null>(null);

  useEffect(() => () => controller.dispose(), [controller]);
  useEffect(() => controller.subscribe(setState), [controller]);
  useEffect(() => controller.setQuality(quality), [controller, quality]);

  useEffect(() => {
    const video = videoRef.current;
    if (!enabled || !video) {
      controller.clear();
      return;
    }
    const ask = () => controller.request(video);
    ask();

    // While playing, refresh a few times a second: enough for the drawing to
    // track the players without competing with decoding for the main thread.
    let last = 0;
    const loop = (now: number) => {
      rafRef.current = requestAnimationFrame(loop);
      if (video.paused) return;
      if (now - last < 160) return;
      last = now;
      controller.request(video);
    };
    rafRef.current = requestAnimationFrame(loop);

    const events = ["seeked", "pause", "loadeddata"] as const;
    for (const name of events) video.addEventListener(name, ask);
    return () => {
      for (const name of events) video.removeEventListener(name, ask);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [controller, enabled, videoRef]);

  return {
    mask: enabled ? state.canvas : null,
    confidence: state.confidence,
    busy: state.busy,
    unreadable: state.unreadable,
    /** True when the mask exists but should not be trusted for occlusion. */
    unreliable: enabled && !!state.canvas && state.confidence < 0.5,
  };
}
