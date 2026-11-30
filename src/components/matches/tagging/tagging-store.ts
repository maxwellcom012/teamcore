import { useEffect, useRef, useState } from "react";
import {
  INITIAL_CLOCK,
  currentElapsedMs,
  nowMs,
  toMinuteSecond,
  type ClockState,
  type MatchPeriod,
} from "@/lib/matches/clock";
import type { MatchEventType, MatchOutcome, PossessionPhase } from "@/lib/matches/event-schema";
import type { ConcededGoalMeta } from "@/lib/matches/conceded-goal";
import { isKeeperSave } from "@/lib/matches/save-geometry";

// Local, per-match tagging workspace state. Not persisted server-side; only
// the CURRENT wizard progress + undo stack + clock are mirrored to
// localStorage for draft recovery. Every completed event is autosaved to the
// server via the mutation layer.

export interface PendingEvent {
  eventType: MatchEventType;
  outcome?: MatchOutcome;
  side?: "own" | "opponent";
  playerId?: string | null;
  relatedPlayerId?: string | null;
  xStart?: number | null;
  yStart?: number | null;
  xEnd?: number | null;
  yEnd?: number | null;
  /** Body part used for a shooting action (required for new attempts). */
  bodyPart?: string | null;
  /** Optional goal-face placement for a shooting action (metadata.goal_placement). */
  goalPlacement?: string | null;
  /** Start is the shooter, end is the save; false for historical keeper-only points. */
  saveShotOriginConfirmed?: boolean;
  originalMetadata?: Record<string, unknown>;
  /** How the ball came into play for a shooting action. */
  setPiece?: string | null;
  /** Structured context for verbs with a guided form (conceded goal). */
  conceded?: ConcededGoalMeta;
  /** Free-text note, stored in metadata.note. Used by events configured with
   *  "notes required" and by any event where the tagger adds context. */
  note?: string | null;
  /** Explicitly marked video moment where the action happens (ms in the file). */
  videoStartMs?: number | null;
  /** Explicitly marked video moment where the action ends (receive/block/out). */
  videoEndMs?: number | null;
}


export interface UndoEntry {
  eventId: string;
}

export interface RecentUsage {
  playerId: string;
  ts: number; // epoch ms of usage
}

export interface TaggingLocalState {
  clock: ClockState;
  currentPossessionId: string | null;
  currentTeam: "own" | "opponent" | "contested";
  currentPhase: PossessionPhase;
  pending: PendingEvent | null;
  undoStack: UndoEntry[];
  recentPlayerIds: string[]; // legacy — kept for back-compat, derived from recentUsage
  recentUsage: RecentUsage[]; // full usage log (max 100), used by smart-recent algorithm
  selectedPlayerId: string | null;
  playerViewMode: "formation" | "list";
}

export const INITIAL_LOCAL: TaggingLocalState = {
  clock: INITIAL_CLOCK,
  currentPossessionId: null,
  currentTeam: "own",
  currentPhase: "build_up",
  pending: null,
  undoStack: [],
  recentPlayerIds: [],
  recentUsage: [],
  selectedPlayerId: null,
  playerViewMode: "formation",
};

/**
 * Smart recent players: weight by frequency in the last WINDOW_MS AND recency.
 * Score = count_in_window * 2 + (1 / (secondsAgoOfLastUse + 1)) * 20.
 * Returns up to `max` player ids, most relevant first.
 */
export function computeSmartRecent(
  usage: RecentUsage[],
  max = 5,
  windowMs = 3 * 60 * 1000,
): string[] {
  if (usage.length === 0) return [];
  const now = Date.now();
  const cutoff = now - windowMs;
  const scores = new Map<string, { count: number; last: number }>();
  for (const u of usage) {
    const s = scores.get(u.playerId) ?? { count: 0, last: 0 };
    if (u.ts >= cutoff) s.count += 1;
    if (u.ts > s.last) s.last = u.ts;
    scores.set(u.playerId, s);
  }
  return [...scores.entries()]
    .map(([id, s]) => ({ id, score: s.count * 2 + 20 / ((now - s.last) / 1000 + 1) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map((x) => x.id);
}

const KEY_PREFIX = "SHABANA_FC_TAG_";

function keyFor(matchId: string) {
  return `${KEY_PREFIX}${matchId}`;
}

export function readLocal(matchId: string): TaggingLocalState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(keyFor(matchId));
    if (!raw) return null;
    return JSON.parse(raw) as TaggingLocalState;
  } catch {
    return null;
  }
}

export function writeLocal(matchId: string, state: TaggingLocalState) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(keyFor(matchId), JSON.stringify(state));
  } catch {
    /* storage full/private */
  }
}

