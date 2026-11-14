import { describe, it, expect } from "vitest";
import { projectTilt, unprojectTilt } from "@/lib/tactics-board/perspective";
describe("broadcast view pointer mapping", () => {
  it("round-trips screen points back to the same pitch point", () => {
    for (const [u, v] of [[0, 0], [200, -150], [-300, 180], [50, 240]]) {
      const { sx, sy } = projectTilt(u, v);
      const r = unprojectTilt(sx, sy);
      expect(r.u).toBeCloseTo(u, 6); expect(r.v).toBeCloseTo(v, 6);
    }
  });
  it("far half appears narrower than near half", () => {
    expect(Math.abs(projectTilt(100, -200).sx)).toBeLessThan(Math.abs(projectTilt(100, 200).sx));
  });
});
