import { fail, ok, StudioError, type Result } from "../../core/errors";
import type {
  BackgroundJob,
  CompositeRequest,
  ExportEngine,
  ExportedArtifact,
  ExportVideoRequest,
  JobQueue,
} from "../../core/contracts";

export function createJobQueue(): JobQueue {
  const jobs = new Map<string, BackgroundJob>();
  return {
    submit(job) {
      const created: BackgroundJob = { ...job, progress: 0, state: "queued" };
      jobs.set(created.id, created);
      return created;
    },
    update(id, patch) {
      const existing = jobs.get(id);
      if (existing) jobs.set(id, { ...existing, ...patch });
    },
    list() {
      return [...jobs.values()];
    },
  };
}

/**
 * Stills are the video frame plus the same annotation layers the viewer shows.
 */
export function createStillExportEngine(
  getVideoFrameSource: () => CanvasImageSource | null,
  /** Annotation layers already composited in order (ground → players → above → screen). */
  getOverlay: (size: { width: number; height: number }) => CanvasImageSource | null,
  videoExporter?: (request: ExportVideoRequest) => Promise<Result<ExportedArtifact>>,
): ExportEngine {
  return {
    id: "still-export",
    async exportStill(request: CompositeRequest): Promise<Result<ExportedArtifact>> {
      const canvas = document.createElement("canvas");
      canvas.width = request.size.width;
      canvas.height = request.size.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        return fail(new StudioError("export", "No 2D context", "The image could not be created."));
      }
      const source = getVideoFrameSource();
      if (source) ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      const overlay = getOverlay(request.size);
      if (overlay) ctx.drawImage(overlay, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((value) => resolve(value), "image/png"),
      );
      if (!blob) {
        return fail(new StudioError("export", "toBlob failed", "The image could not be created."));
      }
      return ok({
        kind: "image",
        mimeType: "image/png",
        bytes: new Uint8Array(await blob.arrayBuffer()),
      });
    },
    videoExportAvailable() {
      return Boolean(videoExporter);
    },
    async exportVideo(request): Promise<Result<ExportedArtifact>> {
      if (!videoExporter) {
        return fail(new StudioError("export", "No video exporter", "Video export is unavailable."));
      }
      return videoExporter(request);
    },
  };
}
