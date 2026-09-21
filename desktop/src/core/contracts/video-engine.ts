import type { Result } from "../errors";
import type { LocalMediaFile } from "./desktop-shell";

export interface VideoClipInfo {
  readonly durationSeconds: number;
  readonly width: number;
  readonly height: number;
  readonly frameRate?: number;
}

export interface FrameRequest {
  readonly timeSeconds: number;
  /** Optional downscale for fast previews or model input. */
  readonly maxWidth?: number;
}

export interface CapturedFrame {
  readonly timeSeconds: number;
  readonly width: number;
  readonly height: number;
  /** RGBA pixels, row-major. */
  readonly pixels: Uint8ClampedArray;
}

/** Layer 2 — video engine: loading, playback control, frame-accurate access. */
export interface VideoEngine {
  readonly id: string;
  open(file: LocalMediaFile): Promise<Result<VideoClipInfo>>;
  close(): void;
  play(): Promise<Result<void>>;
  pause(): void;
  seek(timeSeconds: number): Promise<Result<void>>;
  stepFrames(count: number): Promise<Result<number>>;
  currentTime(): number;
  captureFrame(request: FrameRequest): Promise<Result<CapturedFrame>>;
}

/** Future FFmpeg-backed work (transcode, clip cut, proxy generation). */
export interface MediaProcessor {
  readonly id: string;
  available(): boolean;
  makeProxy(file: LocalMediaFile, height: number): Promise<Result<LocalMediaFile>>;
  cutClip(
    file: LocalMediaFile,
    startSeconds: number,
    endSeconds: number,
  ): Promise<Result<LocalMediaFile>>;
}