export function clearLocal(matchId: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(keyFor(matchId));
  } catch {
    /* noop */
  }
}

// Small hook wrapping the local state + a ticking derived clock reading.
export function useTaggingStore(matchId: string, initial?: TaggingLocalState) {
  const [state, setState] = useState<TaggingLocalState>(initial ?? INITIAL_LOCAL);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Persist on every change (throttled to microtask).
  useEffect(() => {
    writeLocal(matchId, state);
  }, [matchId, state]);

  // Ticking clock display value.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!state.clock.running) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 250);
    return () => window.clearInterval(id);
  }, [state.clock.running]);

  const elapsedMs = currentElapsedMs(state.clock);
  const { minute, second } = toMinuteSecond(elapsedMs, state.clock.period);

  const api = {
    state,
    setState,
    tick,
    elapsedMs,
    minute,
    second,

    startClock() {
      setState((s) =>
        s.clock.running ? s : { ...s, clock: { ...s.clock, running: true, lastResumeAt: nowMs() } },
      );
    },
    pauseClock() {
      setState((s) => {
        if (!s.clock.running || s.clock.lastResumeAt == null) return s;
        const now = nowMs();
        return {
          ...s,
          clock: {
            ...s.clock,
            running: false,
            elapsedMs: s.clock.elapsedMs + (now - s.clock.lastResumeAt),
            lastResumeAt: null,
          },
        };
      });
    },
    toggleClock() {
      const c = stateRef.current.clock;
      if (c.running) api.pauseClock();
      else api.startClock();
    },
    jumpTo(period: MatchPeriod, minute: number, second: number) {
      setState((s) => ({
        ...s,
        clock: {
          ...s.clock,
          period,
          elapsedMs: ((minute % 60) * 60 + second) * 1000 - clockBaseOffset(period) * 1000,
          running: false,
          lastResumeAt: null,
        },
      }));
    },
    setPeriod(period: MatchPeriod) {
      setState((s) => ({
        ...s,
        clock: { ...s.clock, period, elapsedMs: 0, running: false, lastResumeAt: null },
      }));
    },

    startEvent(t: MatchEventType) {
      setState((s) => ({ ...s, pending: { eventType: t, saveShotOriginConfirmed: isKeeperSave(t) } }));
    },
    updatePending(patch: Partial<PendingEvent>) {
      setState((s) => (s.pending ? { ...s, pending: { ...s.pending, ...patch } } : s));
    },
    clearPending() {
      setState((s) => ({ ...s, pending: null }));
    },

    pushUndo(eventId: string) {
      setState((s) => ({ ...s, undoStack: [...s.undoStack.slice(-19), { eventId }] }));
    },
    popUndo(): UndoEntry | null {
      const top = stateRef.current.undoStack[stateRef.current.undoStack.length - 1];
      if (!top) return null;
      setState((s) => ({ ...s, undoStack: s.undoStack.slice(0, -1) }));
      return top;
    },

    setPossession(
      id: string | null,
      team: "own" | "opponent" | "contested",
      phase: PossessionPhase,
    ) {
      setState((s) => ({ ...s, currentPossessionId: id, currentTeam: team, currentPhase: phase }));
    },
    setPhase(phase: PossessionPhase) {
      setState((s) => ({ ...s, currentPhase: phase }));
    },

    selectPlayer(id: string | null) {
      setState((s) => {
        if (!id) return { ...s, selectedPlayerId: id };
        const usage: RecentUsage[] = [
          ...s.recentUsage.slice(-99),
          { playerId: id, ts: Date.now() },
        ];
        const recent = computeSmartRecent(usage, 5);
        return { ...s, selectedPlayerId: id, recentUsage: usage, recentPlayerIds: recent };
      });
    },
    setPlayerViewMode(mode: "formation" | "list") {
      setState((s) => ({ ...s, playerViewMode: mode }));
    },
  };

  return api;
}

function clockBaseOffset(period: MatchPeriod): number {
  switch (period) {
    case "second_half":
      return 45 * 60;
    case "extra_time_first":
      return 90 * 60;
    case "extra_time_second":
      return 105 * 60;
    case "penalties":
      return 120 * 60;
    default:
      return 0;
  }
}

export type TaggingStore = ReturnType<typeof useTaggingStore>;
