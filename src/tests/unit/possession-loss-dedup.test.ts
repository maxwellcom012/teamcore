// Stage 1.1 regression: a failed pass/dribble that ends a possession,
// followed immediately by a turnover_lost tag, is ONE canonical possession
// lost, while the raw tagged-event count keeps its own meaning.
import { describe, expect, it } from "vitest";
import { reconstructSequences, type SequenceInputEvent } from "@/lib/sequences";
import { analysePossessionLoss } from "@/lib/team-possession-loss";

const orientation = { firstHalf: "btt", secondHalf: "ttb" } as const;
let n = 0;
function ev(patch: Partial<SequenceInputEvent> = {}): SequenceInputEvent {
  n++;
  return {
    id: `e${n}`, match_id: "m1", period: "first_half", minute: n, second: 0,
    clock_ms: null, video_start_ms: null, event_type: "pass", outcome: "successful",
    side: "own", player_id: "p1", related_player_id: "p2",
    x_start: 20, y_start: 20, x_end: 30, y_end: 40, parent_event_id: null,
    tagged_at: `2026-04-01T15:${String(n).padStart(2, "0")}:00Z`,
    created_at: `2026-04-01T15:${String(n).padStart(2, "0")}:00Z`, deleted_at: null,
    ...patch,
  } as SequenceInputEvent;
}
function losses(events: SequenceInputEvent[]) {
  const { sequences } = reconstructSequences({ events, orientation });
  return analysePossessionLoss({
    sequences,
    eventsByMatch: new Map([["m1", events]]),
    orientationByMatch: new Map([["m1", orientation]]),
  }).losses;
}
const rawTurnoverTags = (events: SequenceInputEvent[]) =>
  events.filter((e) => e.event_type === "turnover_lost").length;

describe("possession lost vs raw turnover tags", () => {
  it.each(["pass", "dribble"])("failed %s then turnover_lost counts one possession lost", (type) => {
    const events = [
      ev(),
      ev({ event_type: type, outcome: "unsuccessful" }),
      ev({ event_type: "turnover_lost", outcome: null as never, related_player_id: null }),
    ];
    expect(losses(events)).toBe(1);
    expect(rawTurnoverTags(events)).toBe(1);
  });

  it("two separate possessions each lost count two", () => {
    const events = [
      ev(), ev({ event_type: "pass", outcome: "unsuccessful" }),
      ev({ event_type: "recovery", outcome: "successful" }),
      ev(), ev({ event_type: "turnover_lost", outcome: null as never, related_player_id: null }),
    ];
    expect(losses(events)).toBe(2);
    expect(rawTurnoverTags(events)).toBe(1);
  });
});
