import { attempt, fail, ok, StudioError, type Result } from "../../core/errors";
import type {
  CapturedFrame,
  FrameRequest,
  LocalMediaFile,
  VideoClipInfo,
  VideoEngine,
} from "../../core/contracts";
import type { Logger } from "../../core/logger";

const DEFAULT_FRAME_RATE = 25;

/**
 * Video engine backed by a single HTMLVideoElement. Frame capture goes through
 * a canvas so the same pixels feed the renderer, the segmentation service and
 * the export engine.
 */
export function createElementVideoEngine(
  video: HTMLVideoElement,
  logger: Logger,
  options: { frameRate?: number } = {},
): VideoEngine {
  const log = logger.child("video");
  const frameRate = options.frameRate ?? DEFAULT_FRAME_RATE;
  let canvas: HTMLCanvasElement | null = null;

  const waitFor = (event: "loadedmetadata" | "seeked") =>
    new Promise<void>((resolve, reject) => {
      const done = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error(`Video ${event} failed`));
      };
      const cleanup = () => {
        video.removeEventListener(event, done);
        video.removeEventListener("error", onError);
      };
      video.addEventListener(event, done, { once: true });
      video.addEventListener("error", onError, { once: true });
    });

  return {
    id: "element-video-engine",
    open(file: LocalMediaFile) {
      return attempt("video", "This video could not be opened.", async () => {
        video.src = file.sourceUrl;
        video.load();
        await waitFor("loadedmetadata");
        const info: VideoClipInfo = {
          durationSeconds: video.duration,
          width: video.videoWidth,
          height: video.videoHeight,
          frameRate,
        };
        log.info("Opened clip", { name: file.name, ...info });
        return info;
      });
    },
    close() {
      video.pause();
      video.removeAttribute("src");
      video.load();
    },
    play() {
      return attempt("video", "Playback could not start.", async () => {
        await video.play();
      });
    },
    pause() {
      video.pause();
    },
    seek(timeSeconds) {
      return attempt("video", "The video could not move to that moment.", async () => {
        const clamped = Math.max(0, Math.min(timeSeconds, video.duration || timeSeconds));
        video.currentTime = clamped;
        await waitFor("seeked");
      });
    },
    async stepFrames(count) {
      const target = video.currentTime + count / frameRate;
      const result = await this.seek(target);
      return result.ok ? ok(video.currentTime) : fail(result.error);
    },
    currentTime() {
      return video.currentTime;
    },
    async captureFrame(request: FrameRequest): Promise<Result<CapturedFrame>> {
      if (!video.videoWidth || !video.videoHeight) {
        return fail(
          new StudioError("video", "No video dimensions", "Open a video before capturing a frame."),
        );
      }
      const seeked = await this.seek(request.timeSeconds);
      if (!seeked.ok) return fail(seeked.error);

      const scale = request.maxWidth ? Math.min(1, request.maxWidth / video.videoWidth) : 1;
      const width = Math.max(1, Math.round(video.videoWidth * scale));
      const height = Math.max(1, Math.round(video.videoHeight * scale));

      canvas ??= document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) {
        return fail(new StudioError("video", "No 2D context", "The frame could not be read."));
      }
      ctx.drawImage(video, 0, 0, width, height);
      const data = ctx.getImageData(0, 0, width, height);
      return ok({ timeSeconds: video.currentTime, width, height, pixels: data.data });
    },
  };
}
