import { z } from "zod";
import { attempt, fail, StudioError, type Result } from "../../core/errors";
import type {
  CapturedFrame,
  SegmentationAvailability,
  SegmentationEngine,
  SegmentationResult,
} from "../../core/contracts";
import type { Logger } from "../../core/logger";

const maskSchema = z.object({
  trackingId: z.string(),
  confidence: z.number().min(0).max(1),
  bbox: z.object({
    x: z.number(),
    y: z.number(),
    width: z.number(),
    height: z.number(),
  }),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  /** Base64 single-channel alpha mask. */
  alphaBase64: z.string(),
  source: z.enum(["detector", "propagated", "manual"]).default("detector"),
});

const responseSchema = z.object({
  modelId: z.string(),
  computeMs: z.number().nonnegative().default(0),
  instances: z.array(maskSchema),
});

function decodeAlpha(base64: string): Uint8Array {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

function encodeFrame(frame: CapturedFrame): string {
  // RGB only: a third less payload than RGBA and the model never needs alpha.
  const rgb = new Uint8Array(frame.width * frame.height * 3);
  for (let i = 0, j = 0; i < frame.pixels.length; i += 4, j += 3) {
    rgb[j] = frame.pixels[i]!;
    rgb[j + 1] = frame.pixels[i + 1]!;
    rgb[j + 2] = frame.pixels[i + 2]!;
  }
  let binary = "";
  for (const byte of rgb) binary += String.fromCharCode(byte);
  return btoa(binary);
}

const UNAVAILABLE =
  "Automatic player isolation is not connected yet. Draw a manual player mask instead.";

/**
 * Talks to a real instance-segmentation service (local GPU runtime or remote).
 * When no service is configured it reports unavailable — it never guesses
 * masks and never uses grass/colour keying.
 */
export function createRemoteSegmentationEngine(
  serviceUrl: string,
  logger: Logger,
): SegmentationEngine {
  const log = logger.child("segmentation");
  const configured = serviceUrl.trim() !== "";

  const post = async (
    path: string,
    payload: unknown,
    signal?: AbortSignal,
  ): Promise<SegmentationResult> => {
    const response = await fetch(`${serviceUrl.replace(/\/$/, "")}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal,
    });
    if (!response.ok) throw new Error(`Segmentation service returned ${response.status}`);
    const parsed = responseSchema.parse(await response.json());
    return {
      timeSeconds: (payload as { timeSeconds: number }).timeSeconds,
      modelId: parsed.modelId,
      computeMs: parsed.computeMs,
      instances: parsed.instances.map((instance) => ({
        trackingId: instance.trackingId,
        confidence: instance.confidence,
        bbox: instance.bbox,
        width: instance.width,
        height: instance.height,
        source: instance.source,
        alpha: decodeAlpha(instance.alphaBase64),
      })),
    };
  };

  return {
    id: "remote-segmentation",
    async availability(): Promise<SegmentationAvailability> {
      if (!configured) return { available: false, reason: UNAVAILABLE };
      try {
        const response = await fetch(`${serviceUrl.replace(/\/$/, "")}/health`);
        if (!response.ok) return { available: false, reason: UNAVAILABLE };
        const body = (await response.json()) as { runtime?: string; modelId?: string };
        return {
          available: true,
          runtime:
            body.runtime === "local-gpu" || body.runtime === "local-cpu" ? body.runtime : "remote",
          modelId: body.modelId,
        };
      } catch (error) {
        log.warn("Segmentation service unreachable", error);
        return { available: false, reason: UNAVAILABLE };
      }
    },
    async segmentFrame(frame, options): Promise<Result<SegmentationResult>> {
      if (!configured) {
        return fail(new StudioError("segmentation", "No segmentation service", UNAVAILABLE));
      }
      return attempt("segmentation", UNAVAILABLE, () =>
        post(
          "/player-segmentation",
          {
            timeSeconds: frame.timeSeconds,
            width: frame.width,
            height: frame.height,
            quality: options.quality,
            frameRgbBase64: encodeFrame(frame),
          },
          options.signal,
        ),
      );
    },
    async track(previous, frame, options): Promise<Result<SegmentationResult>> {
      if (!configured) {
        return fail(new StudioError("segmentation", "No segmentation service", UNAVAILABLE));
      }
      return attempt("segmentation", UNAVAILABLE, () =>
        post(
          "/player-tracking",
          {
            timeSeconds: frame.timeSeconds,
            width: frame.width,
            height: frame.height,
            previousTrackingIds: previous.instances.map((i) => i.trackingId),
            frameRgbBase64: encodeFrame(frame),
          },
          options?.signal,
        ),
      );
    },
  };
}
