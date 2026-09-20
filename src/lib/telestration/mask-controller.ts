// Browser side of the player-mask pipeline.
//
// Owns the Web Worker, reads video frames at the requested quality, caches the
// resulting mask per frame timestamp, and hands back a canvas whose alpha is
// the person silhouette. The renderer removes that silhouette from ground
// drawings, which is what makes players stay in front of them.

import {
  QUALITY_WIDTH,
  segmentForeground,
  type SegmentationQuality,
} from "./segmentation";

export interface MaskState {
  /** Canvas the size of the sampled frame; alpha = person. */
  canvas: HTMLCanvasElement | null;
  confidence: number;
  /** True while a frame is being analysed. */
  busy: boolean;
  /** Set when the frame could not be read at all (cross-origin video). */
  unreadable: boolean;
}

const EMPTY: MaskState = { canvas: null, confidence: 0, busy: false, unreadable: false };

/** Rounds a video time to a frame slot so nearby requests reuse one mask. */
function slotOf(timeMs: number, quality: SegmentationQuality): number {
  const step = quality === "performance" ? 200 : quality === "balanced" ? 120 : 40;
  return Math.round(timeMs / step);
}

export class PlayerMaskController {
  private worker: Worker | null = null;
  private frame: HTMLCanvasElement | null = null;
  private cache = new Map<number, { canvas: HTMLCanvasElement; confidence: number }>();
  private pending = new Map<number, number>();
  private seq = 0;
  private listeners = new Set<(state: MaskState) => void>();
  private state: MaskState = EMPTY;

  constructor(private quality: SegmentationQuality = "balanced") {}

  subscribe(listener: (state: MaskState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  setQuality(quality: SegmentationQuality) {
    if (quality === this.quality) return;
    this.quality = quality;
    this.cache.clear();
    this.emit({ ...this.state, canvas: null, confidence: 0 });
  }

  /** Requests (or reuses) the mask for whatever frame the video shows now. */
  request(video: HTMLVideoElement) {
    const slot = slotOf((video.currentTime || 0) * 1000, this.quality);
    const cached = this.cache.get(slot);
    if (cached) {
      this.emit({ canvas: cached.canvas, confidence: cached.confidence, busy: false, unreadable: false });
      return;
    }
    if (this.pending.has(slot)) return;

    const pixels = this.readFrame(video);
    if (!pixels) {
      this.emit({ canvas: null, confidence: 0, busy: false, unreadable: true });
      return;
    }
    const { data, width, height } = pixels;
    const id = ++this.seq;
    this.pending.set(slot, id);
    this.emit({ ...this.state, busy: true, unreadable: false });

    const worker = this.ensureWorker();
    if (worker) {
      const copy = new Uint8ClampedArray(data);
      worker.postMessage(
        {
          id,
          width,
          height,
          quality: this.quality,
          sensitivity: 1,
          buffer: copy.buffer,
        },
        [copy.buffer],
      );
      const handler = (event: MessageEvent) => {
        const payload = event.data as {
          id: number;
          width: number;
          height: number;
          confidence: number;
          alpha: ArrayBuffer;
        };
        if (payload.id !== id) return;
        worker.removeEventListener("message", handler);
        this.pending.delete(slot);
        this.store(slot, new Uint8ClampedArray(payload.alpha), payload.width, payload.height, payload.confidence);
      };
      worker.addEventListener("message", handler);
      return;
    }

    // No worker available (older browser, test environment): do the work here.
    const result = segmentForeground(data, width, height, { quality: this.quality });
    this.pending.delete(slot);
    this.store(slot, result.alpha, result.width, result.height, result.confidence);
  }

  clear() {
    this.cache.clear();
    this.emit(EMPTY);
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
    this.listeners.clear();
    this.cache.clear();
  }

  private ensureWorker(): Worker | null {
    if (this.worker) return this.worker;
    if (typeof Worker === "undefined") return null;
    try {
      this.worker = new Worker(new URL("../../workers/segmentation.worker.ts", import.meta.url), {
        type: "module",
      });
      return this.worker;
    } catch {
      return null;
    }
  }

  private readFrame(video: HTMLVideoElement) {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return null;
    const width = Math.min(QUALITY_WIDTH[this.quality], vw);
    const height = Math.max(1, Math.round((vh / vw) * width));
    const canvas = this.frame ?? document.createElement("canvas");
    this.frame = canvas;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    try {
      ctx.drawImage(video, 0, 0, width, height);
      return { data: ctx.getImageData(0, 0, width, height).data, width, height };
    } catch {
      return null;
    }
  }

  private store(
    slot: number,
    alpha: Uint8ClampedArray,
    width: number,
    height: number,
    confidence: number,
  ) {
    const canvas = alphaToCanvas(alpha, width, height);
    if (canvas) {
      this.cache.set(slot, { canvas, confidence });
      // A handful of frames is plenty: an analyst works around one moment.
      if (this.cache.size > 24) {
        const oldest = this.cache.keys().next().value;
        if (oldest !== undefined) this.cache.delete(oldest);
      }
    }
    this.emit({ canvas, confidence, busy: this.pending.size > 0, unreadable: false });
  }

  private emit(state: MaskState) {
    this.state = state;
    for (const listener of this.listeners) listener(state);
  }
}

/** Turns a soft alpha buffer into a white canvas whose alpha is the person. */
export function alphaToCanvas(
  alpha: Uint8ClampedArray,
  width: number,
  height: number,
): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const image = ctx.createImageData(width, height);
  for (let i = 0; i < alpha.length; i++) {
    const o = i * 4;
    image.data[o] = 255;
    image.data[o + 1] = 255;
    image.data[o + 2] = 255;
    image.data[o + 3] = alpha[i]!;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
