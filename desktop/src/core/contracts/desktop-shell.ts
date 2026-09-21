import type { Result } from "../errors";

export interface LocalMediaFile {
  /** Absolute path on the analyst's machine. */
  readonly path: string;
  readonly name: string;
  /** URL the video element can load (Tauri asset URL or blob URL in the browser). */
  readonly sourceUrl: string;
  readonly sizeBytes?: number;
}

export interface ShellCapabilities {
  readonly nativeShell: boolean;
  readonly localFileAccess: boolean;
  readonly gpuAcceleration: boolean;
  readonly backgroundProcessing: boolean;
  readonly ffmpeg: boolean;
}

/** Layer 1 — desktop shell: window, filesystem, native capabilities. */
export interface DesktopShell {
  readonly id: string;
  capabilities(): ShellCapabilities;
  pickVideoFile(): Promise<Result<LocalMediaFile | null>>;
  /** Directory used for local caches (frames, masks, exports). */
  cacheDirectory(): Promise<Result<string>>;
  writeBinary(relativePath: string, data: Uint8Array): Promise<Result<string>>;
}
