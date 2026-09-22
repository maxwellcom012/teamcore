import { describe, expect, it } from "vitest";
import { createCanvasTelestrationEngine } from "../services/telestration/canvas-telestration";
import { createJobQueue } from "../services/export/still-export";

describe("studio architecture", () => {
  it("composites video, ground drawings, players, then text in that order", () => {
    expect(createCanvasTelestrationEngine().compositeOrder()).toEqual([
      "video",
      "ground_annotations",
      "player_masks",
      "player_foreground",
      "above_player_annotations",
      "screen_space_text",
    ]);
  });

  it("tracks background jobs for long-running work", () => {
    const queue = createJobQueue();
    queue.submit({ id: "job1", kind: "segmentation" });
    queue.update("job1", { state: "running", progress: 0.4 });
    expect(queue.list()).toEqual([
      { id: "job1", kind: "segmentation", state: "running", progress: 0.4 },
    ]);
  });
});
