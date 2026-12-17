import type { Result } from "../errors";
/** A still/video composite request: output size in pixels and the frame time. */
export interface CompositeRequest {
  readonly timeSeconds: number;
  readonly size: { width: number; height: number };
}

export type ExportQuality = "720p" | "1080p";

export interface ExportVideoRequest extends CompositeRequest {
  readonly startTime: number;
  readonly endTime: number;
  readonly quality: ExportQuality;
}

export interface ExportedArtifact {
  readonly kind: "image" | "video";
  readonly path?: string;
  readonly bytes?: Uint8Array;
  readonly mimeType: string;
}

/**
 * Layer 6 — export engine. Stills use the exact viewer composite so player
 * occlusion is preserved. Video export requires the media processor (FFmpeg)
 * and reports unavailable until that is wired up.
 */
export interface ExportEngine {
  readonly id: string;
  exportStill(request: CompositeRequest): Promise<Result<ExportedArtifact>>;
  videoExportAvailable(): boolean;
  exportVideo(
    request: ExportVideoRequest,
  ): Promise<Result<ExportedArtifact>>;
}

export interface BackgroundJob {
  readonly id: string;
  readonly kind: "segmentation" | "export" | "proxy";
  readonly progress: number;
  readonly state: "queued" | "running" | "done" | "failed";
  readonly message?: string;
}

/** Background processing queue shared by long-running engines. */
export interface JobQueue {
  submit(job: Omit<BackgroundJob, "progress" | "state">): BackgroundJob;
  update(id: string, patch: Partial<BackgroundJob>): void;
  list(): readonly BackgroundJob[];
}
