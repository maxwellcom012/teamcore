import { fail, ok, StudioError, type Result } from "../../core/errors";
import type {
  BackgroundJob,
  CompositeRequest,
  ExportEngine,
  ExportedArtifact,
  JobQueue,
  TelestrationEngine,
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
 * Stills are composited with the same engine the viewer uses, so exported
 * frames keep player occlusion exactly as seen on screen.
 */
export function createStillExportEngine(
  telestration: TelestrationEngine,
  getVideoFrameSource: () => CanvasImageSource | null,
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
      const drawn = telestration.draw(ctx, request);
      if (!drawn.ok) return fail(drawn.error);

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
      return false;
    },
    async exportVideo(): Promise<Result<ExportedArtifact>> {
      return fail(
        new StudioError(
          "export",
          "Video export requires FFmpeg",
          "Video export is not available yet. Export a still image for now.",
        ),
      );
    },
  };
}
