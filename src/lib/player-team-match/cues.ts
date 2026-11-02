import { EVENT_CATEGORIES, EVENT_DEF_MAP } from "@/lib/matches/event-schema";

/** Anonymous team video cue as returned by getMyTeamMatch (no player data). */
export interface TeamVideoCue {
  type: string;
  period?: string | null;
  sourceId?: string | null;
  startMs?: number | null;
  endMs?: number | null;
}

export type CueFilter = "all" | "goals" | "shots" | (typeof EVENT_CATEGORIES)[number]["key"];

export interface NavigatorCue extends TeamVideoCue {
  key: string;
  label: string;
  category: string;
  isGoal: boolean;
  isShot: boolean;
  startMs: number;
}

const GOAL_TYPES = new Set(["goal", "own_goal"]);
const SHOT_TYPES = new Set(["shot", "goal", "penalty"]);

export function humanizeType(type: string): string {
  const def = EVENT_DEF_MAP[type];
  if (def) return def.label;
  const text = type.replace(/_/g, " ").trim();
  return text ? text[0].toUpperCase() + text.slice(1) : "Event";
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** Valid cues for one video source, sorted chronologically. */
export function cuesForSource(
  cues: TeamVideoCue[],
  sourceId: string,
  durationMs?: number | null,
): NavigatorCue[] {
  return cues
    .filter(
      (c): c is TeamVideoCue & { startMs: number } =>
        c.sourceId === sourceId &&
        c.startMs != null &&
        Number.isFinite(c.startMs) &&
        c.startMs >= 0 &&
        (durationMs == null || c.startMs < durationMs),
    )
    .sort((a, b) => a.startMs - b.startMs)
    .map((c, i) => ({
      ...c,
      key: `${sourceId}:${c.startMs}:${c.type}:${i}`,
      label: humanizeType(c.type),
      category: EVENT_DEF_MAP[c.type]?.category ?? "other",
      isGoal: GOAL_TYPES.has(c.type),
      isShot: SHOT_TYPES.has(c.type),
    }));
}

export function matchesFilter(cue: NavigatorCue, filter: CueFilter): boolean {
  if (filter === "all") return true;
  if (filter === "goals") return cue.isGoal;
  if (filter === "shots") return cue.isShot;
  return cue.category === filter;
}

export function filterCounts(cues: NavigatorCue[]): Record<string, number> {
  const out: Record<string, number> = { all: cues.length, goals: 0, shots: 0 };
  for (const c of EVENT_CATEGORIES) out[c.key] = 0;
  for (const c of cues) {
    if (c.isGoal) out.goals++;
    if (c.isShot) out.shots++;
    out[c.category] = (out[c.category] ?? 0) + 1;
  }
  return out;
}

export function periodLabel(period: string | null | undefined, label?: string | null): string {
  if (label) return label;
  if (period === "first_half") return "1st half";
  if (period === "second_half") return "2nd half";
  return period ? humanizeType(period) : "Video";
}
