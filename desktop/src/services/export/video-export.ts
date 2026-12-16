import { fail, ok, StudioError, type Result } from "../../core/errors";
import type {
  CompositeRequest,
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

function audioTrack(video: HTMLVideoElement): { track: MediaStreamTrack | null; cleanup: () => void } {
  try {
    let graph = audioGraphs.get(video);
    if (!graph) {
      const context = new AudioContext();
      const source = context.createMediaElementSource(video);
      source.connect(context.destination);
      graph = { context, source };
      audioGraphs.set(video, graph);
    }
    void graph.context.resume();
    const destination = graph.context.createMediaStreamDestination();
    graph.source.connect(destination);
    return {
      track: destination.stream.getAudioTracks()[0] ?? null,
      cleanup: () => {
        graph?.source.disconnect(destination);
        for (const track of destination.stream.getTracks()) track.stop();
      },
    };
  } catch {
    // Silent videos and restricted audio devices still export their picture.
    return { track: null, cleanup: () => undefined };
  }
}

function recorderMimeType(): string {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

/** Captures the exact viewer composite, including chroma-keyed ground layers. */
export async function captureAnnotatedVideo(
  engine: VideoEngine,
  video: HTMLVideoElement,
  getOverlay: (size: { width: number; height: number }) => CanvasImageSource | null,
  request: CompositeRequest,
  onProgress: (progress: number) => void,
): Promise<Result<ExportedArtifact>> {
  const rangeError = exportRangeError(request.startTime, request.endTime, engine.store.get().durationSeconds);
  if (rangeError) return fail(new StudioError("export", rangeError, rangeError));
  if (typeof MediaRecorder === "undefined") {
    return fail(new StudioError("export", "MediaRecorder unavailable", "This device cannot capture annotated video."));
  }

  const previousTime = video.currentTime;
  const previousRate = video.playbackRate;
  engine.pause();
  const seeked = await engine.seek(request.startTime);
  if (!seeked.ok) return fail(seeked.error);
  engine.setRate(1);
  video.playbackRate = 1;

  const canvas = document.createElement("canvas");
  canvas.width = request.size.width;
  canvas.height = request.size.height;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) return fail(new StudioError("export", "No 2D context", "The video canvas could not be created."));
  context.fillStyle = "#000";
  context.fillRect(0, 0, canvas.width, canvas.height);

  const stream = canvas.captureStream(EXPORT_FRAME_RATE);
  const audio = audioTrack(video);
  if (audio.track) stream.addTrack(audio.track);
  const mimeType = recorderMimeType();
  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType: mimeType || undefined,
    videoBitsPerSecond: request.quality === "1080p" ? 24_000_000 : 14_000_000,
    audioBitsPerSecond: 192_000,
  });
  recorder.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data);
  };

  let animationFrame = 0;
  let stopped = false;
  const duration = request.endTime - request.startTime;
  const draw = () => {
    if (stopped) return;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const overlay = getOverlay(request.size);
    if (overlay) context.drawImage(overlay, 0, 0, canvas.width, canvas.height);
    onProgress(Math.min(0.85, Math.max(0, (video.currentTime - request.startTime) / duration) * 0.85));
    if (video.currentTime >= request.endTime - 1 / EXPORT_FRAME_RATE || video.ended) {
      stopped = true;
      video.pause();
      if (recorder.state !== "inactive") recorder.stop();
      return;
    }
    animationFrame = requestAnimationFrame(draw);
  };

  try {
    const completed = new Promise<void>((resolve, reject) => {
      recorder.onstop = () => resolve();
      recorder.onerror = () => reject(new Error("The device video recorder failed."));
    });
    recorder.start(1000);
    draw();
    await video.play();
    await completed;
    const blob = new Blob(chunks, { type: mimeType || "video/webm" });
    if (!blob.size) throw new Error("The recorder produced an empty file.");
    onProgress(0.88);
    return ok({
      kind: "video",
      mimeType: "video/webm",
      bytes: new Uint8Array(await blob.arrayBuffer()),
    });
  } catch (cause) {
    return fail(new StudioError(
      "export",
      cause instanceof Error ? cause.message : String(cause),
      "The annotated video could not be captured. Keep the app visible and try a shorter range.",
      cause,
    ));
  } finally {
    stopped = true;
    cancelAnimationFrame(animationFrame);
    if (recorder.state !== "inactive") recorder.stop();
    for (const track of stream.getTracks()) track.stop();
    audio.cleanup();
    engine.pause();
    engine.setRate(previousRate);
    await engine.seek(previousTime);
  }
}
