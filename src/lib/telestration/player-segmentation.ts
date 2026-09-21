// Provider-neutral contract for real multi-person instance segmentation.
// No colour-key fallback belongs here: unavailable inference is reported so the
// analyst can use saved manual masks instead of receiving a misleading result.

import { z } from "zod";

export type MaskSource = "detector" | "propagated" | "manual";

export interface PlayerMaskInstance {
  trackingId: string;
  confidence: number;
  bbox: [number, number, number, number];
  width: number;
  height: number;
  /** Row-major soft alpha values, one byte per pixel. */
  alpha: Uint8ClampedArray;
  source: MaskSource;
}

export interface PlayerSegmentationFrame {
  timestampMs: number;
  modelVersion: string;
  isKeyframe: boolean;
  instances: PlayerMaskInstance[];
}

export interface SegmentationFrameInput {
  timestampMs: number;
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  previous?: Pick<PlayerMaskInstance, "trackingId" | "bbox" | "confidence">[];
}

export interface PlayerSegmentationProvider {
  readonly available: boolean;
  segment(input: SegmentationFrameInput, signal?: AbortSignal): Promise<PlayerSegmentationFrame>;
}

export const segmentationRequestSchema = z.object({
  frameId: z.string().min(1).max(120),
  timestampMs: z.number().int().min(0).max(86_400_000),
  imageBase64: z.string().min(32).max(8_000_000),
  width: z.number().int().min(32).max(4096),
  height: z.number().int().min(32).max(4096),
  hints: z
    .object({
      trackIds: z.array(z.string().max(64)).max(40).optional(),
      previousBoxes: z.array(z.tuple([z.number(), z.number(), z.number(), z.number()])).max(40).optional(),
    })
    .optional(),
});

export const segmentationResponseSchema = z.object({
  frameId: z.string(),
  modelVersion: z.string(),
  isKeyframe: z.boolean(),
  instances: z.array(
    z.object({
      trackingId: z.string().max(64),
      confidence: z.number().min(0).max(1),
      bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
      mask: z.object({
        format: z.enum(["rle", "png-alpha"]),
        data: z.string(),
        width: z.number().int().positive(),
        height: z.number().int().positive(),
      }),
      source: z.enum(["detector", "propagated", "manual"]),
    }),
  ),
});

export function trackingConfidence(base: number, elapsedMs: number, maxGapMs = 1000): number {
  return Math.max(0, Math.min(1, base * (1 - Math.abs(elapsedMs) / Math.max(1, maxGapMs))));
}