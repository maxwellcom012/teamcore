import type { Result } from "../errors";
import type { CapturedFrame } from "./video-engine";
import type { FrameClock } from "../video/video-store";

/**
 * Where heavy per-frame work (segmentation, tracking, detection) can run.
 * Nothing here pretends a backend exists: each reports its own availability.
 */
export type ComputeBackendKind = "cpu" | "webgpu" | "cuda" | "metal" | "directml" | "remote";

export interface ComputeBackend {
  readonly kind: ComputeBackendKind;
  readonly label: string;
  available(): Promise<boolean>;
}

/** Receives frames from the video engine (e.g. a local AI model or a Python service). */
export interface FrameConsumer {
  readonly id: string;
  consume(frame: CapturedFrame, clock: FrameClock): Promise<void>;
}

/** A model that turns one frame into a typed result. */
export interface InferenceProvider<TOutput> {
  readonly id: string;
  readonly backend: ComputeBackendKind;
  run(frame: CapturedFrame): Promise<Result<TOutput>>;
}

export interface FrameTapOptions {
  /** Downscale before handing frames to the consumer. */
  readonly maxWidth?: number;
  /** Only every Nth frame (1 = every frame). */
  readonly everyNFrames?: number;
}
