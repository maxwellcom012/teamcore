import { describe, expect, it } from "vitest";
import { COMPOSITE_ORDER } from "../core/contracts/telestration-engine";
import { noPlayerForeground } from "../editor/scene-persistence";
import { createJobQueue } from "../services/export/still-export";

describe("studio architecture", () => {
  it("composites video, ground drawings, player foreground, then above-player drawings", () => {
    expect(COMPOSITE_ORDER).toEqual([
      "video",
      "ground_annotations",
      "player_foreground",
      "above_player_annotations",
      "screen_space",
    ]);
  });

  it("does not fake player isolation", async () => {
    expect(noPlayerForeground.available).toBe(false);
    expect(await noPlayerForeground.foregroundAt({ timeSeconds: 0, frame: 0, frameRate: 25, frozen: false }, { width: 1, height: 1 })).toBeNull();
  });

  it("tracks background jobs for long-running work", () => {
    const queue = createJobQueue();
    queue.submit({ id: "job1", kind: "segmentation" });
    queue.update("job1", { state: "running", progress: 0.4 });
    expect(queue.list()).toEqual([{ id: "job1", kind: "segmentation", state: "running", progress: 0.4 }]);
  });
});
