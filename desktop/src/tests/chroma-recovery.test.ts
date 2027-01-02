import { describe, expect, it } from "vitest";
import { modelFor, restorePitchSample } from "../services/video/chroma-key";
import { LUT_SIZE } from "../services/video/pitch-model";

describe("saved pitch colour readings", () => {
  it("restores the same colour model after JSON save and reopen", () => {
    const histogram = new Float32Array(LUT_SIZE ** 3);
    histogram[8 + LUT_SIZE * (18 + LUT_SIZE * 5)] = 2100;
    histogram[10 + LUT_SIZE * (20 + LUT_SIZE * 7)] = 900;
    const pitch = { histogram, pixels: 3000 };
    const restored = restorePitchSample(JSON.parse(JSON.stringify(pitch)));
    expect(restored?.histogram).toBeInstanceOf(Float32Array);
    expect(restored?.histogram).toEqual(histogram);
    expect(modelFor({ pitch: restored, sensitivity: 0.975 })).toEqual(modelFor({ pitch, sensitivity: 0.975 }));
    expect(restorePitchSample({ pixels: 3000, histogram: Array.from(histogram) })).toEqual(pitch);
  });

  it("discards incomplete, nonfinite and negative readings rather than using a broken model", () => {
    expect(restorePitchSample({ pixels: 3000, histogram: { 0: 3000 } })).toBeNull();
    const histogram = new Float32Array(LUT_SIZE ** 3);
    histogram[100] = -1;
    expect(restorePitchSample({ pixels: 3000, histogram })).toBeNull();
    histogram[100] = Number.NaN;
    expect(restorePitchSample({ pixels: 3000, histogram })).toBeNull();
    histogram[100] = 3000;
    expect(restorePitchSample({ pixels: Number.NaN, histogram })).toBeNull();
    expect(restorePitchSample(null)).toBeNull();
  });
});