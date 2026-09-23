import type { LocalMediaFile } from "../contracts/desktop-shell";
import type { PeriodId, PeriodMarks } from "./periods";
import { frameAt } from "./timecode";

export type FrameRateSource = "assumed" | "measured" | "probed" | "manual";

export interface ViewZoom {
  /** 1 = fit. */
  readonly scale: number;
  /** Pan offset in normalised viewer units (-0.5..0.5). */
  readonly x: number;
  readonly y: number;
}

/**
 * The single source of truth for playback. Lives outside React: the engine
 * writes it, the UI and the telestration engine read it.
 */
export interface VideoState {
  readonly status: "empty" | "loading" | "ready" | "error";
  readonly file: LocalMediaFile | null;
  readonly durationSeconds: number;
  readonly width: number;
  readonly height: number;
  /** Media time of the frame on screen (from the compositor when available). */
  readonly currentTime: number;
  readonly frame: number;
  readonly frameRate: number;
  readonly frameRateSource: FrameRateSource;
  readonly playing: boolean;
  readonly rate: number;
  readonly seeking: boolean;
  readonly scrubbing: boolean;
  readonly frozen: boolean;
  readonly freezeEndsAt: number | null;
  readonly zoom: ViewZoom;
  readonly periodMarks: PeriodMarks;
  readonly scope: PeriodId | "full";
  readonly bufferedEnd: number;
  readonly error: string | null;
}

export const INITIAL_VIDEO_STATE: VideoState = {
  status: "empty",
  file: null,
  durationSeconds: 0,
  width: 0,
  height: 0,
  currentTime: 0,
  frame: 0,
  frameRate: 25,
  frameRateSource: "assumed",
  playing: false,
  rate: 1,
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
      let changed = false;
      for (const key of Object.keys(patch) as (keyof VideoState)[]) {
        if (patch[key] !== state[key]) {
          changed = true;
          break;
        }
      }
      if (!changed) return;
      const next = { ...state, ...patch };
      // Frame number always follows time and rate, so readers never see them disagree.
      if (patch.currentTime !== undefined || patch.frameRate !== undefined) {
        next.frame = frameAt(next.currentTime, next.frameRate);
      }
      state = next;
      for (const listener of listeners) listener(state);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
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
