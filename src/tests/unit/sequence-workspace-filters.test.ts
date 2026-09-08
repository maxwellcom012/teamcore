// Phase 7.8 — Sequence Map / Event Map separation.
//
// The workspace filter bar must map 1:1 onto the engine filter, and the saved
// playlist model must behave predictably (add/remove/reorder/export).

import { describe, expect, it } from "vitest";

import {
  EMPTY_FILTER_STATE,
  isFilterActive,
  OUTCOME_OPTIONS,
  TYPE_OPTIONS,
  toSequenceFilter,
  type SequenceFilterState,
} from "@/components/matches/sequences/sequence-filters";
import { matchesSequenceFilter, type MatchSequence } from "@/lib/sequences";
import {
  addItem,
  containsRef,
  createPlaylist,
  moveItem,
  parsePlaylists,
  playbackEventIds,
  playlistExport,
  removeItem,
  renamePlaylist,
} from "@/lib/matches/clip-playlists";

const state = (patch: Partial<SequenceFilterState>): SequenceFilterState => ({
  ...EMPTY_FILTER_STATE,
  ...patch,
});

function seq(patch: Partial<MatchSequence> = {}): MatchSequence {
  const base = {
    sequence_id: "s1",
    match_id: "m1",
    period: "first_half",
    index: 1,
    start_event_id: "e1",
    end_event_id: "e3",
    start_time: { minute: 1, second: 0 },
    end_time: { minute: 1, second: 20 },
    start_reason: "throw_in",
    startKnown: true,
    end_reason: "shot",
    transition_status: "clean",
    event_ids: ["e1", "e2", "e3"],
    event_count: 3,
    players_involved: ["p1", "p2"],
    sequence_type: "build_up",
    outcome: "shot",
    metrics: {
      totalEvents: 3,
      onBallActions: 3,
      passes: 2,
      completedPasses: 2,
      unsuccessfulPasses: 0,
      undecidedPasses: 0,
      dribbles: 0,
      progressiveActions: 1,
      thirdsEntered: 1,
      finalThirdEntry: true,
      boxEntry: false,
      entryChannel: "central",
      shots: 1,
      shotsOnTarget: 0,
      goals: 0,
      startThird: "defensive",
      endThird: "attacking",
      startPoint: { x: 20, y: 50 },
      endPoint: { x: 90, y: 50 },
      missingSpatialData: false,
      durationSeconds: 20,
      timingReliable: true,
    },
    video: {
      status: "available",
      startMs: 0,
      endMs: 1000,
      sourceIds: ["v1"],
      eventsWithTiming: 3,
      totalEvents: 3,
    },
    confidence: { level: "high", reasons: [] },
    order: { confidence: "video", warnings: [], signals: {} },
    fast_attack: null,
  } as unknown as MatchSequence;
  return { ...base, ...patch } as MatchSequence;
}

describe("workspace filter state → engine filter", () => {
  it("does nothing when no filter is set", () => {
    expect(toSequenceFilter(EMPTY_FILTER_STATE)).toEqual({});
    expect(isFilterActive(EMPTY_FILTER_STATE)).toBe(false);
  });

  it("maps start zones onto pitch thirds", () => {
    expect(toSequenceFilter(state({ start: "third:defensive" })).startThirds).toEqual(["defensive"]);
    expect(toSequenceFilter(state({ start: "third:attacking" })).startThirds).toEqual(["attacking"]);
  });

  it("maps restart and regain starts onto the engine's own flags", () => {
    expect(toSequenceFilter(state({ start: "restart" })).restartOnly).toBe(true);
    expect(toSequenceFilter(state({ start: "regain" })).regainOnly).toBe(true);
  });

  it("groups build-up and transition onto the engine's types", () => {
    expect(toSequenceFilter(state({ type: "build_up" })).types).toEqual(["build_up", "gk_build_up"]);
    expect(toSequenceFilter(state({ type: "transition" })).types).toEqual([
      "transition_to_attack",
      "regain_to_attack",
    ]);
  });

  it("treats 'Shot' as any shot including a goal, and keeps 'Goal' exact", () => {
    expect(toSequenceFilter(state({ outcome: "shot" })).outcomes).toEqual([
      "shot",
      "shot_on_target",
      "goal",
    ]);
    expect(toSequenceFilter(state({ outcome: "goal" })).outcomes).toEqual(["goal"]);
    expect(toSequenceFilter(state({ outcome: "retained_stopped" })).outcomes).toEqual([
      "retained",
      "stopped",
    ]);
  });

  it("only offers types and outcomes the engine defines", () => {
    const validTypes = new Set(Object.keys(toSequenceFilter(state({})) ?? {}));
    expect(validTypes.size).toBe(0);
    expect(TYPE_OPTIONS.flatMap((t) => t.types).length).toBeGreaterThan(0);
    expect(OUTCOME_OPTIONS.flatMap((o) => o.outcomes).length).toBeGreaterThan(0);
  });

  it("maps characteristics onto minimum counts and boolean flags", () => {
    const f = toSequenceFilter(
      state({ characteristics: ["events5", "passes5", "box_entry", "goal"] }),
    );
    expect(f.minEvents).toBe(5);
    expect(f.minPasses).toBe(5);
    expect(f.boxEntry).toBe(true);
    expect(f.withGoal).toBe(true);
  });

  it("maps video availability onto the three honest states", () => {
    expect(toSequenceFilter(state({ video: "available" })).videoStatuses).toEqual(["available"]);
    expect(toSequenceFilter(state({ video: "incomplete" })).videoStatuses).toEqual(["incomplete"]);
    expect(toSequenceFilter(state({ video: "unavailable" })).videoStatuses).toEqual([
      "unavailable",
    ]);
  });
});

