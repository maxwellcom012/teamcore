import { describe, expect, it } from "vitest";
import {
  absoluteClockMs,
  clockMsToVideoMs,
  defaultClockOffsetMs,
  formatVideoTime,
  isVideoPeriod,
  periodStartClockMs,
  videoMsToClockMs,
} from "../video-sync";

describe("video ↔ match clock mapping", () => {
  it("maps first-half video 00:00 to match 00:00", () => {
    expect(defaultClockOffsetMs("first_half")).toBe(0);
    expect(videoMsToClockMs(0, defaultClockOffsetMs("first_half"))).toBe(0);
  });

  it("maps second-half video 00:00 to match 45:00", () => {
    expect(defaultClockOffsetMs("second_half")).toBe(45 * 60_000);
    expect(videoMsToClockMs(0, defaultClockOffsetMs("second_half"))).toBe(45 * 60_000);
    expect(videoMsToClockMs(90_000, defaultClockOffsetMs("second_half"))).toBe(46.5 * 60_000);
  });

  it("round-trips clock → video → clock", () => {
    const offset = defaultClockOffsetMs("second_half");
    const clock = 52 * 60_000 + 12_000;
    const videoMs = clockMsToVideoMs(clock, offset);
    expect(videoMs).toBe(7 * 60_000 + 12_000);
    expect(videoMsToClockMs(videoMs, offset)).toBe(clock);
  });

  it("clamps clock positions before the half's video starts", () => {
    expect(clockMsToVideoMs(0, defaultClockOffsetMs("second_half"))).toBe(0);
  });

  it("offsets extra-time periods", () => {
    expect(periodStartClockMs("extra_time_first")).toBe(90 * 60_000);
    expect(periodStartClockMs("extra_time_second")).toBe(105 * 60_000);
  });

  it("builds absolute clock from in-period elapsed time", () => {
    expect(absoluteClockMs("first_half", 61_000)).toBe(61_000);
    expect(absoluteClockMs("second_half", 61_000)).toBe(45 * 60_000 + 61_000);
    expect(absoluteClockMs("second_half", -50)).toBe(45 * 60_000);
  });

  it("knows which periods own a video file", () => {
    expect(isVideoPeriod("second_half")).toBe(true);
    expect(isVideoPeriod("half_time")).toBe(false);
    expect(isVideoPeriod("penalties")).toBe(false);
  });

  it("formats video time as mm:ss", () => {
    expect(formatVideoTime(0)).toBe("00:00");
    expect(formatVideoTime(65_400)).toBe("01:05");
    expect(formatVideoTime(null)).toBe("--:--");
  });
});
