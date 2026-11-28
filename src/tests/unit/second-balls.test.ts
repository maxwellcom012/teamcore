import { describe, expect, it } from "vitest";
import { analyseTeamDefending, type DefendEvent } from "@/lib/team-defending/analysis";
import { EVENT_DEF_MAP } from "@/lib/matches/event-schema";
import { buildEventConfigPayload, type MatchEventConfig } from "@/lib/matches/event-config.shared";

const ev = (id: string, x: number, outcome: string, side = "own"): DefendEvent => ({
  id, match_id: "m1", event_type: "second_ball", outcome, side, player_id: null, x_start: x, y_start: 50,
});

describe("second balls", () => {
  it("requires a player, a pitch location and a decided result in the fallback registry", () => {
    const def = EVENT_DEF_MAP["second_ball"];
    expect(def).toBeDefined();
    expect(def?.needsPlayer).toBe(true);
    expect(def?.needsStart).toBe(true);
    expect(def?.needsEnd).toBe(false);
    expect(def?.outcomeRequired).toBe(true);
    expect(def?.outcomes).toEqual(["successful", "unsuccessful"]);
  });

  it("settings can disable Second Ball without removing its historical outcome meanings", () => {
    const config: MatchEventConfig = {
      categories: [{ id: "duels", key: "duels", label: "Duels", sort_order: 1, is_system: true }],
      types: [{
        id: "second-ball", key: "second_ball", label: "Second Ball", category_key: "duels",
        is_enabled: true, is_visible: true, sort_order: 1, hotkey: null,
        needs_start: true, needs_end: false, needs_receiver: false, needs_player: true,
        color_class: "bg-accent", metadata_fields: [], is_system: false, icon_key: null,
        needs_notes: false, outcome_required: true, supports_sequence: false,
      }],
      outcomes: [
        { id: "won", event_type_key: "second_ball", value: "successful", label: "Won",
          is_enabled: true, sort_order: 10, counts_as_attempt: true, counts_as_success: true },
        { id: "lost", event_type_key: "second_ball", value: "unsuccessful", label: "Lost",
          is_enabled: true, sort_order: 20, counts_as_attempt: true, counts_as_failure: true },
      ],
    };
    const active = buildEventConfigPayload(config);
    expect(active.events.map((e) => e.type)).toEqual(["second_ball"]);
    expect(active.events[0]?.outcomeRequired).toBe(true);
    expect(active.events[0]?.outcomeClassifications?.["successful"]?.countsAsSuccess).toBe(true);
    expect(active.events[0]?.outcomeClassifications?.["unsuccessful"]?.countsAsFailure).toBe(true);
    const disabled = buildEventConfigPayload({
      ...config, types: config.types.map((t) => ({ ...t, is_enabled: false })),
    });
    expect(disabled.events).toHaveLength(0);
    expect(disabled.allEvents[0]?.outcomeClassifications).toEqual(active.allEvents[0]?.outcomeClassifications);
  });

  it("counts tagged second balls by third and outcome, ignoring opponent rows", () => {
    const a = analyseTeamDefending(
      [ev("a", 10, "successful"), ev("b", 50, "unsuccessful"), ev("c", 80, "successful"), ev("d", 80, "successful", "opponent")],
      1,
    );
    expect(a.secondBalls.totals.attempts).toBe(3);
    expect(a.secondBalls.byThird.map((r) => [r.third, r.won, r.lost])).toEqual([
      ["defensive", 1, 0],
      ["middle", 0, 1],
      ["attacking", 1, 0],
    ]);
  });
});
