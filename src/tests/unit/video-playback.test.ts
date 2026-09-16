import { describe, expect, it } from "vitest";
import { classifyVideoPlayError, seekVideo } from "@/lib/matches/video-playback";

describe("video playback errors", () => {
  it("ignores an aborted play request", () => {
    expect(classifyVideoPlayError({ name: "AbortError" })).toBeNull();
  });

  it("identifies a genuine browser permission block", () => {
    expect(classifyVideoPlayError({ name: "NotAllowedError" })).toEqual({
      kind: "blocked",
      message: "Press Play to start the video.",
    });
  });

  it("does not describe unsupported media as a browser block", () => {
    expect(classifyVideoPlayError({ name: "NotSupportedError" })?.kind).toBe("unsupported");
  });
});

describe("video seeking", () => {
  it("clamps a seek to the media duration", () => {
    const video = { currentTime: 0, duration: 10 } as HTMLVideoElement;
    expect(seekVideo(video, 15_000)).toBe(10_000);
    expect(video.currentTime).toBe(10);
  });
});