describe("engine honours the new pass-count and video filters", () => {
  it("filters by minimum pass count", () => {
    const s = seq();
    expect(matchesSequenceFilter(s, { minPasses: 2 })).toBe(true);
    expect(matchesSequenceFilter(s, { minPasses: 5 })).toBe(false);
  });

  it("filters by video status", () => {
    const s = seq();
    expect(matchesSequenceFilter(s, { videoStatuses: ["available"] })).toBe(true);
    expect(matchesSequenceFilter(s, { videoStatuses: ["unavailable"] })).toBe(false);
  });

  it("filters by start zone and player", () => {
    const s = seq();
    expect(matchesSequenceFilter(s, { startThirds: ["defensive"] })).toBe(true);
    expect(matchesSequenceFilter(s, { startThirds: ["attacking"] })).toBe(false);
    expect(matchesSequenceFilter(s, { playerIds: ["p2"] })).toBe(true);
    expect(matchesSequenceFilter(s, { playerIds: ["p9"] })).toBe(false);
  });
});

describe("saved playlists", () => {
  const seqItem = {
    kind: "sequence" as const,
    refId: "s1",
    eventIds: ["e1", "e2", "e3"],
    label: "#1 Build-up",
  };
  const eventItem = {
    kind: "event" as const,
    refId: "e9",
    eventIds: ["e9"],
    label: "Shot 61'",
  };

  it("creates a named playlist, falling back to a placeholder name", () => {
    expect(createPlaylist("Pressing wins").name).toBe("Pressing wins");
    expect(createPlaylist("   ").name).toBe("Untitled playlist");
    expect(renamePlaylist(createPlaylist("A"), "B").name).toBe("B");
  });

  it("adds sequences and events, and never the same reference twice", () => {
    let list = addItem(createPlaylist("P"), seqItem);
    list = addItem(list, eventItem);
    list = addItem(list, seqItem);
    expect(list.items).toHaveLength(2);
    expect(containsRef(list, "sequence", "s1")).toBe(true);
    expect(containsRef(list, "event", "nope")).toBe(false);
  });

  it("removes items and reorders clips within bounds", () => {
    let list = addItem(addItem(createPlaylist("P"), seqItem), eventItem);
    const moved = moveItem(list, list.items[1]!.id, -1);
    expect(moved.items.map((i) => i.refId)).toEqual(["e9", "s1"]);
    expect(moveItem(moved, moved.items[0]!.id, -1).items.map((i) => i.refId)).toEqual(["e9", "s1"]);
    list = removeItem(list, list.items[0]!.id);
    expect(list.items.map((i) => i.refId)).toEqual(["e9"]);
  });

  it("plays clips in playlist order across sequences and single events", () => {
    const list = addItem(addItem(createPlaylist("P"), seqItem), eventItem);
    expect(playbackEventIds(list)).toEqual(["e1", "e2", "e3", "e9"]);
  });

  it("exports the ordered clip list with its match", () => {
    const list = addItem(createPlaylist("Attacks"), seqItem);
    const out = playlistExport(list, "SFC vs OPP");
    expect(out.playlist).toBe("Attacks");
    expect(out.match).toBe("SFC vs OPP");
    expect(out.clips).toEqual([
      { order: 1, kind: "sequence", label: "#1 Build-up", eventIds: ["e1", "e2", "e3"] },
    ]);
  });

  it("survives corrupt stored data without throwing", () => {
    expect(parsePlaylists(null)).toEqual([]);
    expect(parsePlaylists("not json")).toEqual([]);
    expect(parsePlaylists('{"id":"x"}')).toEqual([]);
    expect(parsePlaylists('[{"id":"x","name":"n","items":[]}]')).toHaveLength(1);
  });
});
