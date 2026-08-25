// Player Analysis — coordinate orientation.
//
// Events are tagged on the raw video canvas, so the side our team attacks
// depends on the half and on how the match was filmed. Every spatial metric in
// this engine assumes one convention: our team always attacks to the right.
//
// We deliberately reuse the Visualization Center's single source of truth
// (`resolveOrientation`) so maps and metrics can never diverge: the analyst's
// stored per-period direction wins, then auto-detection, then the sibling half.

import {
  resolveOrientation,
  type AttackDirectionMap,
} from "@/components/matches/maps/map-engine/orient-events";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { AnalysisEvent, AnalysisMatch } from "./types";

function mirror(v: number | null): number | null {
  return v == null ? v : 100 - v;
}

/**
 * Returns the same events with coordinates flipped where needed so that our
 * team always attacks to the right. Orientation is resolved per match.
 */
export function orientAnalysisEvents(
  events: AnalysisEvent[],
  matches: AnalysisMatch[],
): AnalysisEvent[] {
  const byMatch = new Map<string, AnalysisEvent[]>();
  for (const e of events) {
    const list = byMatch.get(e.match_id);
    if (list) list.push(e);
    else byMatch.set(e.match_id, [e]);
  }

  const stored = new Map<string, AttackDirectionMap | null>();
  for (const m of matches) stored.set(m.id, m.attack_direction ?? null);

  const out: AnalysisEvent[] = [];
  for (const [matchId, list] of byMatch) {
    const mirrored = resolveOrientation(
      list as unknown as OverlayEvent[],
      stored.get(matchId) ?? null,
    );
    for (const e of list) {
      if (e.period && mirrored.get(e.period)) {
        out.push({
          ...e,
          x_start: mirror(e.x_start),
          y_start: mirror(e.y_start),
          x_end: mirror(e.x_end),
          y_end: mirror(e.y_end),
        });
      } else {
        out.push(e);
      }
    }
  }
  return out;
}
