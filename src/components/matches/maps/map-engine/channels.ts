// Tactical channel geometry — the five lanes analysts use to describe where
// attacks happen. Pure presentation helpers over the normalized 0-100
// coordinates; no analytics, no persistence.
//
// Convention: we always attack to the right (see orient-events.ts), so the
// channels split the pitch WIDTH (the y axis): facing the opposition goal,
// our left flank is y ∈ [0, 20) and our right flank is y ∈ [80, 100].

import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

export type ChannelKey = "left_wide" | "left_half" | "centre" | "right_half" | "right_wide";

export interface ChannelDef {
  key: ChannelKey;
  label: string;
  color: string;
  /** Normalized y range [yMin, yMax) — the lane spans the full pitch length. */
  yMin: number;
  yMax: number;
}

export const CHANNELS: readonly ChannelDef[] = [
  { key: "left_wide", label: "Left Wide", color: "#3b82f6", yMin: 0, yMax: 20 },
  { key: "left_half", label: "Left Half Space", color: "#14b8a6", yMin: 20, yMax: 40 },
  { key: "centre", label: "Centre", color: "#eab308", yMin: 40, yMax: 60 },
  { key: "right_half", label: "Right Half Space", color: "#f97316", yMin: 60, yMax: 80 },
  { key: "right_wide", label: "Right Wide", color: "#ef4444", yMin: 80, yMax: 100 },
];

export function channelOfY(y: number): ChannelDef {
  const v = Math.max(0, Math.min(99.999, y));
  return CHANNELS[Math.floor(v / 20)];
}

/** The point a channel map tests and draws: where the action started. */
export function startPoint(e: OverlayEvent): { x: number; y: number } | null {
  if (e.x_start == null || e.y_start == null) return null;
  return { x: e.x_start, y: e.y_start };
}

/** Per-channel counts for an event array, keyed by channel. */
export function countByChannel(
  events: readonly OverlayEvent[],
  pointOf: (e: OverlayEvent) => { x: number; y: number } | null = startPoint,
): Map<ChannelKey, number> {
  const counts = new Map<ChannelKey, number>();
  for (const e of events) {
    const p = pointOf(e);
    if (!p) continue;
    const key = channelOfY(p.y).key;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}
