import type { SquadRow } from "@/lib/matches.functions";

export interface SubstitutionEvent {
  id: string;
  event_type: string;
  player_id: string | null;
  related_player_id: string | null;
  minute: number;
  second: number;
  period?: string | null;
}

export interface OnPitchLineup {
  slots: Map<string, string>;
  activePlayerIds: Set<string>;
  availableSubstituteIds: Set<string>;
}

/** Rebuild who is on the pitch from the saved XI and paired substitution tags. */
export function deriveOnPitchLineup(
  squad: SquadRow[],
  events: SubstitutionEvent[],
): OnPitchLineup {
  const slots = new Map<string, string>();
  for (const row of squad) {
    if (row.role === "starter" && row.position_code) slots.set(row.position_code, row.player_id);
  }

  const substitutions = events
    .filter((event) => event.event_type === "substitution_in" || event.event_type === "substitution_out")
    .slice()
    .sort((a, b) => a.minute - b.minute || a.second - b.second);

  for (const event of substitutions) {
    const incoming = event.event_type === "substitution_in" ? event.player_id : event.related_player_id;
    const outgoing = event.event_type === "substitution_out" ? event.player_id : event.related_player_id;
    if (!incoming || !outgoing || incoming === outgoing) continue;
    const slot = [...slots.entries()].find(([, playerId]) => playerId === outgoing)?.[0];
    if (slot) slots.set(slot, incoming);
  }

  const activePlayerIds = new Set(slots.values());
  const availableSubstituteIds = new Set(
    squad
      .filter((row) => row.role === "substitute" && !activePlayerIds.has(row.player_id))
      .map((row) => row.player_id),
  );
  return { slots, activePlayerIds, availableSubstituteIds };
}