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

interface AudioGraph {
  readonly context: AudioContext;
  readonly source: MediaElementAudioSourceNode;
}
const audioGraphs = new WeakMap<HTMLVideoElement, AudioGraph>();

async function audioTrack(video: HTMLVideoElement): Promise<{ track: MediaStreamTrack | null; cleanup: () => void }> {
  try {
    let graph = audioGraphs.get(video);
    if (!graph) {
      const context = new AudioContext();
      const source = context.createMediaElementSource(video);
      source.connect(context.destination);
      graph = { context, source };
      audioGraphs.set(video, graph);
    }
    await graph.context.resume();
    const destination = graph.context.createMediaStreamDestination();
    graph.source.connect(destination);
    return {
      track: destination.stream.getAudioTracks()[0] ?? null,
      cleanup: () => {
        graph?.source.disconnect(destination);
        for (const track of destination.stream.getTracks()) track.stop();
      },
    };
  } catch (cause) {
    throw new Error(`Audio capture could not start: ${String(cause)}`);
  }
}

export function recorderMimeType(supported = (mime: string) => MediaRecorder.isTypeSupported(mime)): string {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4",
  ];
  return candidates.find((type) => supported(type)) ?? "";
}

export function sameCaptureSource(expected: string, actual: string): boolean { return expected === actual; }

export function fitExportFrame(sourceWidth: number, sourceHeight: number, width: number, height: number) {
  const scale = Math.min(width / sourceWidth, height / sourceHeight);
  const w = sourceWidth * scale;
  const h = sourceHeight * scale;
  return { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h };
}

/** Real-time capture; failures and excessive buffering stop rather than silently losing media. */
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
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let audio: Awaited<ReturnType<typeof audioTrack>> | null = null;
  let animationFrame = 0;
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  try {
    if (typeof MediaRecorder === "undefined") throw new Error("This device cannot capture annotated video.");
    engine.pause();
    const seeked = await engine.seek(request.startTime);
    if (!seeked.ok) throw seeked.error;
    engine.setRate(1);
    const canvas = document.createElement("canvas");
    canvas.width = request.size.width;
    canvas.height = request.size.height;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("The video canvas could not be created.");
    const fit = fitExportFrame(video.videoWidth, video.videoHeight, canvas.width, canvas.height);
    stream = canvas.captureStream(EXPORT_FRAME_RATE);
    audio = await audioTrack(video);
    if (audio.track) stream.addTrack(audio.track);
    const mimeType = recorderMimeType();
    if (!mimeType) throw new Error("This WebView cannot record video. No file was created.");
    const chunks: Blob[] = [];
    recorder = new MediaRecorder(stream, { mimeType,
      videoBitsPerSecond: request.quality === "1080p" ? 24_000_000 : 14_000_000, audioBitsPerSecond: 192_000 });
    let bufferedBytes = 0;
    let rejectCapture: (error: Error) => void = () => undefined;
    const completed = new Promise<void>((resolve, reject) => {
      rejectCapture = reject;
      recorder!.onstop = () => resolve();
      recorder!.onerror = () => reject(new Error("The device video recorder failed."));
    });
    recorder.ondataavailable = (event) => {
      if (event.data.size) { chunks.push(event.data); bufferedBytes += event.data.size; }
      if (bufferedBytes > 512 * 1024 * 1024) rejectCapture(new Error("This capture exceeded the memory limit. Use shorter clips."));
    };
    watchdog = setTimeout(() => rejectCapture(new Error("Capture stalled. Keep the window visible and try again.")), (request.endTime - request.startTime) * 2000 + 30000);
    const draw = () => {
      if (stopped) return;
      try {
        if (!sameCaptureSource(sourceIdentity, video.src)) throw new Error("The video source changed during capture. No finished video was created.");
        context.fillStyle = "#05090c";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(video, fit.x, fit.y, fit.width, fit.height);
        const overlay = getOverlay({ width: fit.width, height: fit.height });
        if (overlay) context.drawImage(overlay, fit.x, fit.y, fit.width, fit.height);
        onProgress(Math.min(0.85, Math.max(0, (video.currentTime - request.startTime) / (request.endTime - request.startTime)) * 0.85));
        if (video.currentTime >= request.endTime - 1 / EXPORT_FRAME_RATE || video.ended) {
          stopped = true;
          video.pause();
          if (recorder!.state !== "inactive") recorder!.stop();
          return;
        }
        animationFrame = requestAnimationFrame(draw);
      } catch (cause) { rejectCapture(new Error(String(cause))); }
    };
    recorder.start(1000);
    await video.play();
    draw();
    await completed;
    const blob = new Blob(chunks, { type: mimeType });
    if (!blob.size) throw new Error("The recorder produced an empty file.");
    onProgress(0.88);
    return ok({ kind: "video", mimeType, bytes: new Uint8Array(await blob.arrayBuffer()) });
  } catch (cause) {
    return fail(new StudioError("export", String(cause), `Video capture failed. ${cause instanceof Error ? cause.message : String(cause)}`, cause));
  } finally {
    stopped = true;
    clearTimeout(watchdog);
    cancelAnimationFrame(animationFrame);
    if (recorder && recorder.state !== "inactive") recorder.stop();
    for (const track of stream?.getTracks() ?? []) track.stop();
    audio?.cleanup();
    engine.pause();
    engine.setRate(previousRate);
    await engine.seek(previousTime);
  }
}
