import type { Result } from "../errors";

export interface LocalMediaFile {
  /** Absolute path on the analyst's machine. */
  readonly path: string;
  readonly name: string;
  /** URL the video element can load (Tauri asset URL or blob URL in the browser). */
  readonly sourceUrl: string;
  readonly sizeBytes?: number;
  /** Last modified time (ms since epoch) — part of the cache key. */
  readonly modifiedAt?: number;
}

export interface ShellCapabilities {
  readonly nativeShell: boolean;
  readonly localFileAccess: boolean;
  readonly gpuAcceleration: boolean;
  readonly backgroundProcessing: boolean;
  readonly ffmpeg: boolean;
}

export interface FileDropEvent {
  readonly type: "over" | "leave" | "drop";
  /** Only on drop: the video files among what was dropped. */
  readonly files: readonly LocalMediaFile[];
  /** Only on drop: how many dropped files were not videos. */
  readonly skipped: number;
}

/** Layer 1 — desktop shell: window, filesystem, native capabilities. */
export interface DesktopShell {
  readonly id: string;
  capabilities(): ShellCapabilities;
  pickVideoFiles?(): Promise<Result<readonly LocalMediaFile[]>>;
  pickVideoFile(): Promise<Result<LocalMediaFile | null>>;
  /** Directory used for local caches (frames, masks, exports). */
  cacheDirectory(): Promise<Result<string>>;
  writeBinary(relativePath: string, data: Uint8Array): Promise<Result<string>>;
  /** Small text files in the app cache (indexes, settings). `null` when missing. */
  readText(relativePath: string): Promise<Result<string | null>>;
  writeText(relativePath: string, text: string): Promise<Result<string>>;
  /** Re-open a file that was opened before (native shell only). */
  openPath(path: string): Promise<Result<LocalMediaFile>>;
  canReopenByPath(): boolean;
  /** Video files dragged from the computer onto the window. Returns the function that stops listening. */
  onFileDrop?(handler: (event: FileDropEvent) => void): Promise<() => void>;
  /** Whole-window full screen (native) or element full screen (browser). */
  setFullscreen(element: HTMLElement | null, on: boolean): Promise<Result<void>>;
}
