import type { Result } from "../errors";
import type { LocalMediaFile } from "./desktop-shell";
import type { FrameClock, FrameRateSource, VideoStore, ViewZoom } from "../video/video-store";
import type { PeriodId, PlaybackScope } from "../video/periods";

export interface VideoClipInfo {
  readonly durationSeconds: number;
  readonly width: number;
  readonly height: number;
  readonly frameRate?: number;
}

export interface FrameRequest {
  /** Omit to capture the frame currently on screen without seeking. */
  readonly timeSeconds?: number;
  /** Optional downscale for fast previews or model input. */
  readonly maxWidth?: number;
}

export interface CapturedFrame {
  readonly timeSeconds: number;
  readonly frame: number;
  readonly width: number;
  readonly height: number;
  /** RGBA pixels, row-major. */
  readonly pixels: Uint8ClampedArray;
}

/**
 * Layer 2 — video engine. Owns playback state in `store` (outside React) and
 * guarantees frame-accurate positioning. Media is streamed from disk; the
 * engine never reads a whole file into memory.
 */
export interface VideoEngine {
  readonly id: string;
  readonly store: VideoStore;
  open(file: LocalMediaFile): Promise<Result<VideoClipInfo>>;
  /** Swap only the decoded preview; original file and canonical timeline remain unchanged. */
  switchSource(file: LocalMediaFile | null): Promise<Result<void>>;
  close(): void;
  play(): Promise<Result<void>>;
  pause(): void;
  togglePlay(): Promise<Result<void>>;
  /** Exact seek; resolves once the frame at that time is decoded. */
  seek(timeSeconds: number): Promise<Result<void>>;
  /** Non-blocking, coalesced seek for timeline dragging. */
  scrub(timeSeconds: number): void;
  /** Finish a drag with an exact seek and resume playback if it was running. */
  endScrub(): Promise<Result<void>>;
  seekFrame(frame: number): Promise<Result<number>>;
  stepFrames(count: number): Promise<Result<number>>;
  stepSeconds(seconds: number): Promise<Result<void>>;
  setRate(rate: number): void;
  /** Preview sound only (0–1); never changes the sound of an export. */
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  setFrameRate(fps: number, source: FrameRateSource): void;
  /** Holds the current frame instantly; resumes playback after `ms` if it was playing. */
  freeze(ms: number): void;
  unfreeze(): void;
  setZoom(zoom: ViewZoom): void;
  setPeriodMark(period: PeriodId, timeSeconds: number | null): void;
  selectScope(scope: PlaybackScope): Promise<Result<void>>;
  currentTime(): number;
  frameClock(): FrameClock;
  captureFrame(request?: FrameRequest): Promise<Result<CapturedFrame>>;
  /** Drawable source for compositing and export. */
  frameSource(): CanvasImageSource | null;
  /** Cumulative element/compositor counters; null when the browser cannot measure them. */
  playbackMetrics?(): { presented: number | null; total: number | null; dropped: number | null; decodeMs: number | null; width: number; height: number };
}

export interface MediaProbe {
  readonly durationSeconds: number;
  readonly frameRate: number;
  readonly width: number;
  readonly height: number;
  readonly videoCodec: string;
  readonly audioCodec: string | null;
  readonly keyframeIntervalSeconds: number | null;
}

export interface MediaProcessorStatus {
  readonly available: boolean;
  readonly version: string | null;
  readonly reason: string | null;
}

export interface ToolResult {
  /** Exit code; null when the tool was stopped. */
  readonly code: number | null;
  readonly stdout: string;
  /** Last part of the tool's own messages, for error reports. */
  readonly stderr: string;
}

/**
 * Future FFmpeg-backed work: exact frame rate probing, proxies for smooth
 * scrubbing on long-GOP files, clip cutting and burned-in video export.
 */
export interface MediaProcessor {
  readonly id: string;
  status(): Promise<MediaProcessorStatus>;
  probe(file: LocalMediaFile): Promise<Result<MediaProbe>>;
  makeProxy(file: LocalMediaFile, height: number): Promise<Result<LocalMediaFile>>;
  cutClip(file: LocalMediaFile, startSeconds: number, endSeconds: number): Promise<Result<LocalMediaFile>>;
  extractFrame(file: LocalMediaFile, frame: number, frameRate: number): Promise<Result<Uint8Array>>;
  /** Converts a cached WebM capture to a user-chosen H.264 MP4 with audio. */
  convertSequenceToMp4(cachePaths: string[], suggestedName: string, audioSources: { path: string; start: number; end: number }[], outputPath?: string): Promise<Result<string>>;
  /** Asks where one exported file should be saved; null when cancelled. */
  pickExportFile(suggestedName: string): Promise<Result<string | null>>;
  /** Asks where separate clip files should be written; null when cancelled. */
  pickExportFolder(): Promise<Result<string | null>>;
  convertWebmToMp4(cachePath: string, suggestedName: string): Promise<Result<string>>;
  /** Runs the bundled FFmpeg or ffprobe on this computer; `onLine` receives its progress output. */
  runTool(tool: "ffmpeg" | "ffprobe", args: readonly string[], onLine?: (line: string) => void): Promise<Result<ToolResult>>;
  /** Stops every running tool (cancel export). */
  stopTools(): Promise<void>;
}
