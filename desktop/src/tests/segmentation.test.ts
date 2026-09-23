import { describe, expect, it } from "vitest";
import { createRemoteSegmentationEngine } from "../services/segmentation/remote-segmentation";
import { manualMaskEngine } from "../services/segmentation/manual-mask";
import { createLogger, MemorySink } from "../core/logger";
import type { CapturedFrame } from "../core/contracts";

const logger = createLogger({ scope: "test", level: "error", sinks: [new MemorySink()] });

const frame: CapturedFrame = {
  frame: 0,
  timeSeconds: 12,
  width: 4,
  height: 4,
  pixels: new Uint8ClampedArray(4 * 4 * 4),
};

describe("player segmentation", () => {
  it("reports unavailable instead of inventing masks when no service is configured", async () => {
    const engine = createRemoteSegmentationEngine("", logger);
    const availability = await engine.availability();
    expect(availability.available).toBe(false);
    expect(availability.reason).toContain("manual player mask");

    const result = await engine.segmentFrame(frame, { quality: "balanced" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("segmentation");
  });

  it("builds a real per-player mask from a manual outline", () => {
    const result = manualMaskEngine.fromPolygon(
      [
        { x: 0.25, y: 0.25 },
        { x: 0.75, y: 0.25 },
        { x: 0.75, y: 0.75 },
        { x: 0.25, y: 0.75 },
      ],
      { width: 20, height: 20 },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const mask = result.value;
    expect(mask.source).toBe("manual");
    expect(mask.alpha[10 * 20 + 10]).toBe(255);
    expect(mask.alpha[0]).toBe(0);
    expect(mask.bbox.width).toBeGreaterThan(5);
  });

  it("rejects an outline with too few points", () => {
    const result = manualMaskEngine.fromPolygon(
      [
        { x: 0.1, y: 0.1 },
        { x: 0.2, y: 0.2 },
      ],
      { width: 10, height: 10 },
    );
    expect(result.ok).toBe(false);
  });
});
