import { describe, expect, it } from "vitest";
import { clipNumbers, dragRange, rulerTicks, timelineWindow } from "../services/tagging/coding-timeline";

describe("coding timeline", () => {
  it("shows the whole video, or the page that holds the playhead", () => {
    expect(timelineWindow(282, 0, 100)).toEqual({ start: 0, length: 282 });
    expect(timelineWindow(40, 60, 10)).toEqual({ start: 0, length: 40 });
    expect(timelineWindow(5400, 300, 725)).toEqual({ start: 600, length: 300 });
    expect(timelineWindow(5400, 300, 5399)).toEqual({ start: 5100, length: 300 });
  });

  it("puts round-number ticks on the ruler", () => {
    expect(rulerTicks({ start: 0, length: 420 })).toEqual([0, 60, 120, 180, 240, 300, 360]);
    expect(rulerTicks({ start: 600, length: 60 })).toEqual([600, 605, 610, 615, 620, 625, 630, 635, 640, 645, 650, 655]);
    expect(rulerTicks({ start: 0, length: 5400 }).length).toBeLessThanOrEqual(12);
  });

  it("numbers the clips of a track in match order", () => {
    const numbers = clipNumbers([{ id: "late", start: 90 }, { id: "early", start: 12 }, { id: "mid", start: 40 }]);
    expect([numbers.get("early"), numbers.get("mid"), numbers.get("late")]).toEqual([1, 2, 3]);
  });

  it("drags one edge without crossing the other edge or the video ends", () => {
    const clip = { start: 10, end: 20 };
    expect(dragRange(clip, "start", -4, 100)).toEqual({ start: 6, end: 20 });
    expect(dragRange(clip, "start", -50, 100)).toEqual({ start: 0, end: 20 });
    expect(dragRange(clip, "start", 30, 100)).toEqual({ start: 19.5, end: 20 });
    expect(dragRange(clip, "end", 5.25, 100)).toEqual({ start: 10, end: 25.25 });
    expect(dragRange(clip, "end", 500, 100)).toEqual({ start: 10, end: 100 });
    expect(dragRange(clip, "end", -30, 100)).toEqual({ start: 10, end: 10.5 });
  });

  it("moves a whole clip and keeps its length inside the video", () => {
    const clip = { start: 10, end: 20 };
    expect(dragRange(clip, "move", 7, 100)).toEqual({ start: 17, end: 27 });
    expect(dragRange(clip, "move", -40, 100)).toEqual({ start: 0, end: 10 });
    expect(dragRange(clip, "move", 400, 100)).toEqual({ start: 90, end: 100 });
  });
});
