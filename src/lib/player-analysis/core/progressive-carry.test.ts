import { describe, expect, it } from "vitest";
import { isProgressiveCarry } from "./metrics";

describe("isProgressiveCarry (international rule)", () => {
  it("excludes carries inside our first 35%", () => {
    expect(isProgressiveCarry(5, 50, 30, 50)).toBe(false);
  });
  it("counts a carry at least 25% closer to goal", () => {
    expect(isProgressiveCarry(60, 50, 72, 50)).toBe(true);
  });
  it("rejects a short forward carry under 25%", () => {
    expect(isProgressiveCarry(50, 50, 55, 50)).toBe(false);
  });
  it("counts a carry entering the box", () => {
    expect(isProgressiveCarry(80, 20, 85, 30)).toBe(true);
  });
  it("never counts backward carries", () => {
    expect(isProgressiveCarry(70, 50, 65, 50)).toBe(false);
  });
});
