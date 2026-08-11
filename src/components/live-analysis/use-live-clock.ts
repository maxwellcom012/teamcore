import { useCallback, useEffect, useRef, useState } from "react";
import type { LivePeriod } from "@/lib/matches/live-analysis.shared";

export type LiveClockState = {
  period: LivePeriod;
  running: boolean;
  elapsedMs: number;
  lastResumeAt: number | null;
};

const STORAGE_PREFIX = "shabana_live_clock_v1:";

function load(matchId: string): LiveClockState {
  const fallback: LiveClockState = {
    period: "pre_match",
    running: false,
    elapsedMs: 0,
    lastResumeAt: null,
  };
  if (typeof localStorage === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + matchId);
    return raw
      ? ({ ...fallback, ...(JSON.parse(raw) as LiveClockState) } as LiveClockState)
      : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Authoritative live clock. Survives reload (persisted) and keeps counting
 * from the wall clock while running, so every tagged event gets a real time.
 */
export function useLiveClock(matchId: string) {
  const [state, setState] = useState<LiveClockState>(() => load(matchId));
  const [, setTick] = useState(0);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(STORAGE_PREFIX + matchId, JSON.stringify(state));
    } catch {
      /* ignore */
    }
  }, [matchId, state]);

  useEffect(() => {
    if (!state.running) return;
    const t = setInterval(() => setTick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, [state.running]);

  const currentMs = useCallback(() => {
    const s = stateRef.current;
    if (!s.running || s.lastResumeAt == null) return s.elapsedMs;
    return s.elapsedMs + Math.max(0, Date.now() - s.lastResumeAt);
  }, []);

  const startPeriod = useCallback((period: LivePeriod) => {
    setState({ period, running: true, elapsedMs: 0, lastResumeAt: Date.now() });
  }, []);

  const endPeriod = useCallback((nextPeriod: LivePeriod) => {
    setState((s) => ({
      period: nextPeriod,
      running: false,
      elapsedMs:
        s.running && s.lastResumeAt != null
          ? s.elapsedMs + Math.max(0, Date.now() - s.lastResumeAt)
          : s.elapsedMs,
      lastResumeAt: null,
    }));
  }, []);

  const pause = useCallback(() => {
    setState((s) =>
      s.running
        ? {
            ...s,
            running: false,
            elapsedMs:
              s.lastResumeAt != null
                ? s.elapsedMs + Math.max(0, Date.now() - s.lastResumeAt)
                : s.elapsedMs,
            lastResumeAt: null,
          }
        : s,
    );
  }, []);

  const resume = useCallback(() => {
    setState((s) => (s.running ? s : { ...s, running: true, lastResumeAt: Date.now() }));
  }, []);

  const syncPeriod = useCallback((period: LivePeriod) => {
    setState((s) => (s.period === period ? s : { ...s, period }));
  }, []);

  return { state, currentMs, startPeriod, endPeriod, pause, resume, syncPeriod };
}
