// Audit regressions for the Visualization Center analysis panel.
//
// Each test locks one wrong number that was found while re-checking every map:
//  * shot-map zone totals were counted on raw rows, so a goal tagged next to
//    its shot inflated the zone breakdown above the "Shots" row;
//  * own goals were declared by the shot map but removed by shot resolution;
//  * defensive success rate divided by actions that have no recorded result
//    (interceptions, clearances, blocks, recoveries);
//  * goal-kick completion showed 0% when no result was recorded at all.

import { describe, expect, it } from "vitest";
import { buildStatBlocks } from "@/components/matches/maps/center/viz-stats";
import { selectMapEvents } from "@/components/matches/maps/map-engine/select-map-events";
import { getMap } from "@/components/matches/maps/map-engine/map-registry";
import "@/components/matches/maps/maps";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

const ev = (p: Partial<OverlayEvent> & { id: string; event_type: string }): OverlayEvent =>
  ({
    outcome: "neutral",
    period: "first_half",
    minute: 10,
    second: 0,
    side: "own",
    player_id: "p1",
    x_start: 90,
    y_start: 50,
    x_end: null,
    y_end: null,
    metadata: null,
    ...p,
  }) as unknown as OverlayEvent;

const rowOf = (blocks: ReturnType<typeof buildStatBlocks>, label: string) =>
  blocks.flatMap((b) => b.rows).find((r) => r.label === label)?.value;

describe("shot map integrity", () => {
  const shotAndGoal = [
    ev({ id: "s1", event_type: "shot", outcome: "on_target" }),
    ev({ id: "g1", event_type: "goal", outcome: "neutral" }),
  ];

  it("counts a shot tagged with its goal once on the pitch and in the zones", () => {
    const def = getMap("shot-map")!;
    expect(selectMapEvents(shotAndGoal, def)).toHaveLength(1);
    const blocks = buildStatBlocks("attacking", shotAndGoal, "shot-map");
    expect(rowOf(blocks, "Shots")).toBe("1");
    expect(rowOf(blocks, "Goals")).toBe("1");
    expect(rowOf(blocks, "Final third")).toBe("1 · 100%");
  });

  it("still draws own goals, which are not shooting attempts", () => {
    const def = getMap("shot-map")!;
    const events = [...shotAndGoal, ev({ id: "og", event_type: "own_goal", x_start: 8 })];
    const shown = selectMapEvents(events, def);
    expect(shown).toHaveLength(2);
    expect(shown.some((e) => e.event_type === "own_goal")).toBe(true);
  });

  it("lists every shooter by name with the xG of each shot", () => {
    const events = [
      ev({ id: "a", event_type: "shot", player_id: "p1" }),
      ev({ id: "b", event_type: "shot", player_id: "p1", x_start: 80 }),
      ev({ id: "c", event_type: "shot", player_id: "p2" }),
    ];
    const names: Record<string, string> = { p1: "Ali", p2: "Omar" };
    const blocks = buildStatBlocks("attacking", events, "shot-map", (id) => names[id]);
    const by = blocks.find((b) => b.title === "Shots by Player");
    expect(by?.rows).toHaveLength(2);
    expect(by?.rows[0]!.label.startsWith("Ali (")).toBe(true);
    expect(by?.rows[0]!.value.startsWith("2 · ")).toBe(true);
  });
});

describe("defensive and goalkeeping rates", () => {
  it("measures success only over actions whose result was recorded", () => {
    const events = [
      ev({ id: "i1", event_type: "interception", outcome: "neutral" }),
      ev({ id: "c1", event_type: "clearance", outcome: "neutral" }),
      ev({ id: "d1", event_type: "duel", outcome: "successful" }),
      ev({ id: "d2", event_type: "duel", outcome: "unsuccessful" }),
    ];
    const blocks = buildStatBlocks("defensive", events, "defensive-actions-map");
    expect(rowOf(blocks, "Total actions")).toBe("4");
    expect(rowOf(blocks, "Contested actions")).toBe("2");
    expect(rowOf(blocks, "Success rate (contested)")).toBe("50%");
  });

  it("reports unrecorded goal-kick results instead of a false 0%", () => {
    const events = [ev({ id: "gk1", event_type: "goal_kick", outcome: "neutral" })];
    const blocks = buildStatBlocks("goalkeeping", events, "goalkeeper-actions-map");
    expect(rowOf(blocks, "Distribution completed")).toBe("Not recorded");
  });
});
