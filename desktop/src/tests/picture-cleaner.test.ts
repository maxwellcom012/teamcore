import { describe, expect, it } from "vitest";
import { COMB_LIMIT, combShare } from "../services/video/picture-cleaner";
import { DEINTERLACE } from "../services/export/native-export";

/** A grey picture with one vertical bar; `shift` moves the bar on odd rows, as a second half-picture taken later would. */
function picture(width: number, height: number, shift: number) {
  const pixels = new Uint8ClampedArray(width * height * 4).fill(90);
  for (let y = 0; y < height; y += 1) {
    const from = 20 + (y % 2 ? shift : 0);
    for (let x = from; x < from + 12; x += 1) pixels.fill(230, (y * width + x) * 4, (y * width + x) * 4 + 3);
  }
  return pixels;
}

describe("interlaced picture detection", () => {
  it("finds the weave when a moving object sits at two places in one stored picture", () => {
    expect(combShare(picture(64, 48, 8), 64, 48)).toBeGreaterThan(COMB_LIMIT);
  });
  it("leaves an ordinary picture alone, including one-pixel horizontal lines", () => {
    expect(combShare(picture(64, 48, 0), 64, 48)).toBe(0);
    const lined = picture(64, 48, 0);
    lined.fill(255, 24 * 64 * 4, 25 * 64 * 4);
    expect(combShare(lined, 64, 48)).toBeLessThan(COMB_LIMIT);
  });
  it("does not read outside a tiny picture", () => {
    expect(combShare(new Uint8ClampedArray(16), 2, 2)).toBe(0);
  });
});

describe("interlaced sources in export", () => {
  it("rebuilds whole pictures only for frames the file marks as interlaced", () => {
    expect(DEINTERLACE).toContain("deint=interlaced");
  });
});
