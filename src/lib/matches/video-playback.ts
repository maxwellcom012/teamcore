export type VideoPlaybackFailureKind = "blocked" | "unsupported" | "failed";

export interface VideoPlaybackFailure {
  kind: VideoPlaybackFailureKind;
  message: string;
}

function errorName(error: unknown): string {
  if (error instanceof DOMException) return error.name;
  if (error && typeof error === "object" && "name" in error) {
    const name = error.name;
    return typeof name === "string" ? name : "";
  }
  return "";
}

/**
 * A pending play request is routinely aborted by a new seek, source change, or
 * pause. That is normal media-element coordination, not a playback failure.
 */
export function classifyVideoPlayError(error: unknown): VideoPlaybackFailure | null {
  const name = errorName(error);
  if (name === "AbortError") return null;
  if (name === "NotAllowedError") {
    return {
      kind: "blocked",
      message: "Press Play to start the video.",
    };
  }
  if (name === "NotSupportedError") {
    return {
      kind: "unsupported",
      message: "This video format is not supported by this browser.",
    };
  }
  return {
    kind: "failed",
    message: "Playback could not start — check the connection and try again.",
  };
}

/** Starts playback and reports only actionable failures. */
export async function requestVideoPlayback(
  video: HTMLVideoElement,
): Promise<VideoPlaybackFailure | null> {
  try {
    await video.play();
    return null;
  } catch (error) {
    return classifyVideoPlayError(error);
  }
}

/** Seeks without racing a pending play request. */
export function seekVideo(video: HTMLVideoElement, targetMs: number): number {
  const requestedSeconds = Math.max(0, targetMs) / 1000;
  const seconds = Number.isFinite(video.duration)
    ? Math.min(requestedSeconds, video.duration)
    : requestedSeconds;
  if (Math.abs(video.currentTime - seconds) > 0.04) video.currentTime = seconds;
  return Math.round(seconds * 1000);
}