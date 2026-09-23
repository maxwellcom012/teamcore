import { describe, expect, it } from "vitest";
import {
  orientEvents,
  resolveOrientation,
  resolveOrientationDetail,
  siblingPeriod,
} from "@/components/matches/maps/map-engine/orient-events";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";


function shot(period: string, x: number, y = 50): OverlayEvent {
  return {
    id: `${period}-${x}-${y}-${Math.random()}`,
    event_type: "shot",
    period,
    side: "own",
    minute: 1,
    second: 0,
    x_start: x,
    y_start: y,
    x_end: x,
    y_end: y,
  } as unknown as OverlayEvent;
}

describe("resolveOrientation", () => {
  it("detects the legacy right-then-left tagging", () => {
    const events = [shot("first_half", 92), shot("first_half", 96), shot("second_half", 4), shot("second_half", 8)];
    const m = resolveOrientation(events);
    expect(m.get("first_half")).toBe(false);
    expect(m.get("second_half")).toBe(true);
  });

  it("detects MIGORI-style left-then-right tagging", () => {
    const events = [shot("first_half", 2), shot("first_half", 6), shot("second_half", 94), shot("second_half", 97)];
    const m = resolveOrientation(events);
    expect(m.get("first_half")).toBe(true);
    expect(m.get("second_half")).toBe(false);
  });

  it("uses coordinate evidence over stored direction when deciding whether to mirror", () => {
    const events = [shot("first_half", 95), shot("first_half", 92)];
    const m = resolveOrientation(events, { first_half: "left" });
    expect(m.get("first_half")).toBe(false);
  });

  it("uses stored direction as a fallback when coordinates cannot decide", () => {
    const m = resolveOrientation([], { first_half: "left", second_half: "right" });
    expect(m.get("first_half")).toBe(true);
    expect(m.get("second_half")).toBe(false);
  });

  it("resolves a period with no shots from its sibling half", () => {
    const events = [shot("second_half", 96), shot("second_half", 93)];
    const m = resolveOrientation(events);
    expect(m.get("second_half")).toBe(false);
    expect(m.get("first_half")).toBe(true);
  });
});

describe("orientEvents", () => {
  it("mirrors only the periods we attacked left in", () => {
    const events = [shot("first_half", 20, 30), shot("second_half", 80, 30)];
    const out = orientEvents(events, { first_half: "left", second_half: "right" });
    expect(out[0]!.x_start).toBe(80);
    expect(out[0]!.y_start).toBe(70);
    expect(out[1]!.x_start).toBe(80);
    expect(out[1]!.y_start).toBe(30);
  });

  it("keeps the attacking end and swaps the flanks when stored halves swap but x is already normalized", () => {
    // Swapping ends is a 180 degree rotation: x is already stored in the
    // "attack right" frame, so only the touchlines still have to be swapped,
    // otherwise full-match average positions read mirrored.
    const events = [shot("first_half", 97, 40), shot("second_half", 98, 60)];
    const out = orientEvents(events, { first_half: "left", second_half: "right" });
    expect(out[0]!.x_start).toBe(97);
    expect(out[0]!.y_start).toBe(60);
    expect(out[1]!.x_start).toBe(98);
    expect(out[1]!.y_start).toBe(60);
  });

});

describe("resolveOrientationDetail", () => {
  it("reports the analyst's setting as stored and detection as auto", () => {
    const events = [shot("first_half", 3), shot("second_half", 95), shot("second_half", 92)];
    const d = resolveOrientationDetail(events, { first_half: "left", second_half: "right" });
    expect(d.get("first_half")).toMatchObject({ direction: "left", origin: "stored", mirror: true });
    const auto = resolveOrientationDetail(events);
    expect(auto.get("second_half")).toMatchObject({ direction: "right", origin: "auto" });
  });
});

describe("siblingPeriod", () => {
  it("pairs the halves that must swap", () => {
    expect(siblingPeriod("first_half")).toBe("second_half");
    expect(siblingPeriod("extra_time_second")).toBe("extra_time_first");
    expect(siblingPeriod("penalties")).toBeUndefined();
  });
});
