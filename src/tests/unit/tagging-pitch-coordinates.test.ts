// Guards the tagging pitch coordinate contract after the visual upgrade.
// Historical events are stored in a 0-100 x / 0-100 y space and must keep
// landing at the exact same relative spot on the pitch. Only the markings are
// drawn in an aspect-corrected space.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { resolveGlyph } from "@/components/matches/tagging/event-renderer";

const read = (p: string) => readFileSync(p, "utf8");

describe("tagging pitch coordinate contract", () => {
  it("event overlay still uses the stretched 0-100 space", () => {
    const src = read("src/components/matches/tagging/pitch-events-overlay.tsx");
    expect(src).toContain('viewBox="0 0 100 100"');
    expect(src).toContain('preserveAspectRatio="none"');
    // Coordinates are never rescaled — the only display transform is the
    // horizontal mirror used when the period is attacked to the left.
    expect(src).toContain("const sx = (x: number) => (flipX ? 100 - x : x)");
    expect(src).toContain("xStart={sx(e.x_start as number)}");
    expect(src).toContain("yStart={e.y_start as number}");
  });

  it("pitch canvas maps clicks and markers with percentage positions", () => {
    const src = read("src/components/matches/tagging/pitch-canvas.tsx");
    expect(src).toContain("left: `${sx(start.x)}%`");
    // Picks are mirrored back into the stored contract, so nothing persisted changes.
    expect(src).toContain("flipX ? round1(100 - rawX) : rawX");
    expect(src).toContain('viewBox="0 0 100 100"');
    // Markings live in the aspect-corrected 150x100 space only.
    expect(src).toContain("const MARK_W = 150");
  });

  it("glyph strokes are thin and pattern-differentiated, not weight-differentiated", () => {
    const pass = resolveGlyph("pass", "successful");
    const cross = resolveGlyph("cross", "successful");
    const long = resolveGlyph("long_ball", "successful");
    expect(pass.strokeWidth).toBeLessThanOrEqual(0.5);
    expect(cross.strokeWidth).toBe(pass.strokeWidth);
    expect(long.strokeWidth).toBe(pass.strokeWidth);
    expect(cross.kind).toBe("arrow_curved");
    expect(long.kind).toBe("arrow_dashed");
  });
});
