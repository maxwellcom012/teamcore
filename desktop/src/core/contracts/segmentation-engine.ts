import type { Result } from "../errors";
import type { CapturedFrame } from "./video-engine";

/**
 * Layer 4 — player segmentation / tracking.
 *
 * Deliberately provider-neutral. There is NO built-in fallback:
 * colour/grass keying is not an acceptable player-isolation method, and a
 * fake mask is worse than an honest "unavailable" state. Until a real
 * instance-segmentation service (local GPU or remote) is configured, the
 * engine reports unavailable and the UI offers manual masks instead.
 */
export interface PlayerInstanceMask {
  readonly trackingId: string;
  readonly confidence: number;
  readonly bbox: { x: number; y: number; width: number; height: number };
  /** Single-channel alpha mask, width*height bytes, 0..255. */
  readonly alpha: Uint8Array;
  readonly width: number;
  readonly height: number;
  readonly source: "detector" | "propagated" | "manual";
}

export interface SegmentationResult {
  readonly timeSeconds: number;
  readonly instances: readonly PlayerInstanceMask[];
  readonly modelId: string;
  readonly computeMs: number;
}

export type SegmentationQuality = "performance" | "balanced" | "high";

export interface SegmentationAvailability {
  readonly available: boolean;
  /** Plain-language reason shown to the analyst when unavailable. */
  readonly reason?: string;
  readonly runtime?: "local-gpu" | "local-cpu" | "remote";
  readonly modelId?: string;
}

export interface SegmentationEngine {
  readonly id: string;
  availability(): Promise<SegmentationAvailability>;
  segmentFrame(
    frame: CapturedFrame,
    options: { quality: SegmentationQuality; signal?: AbortSignal },
  ): Promise<Result<SegmentationResult>>;
  /** Propagate known masks to a neighbouring frame (tracking between keyframes). */
  track(
    previous: SegmentationResult,
    frame: CapturedFrame,
    options?: { signal?: AbortSignal },
  ): Promise<Result<SegmentationResult>>;
}

/** Manual mask authoring — always available, the mandatory fallback. */
export interface ManualMaskEngine {
  readonly id: string;
  fromPolygon(
    points: readonly { x: number; y: number }[],
    size: { width: number; height: number },
    options?: { feather?: number; expand?: number },
  ): Result<PlayerInstanceMask>;
}
