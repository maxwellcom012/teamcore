import { describe, expect, it } from "vitest";
import { attempt, StudioError } from "../core/errors";

describe("error handling", () => {
  it("returns a readable result when work fails", async () => {
    const result = await attempt("video", "This video could not be opened.", async () => {
      throw new Error("decode failure");
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.userMessage).toBe("This video could not be opened.");
      expect(result.error.kind).toBe("video");
      expect(result.error.message).toBe("decode failure");
    }
  });

  it("passes through an existing studio error", async () => {
    const original = new StudioError("auth", "no session", "Please sign in again.");
    const result = await attempt("video", "other", async () => {
      throw original;
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe(original);
  });

  it("returns the value on success", async () => {
    const result = await attempt("video", "nope", async () => 42);
    expect(result).toEqual({ ok: true, value: 42 });
  });
});
