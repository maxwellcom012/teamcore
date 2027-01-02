import type { LocalMediaFile } from "../contracts/desktop-shell";
import type { PeriodMarks, PlaybackScope } from "./periods";
import { frameAt } from "./timecode";

export type FrameRateSource = "assumed" | "measured" | "probed" | "manual";

export interface ViewZoom {
  /** 1 = fit to the viewer. */
  readonly scale: number;
  /** Pan offset as a fraction of the viewer size. */
  readonly x: number;
  readonly y: number;
}

/**
 * Single source of truth for playback. Lives outside React: the engine writes
 * it; the UI, the telestration engine and future AI consumers only read it.
 */
export interface VideoState {
  readonly status: "empty" | "loading" | "ready" | "error";
  readonly file: LocalMediaFile | null;
  readonly playbackFile: LocalMediaFile | null;
  readonly switchingSource: boolean;
  readonly durationSeconds: number;
  readonly width: number;
  readonly height: number;
  /** Media time of the frame on screen (reported by the compositor when available). */
  readonly currentTime: number;
  /** Always derived from currentTime and frameRate. */
  readonly frame: number;
  readonly frameRate: number;
  readonly frameRateSource: FrameRateSource;
  readonly playing: boolean;
  readonly rate: number;
  /** Preview loudness, 0–1; exports always keep the source sound unchanged. */
  readonly volume: number;
  readonly muted: boolean;
  /** Counts pictures that reach the screen while paused: a seek can report done before its picture is readable. */
  readonly pictureRevision: number;
  readonly seeking: boolean;
  readonly scrubbing: boolean;
  readonly frozen: boolean;
  readonly freezeEndsAt: number | null;
  readonly zoom: ViewZoom;
  readonly periodMarks: PeriodMarks;
  readonly scope: PlaybackScope;
  readonly bufferedEnd: number;
  readonly error: string | null;
}

export const INITIAL_VIDEO_STATE: VideoState = {
  status: "empty",
  file: null,
  playbackFile: null,
  switchingSource: false,
  durationSeconds: 0,
  width: 0,
  height: 0,
  currentTime: 0,
  frame: 0,
  frameRate: 25,
  frameRateSource: "assumed",
  playing: false,
  rate: 1,
  volume: 1,
  muted: false,
  pictureRevision: 0,
  seeking: false,
  scrubbing: false,
  frozen: false,
  freezeEndsAt: null,
  zoom: { scale: 1, x: 0, y: 0 },
  periodMarks: {},
  scope: "full",
  bufferedEnd: 0,
  error: null,
};

export interface VideoStore {
  get(): VideoState;
  set(patch: Partial<VideoState>): void;
  subscribe(listener: (state: VideoState) => void): () => void;
}

export function createVideoStore(initial: VideoState = INITIAL_VIDEO_STATE): VideoStore {
  let state = initial;
  const listeners = new Set<(state: VideoState) => void>();
  return {
    get: () => state,
    set(patch) {
      const keys = Object.keys(patch) as (keyof VideoState)[];
      if (!keys.some((key) => patch[key] !== state[key])) return;
      const next = { ...state, ...patch };
      next.frame = frameAt(next.currentTime, next.frameRate);
      state = next;
      for (const listener of listeners) listener(state);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** What the telestration engine needs to draw the exact frame on screen. */
export interface FrameClock {
  readonly timeSeconds: number;
  readonly frame: number;
  readonly frameRate: number;
  readonly frozen: boolean;
}

export function frameClockOf(state: VideoState): FrameClock {
  return {
    timeSeconds: state.currentTime,
    frame: state.frame,
    frameRate: state.frameRate,
    frozen: state.frozen,
  };
}
