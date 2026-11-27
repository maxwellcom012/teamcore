import { describe, expect, it } from "vitest";
import { isProgressivePass } from "./metrics";

describe("international progressive pass rule", () => {
  it("excludes passes kept inside our first 35%", () => {
    expect(isProgressivePass(5, 50, 34, 50)).toBe(false);
  });
  it("counts a pass cutting goal distance by at least 25%", () => {
    expect(isProgressivePass(60, 50, 72, 50)).toBe(true); // 42m -> 29.4m
  });
  it("rejects a long pass that gains less than 25%", () => {
    expect(isProgressivePass(36, 50, 50, 50)).toBe(false); // 67.2m -> 52.5m (22%)
  });
  it("counts any pass entering the box", () => {
    expect(isProgressivePass(80, 20, 85, 30)).toBe(true);
  });
  it("never counts backward passes", () => {
    expect(isProgressivePass(70, 50, 60, 50)).toBe(false);
  });
});
