// Builder for RawMatchEventRow. Pure. No side effects.

import type { RawMatchEventRow } from "@/lib/football-context";

let seq = 0;
function nextId(): string {
  seq += 1;
  return `evt_${seq.toString(36)}`;
}

export function buildRawEvent(overrides: Partial<RawMatchEventRow> = {}): RawMatchEventRow {
  return {
    id: overrides.id ?? nextId(),
    period: "first_half",
    x_start: 50,
    y_start: 50,
    x_end: 55,
    y_end: 55,
    event_type: "pass",
    outcome: "successful",
    player_id: "player_1",
    possession_id: "poss_1",
    minute: 1,
    second: 0,
    ...overrides,
  };
}

export interface GenerateEventsOptions {
  count: number;
  period?: RawMatchEventRow["period"];
  playerId?: string;
  possessionId?: string;
  eventType?: string;
  outcome?: string;
}

export function generateRawEvents(opts: GenerateEventsOptions): RawMatchEventRow[] {
  const out: RawMatchEventRow[] = [];
  for (let i = 0; i < opts.count; i++) {
    out.push(
      buildRawEvent({
        period: opts.period,
        player_id: opts.playerId,
        possession_id: opts.possessionId,
        event_type: opts.eventType,
        outcome: opts.outcome,
        minute: Math.floor(i / 2),
        second: (i % 2) * 30,
      }),
    );
  }
  return out;
}

// Test-only helper: reset the id counter for deterministic runs.
export function __resetRawEventIdsForTests(): void {
  seq = 0;
}
