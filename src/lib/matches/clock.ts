// Match clock: tick-based reducer. Independent of React; persisted in workspace store.

export type MatchPeriod =
  | "pre_match"
  | "first_half"
  | "half_time"
  | "second_half"
  | "extra_time_first"
  | "extra_time_second"
  | "penalties"
  | "full_time";

export interface ClockState {
  running: boolean;
  // Elapsed milliseconds since the current period started.
  elapsedMs: number;
  period: MatchPeriod;
  // Wall-clock timestamp (ms since epoch) when the clock was last resumed;
  // null when paused.
  lastResumeAt: number | null;
}

export const INITIAL_CLOCK: ClockState = {
  running: false,
  elapsedMs: 0,
  period: "first_half",
  lastResumeAt: null,
};

export function nowMs() {
  return typeof performance !== "undefined"
    ? performance.now() + performance.timeOrigin
    : Date.now();
}

export function currentElapsedMs(state: ClockState, now = nowMs()): number {
  if (!state.running || state.lastResumeAt == null) return state.elapsedMs;
  return state.elapsedMs + Math.max(0, now - state.lastResumeAt);
}

export function toMinuteSecond(
  elapsedMs: number,
  period: MatchPeriod,
): { minute: number; second: number } {
  const totalSec = Math.floor(elapsedMs / 1000);
  const periodOffset =
    period === "second_half"
      ? 45
      : period === "extra_time_first"
        ? 90
        : period === "extra_time_second"
          ? 105
          : period === "penalties"
            ? 120
            : 0;
  const minute = periodOffset + Math.floor(totalSec / 60);
  const second = totalSec % 60;
  return { minute, second };
}

export function formatClock(elapsedMs: number, period: MatchPeriod): string {
  const { minute, second } = toMinuteSecond(elapsedMs, period);
  return `${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}`;
}

export const PERIOD_OPTIONS: { key: MatchPeriod; label: string }[] = [
  { key: "pre_match", label: "Pre-Match" },
  { key: "first_half", label: "1st Half" },
  { key: "half_time", label: "Half Time" },
  { key: "second_half", label: "2nd Half" },
  { key: "extra_time_first", label: "ET 1st" },
  { key: "extra_time_second", label: "ET 2nd" },
  { key: "penalties", label: "Penalties" },
  { key: "full_time", label: "Full Time" },
];
