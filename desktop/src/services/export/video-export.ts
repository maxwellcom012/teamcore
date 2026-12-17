import { fail, ok, StudioError, type Result } from "../../core/errors";
import type {
  ExportVideoRequest,
  ExportedArtifact,
  ExportQuality,
  VideoEngine,
} from "../../core/contracts";

export const EXPORT_FRAME_RATE = 60;

export function exportDimensions(quality: ExportQuality): { width: number; height: number } {
  return quality === "1080p" ? { width: 1920, height: 1080 } : { width: 1280, height: 720 };
}

export function exportRangeError(startTime: number, endTime: number, duration: number): string | null {
  if (!Number.isFinite(startTime) || !Number.isFinite(endTime)) return "Enter valid export times.";
  if (startTime < 0 || endTime > duration + 0.001) return "The export range is outside this video.";
  if (endTime - startTime < 1 / EXPORT_FRAME_RATE) return "The export must contain at least one frame.";
  return null;
}


export function sameCaptureSource(expected: string, actual: string): boolean { return expected === actual; }
export function exportFrameCount(start: number, end: number): number { return Math.ceil((end - start) * EXPORT_FRAME_RATE); }
export function fitExportFrame(sourceWidth: number, sourceHeight: number, width: number, height: number) {
  const scale = Math.min(width / sourceWidth, height / sourceHeight);
  const w = sourceWidth * scale, h = sourceHeight * scale;
  return { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h };
}

/** Frame-by-frame video rendering. FFmpeg joins the original trimmed audio natively afterwards. */
export async function captureAnnotatedVideo(
  engine: VideoEngine,
  video: HTMLVideoElement,
  getOverlay: (size: { width: number; height: number }) => CanvasImageSource | null,
  request: ExportVideoRequest,
  onProgress: (progress: number) => void,
): Promise<Result<ExportedArtifact>> {
  const rangeError = exportRangeError(request.startTime, request.endTime, engine.store.get().durationSeconds);
  if (rangeError) return fail(new StudioError("export", rangeError, rangeError));
  const sourceIdentity = video.src;
  const previousTime = video.currentTime;
  const previousRate = video.playbackRate;
  let cancel: (() => Promise<void>) | undefined;
  try {
    const { canEncodeVideo, BufferTarget, Output, Mp4OutputFormat, WebMOutputFormat, CanvasSource } = await import("mediabunny");
    engine.pause();
    const canvas = document.createElement("canvas");
    canvas.width = request.size.width; canvas.height = request.size.height;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("The video canvas could not be created.");
    const bitrate = request.quality === "1080p" ? 24_000_000 : 14_000_000;
    const useMp4 = await canEncodeVideo("avc", { width: canvas.width, height: canvas.height, bitrate });
    if (!useMp4 && !await canEncodeVideo("vp9", { width: canvas.width, height: canvas.height, bitrate })) throw new Error("This device has no compatible video encoder.");
    const target = new BufferTarget();
    const output = new Output({ target, format: useMp4 ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat() });
    const source = new CanvasSource(canvas, { codec: useMp4 ? "avc" : "vp9", bitrate });
    output.addVideoTrack(source, { frameRate: EXPORT_FRAME_RATE });
    cancel = () => output.cancel();
    await output.start();
    const fit = fitExportFrame(video.videoWidth, video.videoHeight, canvas.width, canvas.height);
    const frames = exportFrameCount(request.startTime, request.endTime);
    for (let frame = 0; frame < frames; frame++) {
      if (!sameCaptureSource(sourceIdentity, video.src)) throw new Error("The source changed during export; no completed video was created.");
      const time = request.startTime + frame / EXPORT_FRAME_RATE;
      if (Math.abs(video.currentTime - time) > 0.00001) {
        const sought = await engine.seek(time);
        if (!sought.ok) throw sought.error;
      }
      context.fillStyle = "#05090c"; context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(video, fit.x, fit.y, fit.width, fit.height);
      // React annotation/foreground effects settle before the shared canvas is captured.
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      const overlay = getOverlay({ width: fit.width, height: fit.height });
      if (overlay) context.drawImage(overlay, fit.x, fit.y, fit.width, fit.height);
      await source.add(frame / EXPORT_FRAME_RATE, Math.min(1 / EXPORT_FRAME_RATE, request.endTime - time));
      onProgress((frame + 1) / frames * 0.88);
    }
    await output.finalize(); cancel = undefined;
    if (!target.buffer?.byteLength) throw new Error("The encoder produced no video data.");
    return ok({ kind: "video", mimeType: useMp4 ? "video/mp4" : "video/webm", bytes: new Uint8Array(target.buffer) });
  } catch (cause) {
    return fail(new StudioError("export", String(cause), `Video rendering failed. ${cause instanceof Error ? cause.message : String(cause)}`, cause));
  } finally {
    if (cancel) await cancel().catch(() => undefined);
    engine.pause(); engine.setRate(previousRate);
    if (sameCaptureSource(sourceIdentity, video.src)) await engine.seek(previousTime);
  }
}
