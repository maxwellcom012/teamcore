// Pure filter engine — applies layers, filters and focus mode to an event
// array. Runs O(N) per pass; called once per workspace render and produces a
// single filtered array shared by the pitch overlay and the timeline. No side
// effects, no mutation, no queries.

import { EVENT_DEF_MAP } from "@/lib/matches/event-schema";
import type { OverlayEvent } from "./event-selection";
import type { WorkspaceState } from "./workspace-store";
import type { RosterPlayer } from "@/components/matches/squad-picker";

// Some fields (side, tags, metadata) live on the database row but aren't in
// the OverlayEvent contract. We accept them as loose optionals here.
type Ev = OverlayEvent & { side?: string | null; tags?: string[] | null };

export function applyWorkspace(
  events: Ev[],
  ws: WorkspaceState,
  rosterMap: Map<string, RosterPlayer>,
): Ev[] {
  const { layers, filters, focus, bookmarks, notes } = ws;
  const bmSet = new Set(bookmarks);
  const q = filters.search.trim().toLowerCase();
  const focusPredicate = focusMatcher(focus);

  return events.filter((e) => {
    const def = EVENT_DEF_MAP[e.event_type];
    if (def && layers.categories[def.category] === false) return false;
    if (layers.types[e.event_type] === false) return false;

    if (filters.playerIds.length && !filters.playerIds.includes(e.player_id ?? "")) return false;
    if (filters.receiverIds.length && !filters.receiverIds.includes(e.related_player_id ?? ""))
      return false;
    if (filters.teams.length && !filters.teams.includes((e.side ?? "") as never)) return false;
    if (filters.outcomes.length && !filters.outcomes.includes(e.outcome as never)) return false;
    if (filters.periods.length && !filters.periods.includes(e.period ?? "")) return false;
    if (filters.possessionIds.length && !filters.possessionIds.includes(e.possession_id ?? ""))
      return false;
    if (filters.minuteFrom != null && e.minute < filters.minuteFrom) return false;
    if (filters.minuteTo != null && e.minute > filters.minuteTo) return false;
    if (filters.bookmarkedOnly && !bmSet.has(e.id)) return false;
    if (filters.notedOnly && !notes[e.id]) return false;

    if (q) {
      const player = e.player_id ? rosterMap.get(e.player_id) : null;
      const receiver = e.related_player_id ? rosterMap.get(e.related_player_id) : null;
      const hay = [
        def?.label ?? e.event_type,
        e.event_type,
        e.outcome,
        player?.full_name ?? "",
        receiver?.full_name ?? "",
        notes[e.id] ?? "",
        `${String(e.minute).padStart(2, "0")}:${String(e.second).padStart(2, "0")}`,
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    if (!focusPredicate(e)) return false;
    return true;
  });
}

function focusMatcher(f: WorkspaceState["focus"]): (e: Ev) => boolean {
  switch (f.kind) {
    case "none":
      return () => true;
    case "player":
      return (e) => e.player_id === f.playerId || e.related_player_id === f.playerId;
    case "team":
      return (e) => (e.side ?? "") === f.team;
    case "possession":
      return (e) => e.possession_id === f.possessionId;
    case "period":
      return (e) => (e.period ?? "") === f.period;
  }
}
