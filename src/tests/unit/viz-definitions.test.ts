// Phase 6 — Match Visualization finalization guard.
//
// Every registered map must draw the same families the calculation engine
// counts: passing maps use the canonical pass taxonomy, defensive maps the
// canonical defensive/recovery taxonomy, and no map may redeclare them.

import { describe, expect, it } from "vitest";
import "@/components/matches/maps/maps";
import { getMap, listMaps } from "@/components/matches/maps/map-engine/map-registry";
import {
  DEFENSIVE_ACTION_TYPES,
  PASS_EVENT_TYPES,
  RECOVERY_EVENT_TYPES,
} from "@/lib/matches/action-taxonomy";

const types = (id: string) => [...(getMap(id)?.eventTypes ?? [])].sort();

describe("registered visualizations share the canonical definitions", () => {
  it("registers the Pass Matrix", () => {
    const map = getMap("pass-matrix-map");
    expect(map?.title).toBe("Pass Matrix");
    expect(types("pass-matrix-map")).toEqual([...PASS_EVENT_TYPES].sort());
  });

  it("pass network and passing maps use the canonical pass family", () => {
    for (const id of ["pass-network-map", "progressive-passes-map", "final-third-entries-map"]) {
      expect(types(id)).toEqual([...PASS_EVENT_TYPES].sort());
    }
  });

  it("defensive and recovery maps use the canonical defensive families", () => {
    expect(types("ball-recoveries-map")).toEqual([...RECOVERY_EVENT_TYPES].sort());
    const defensiveChannels = types("defensive-channels-map");
    for (const t of DEFENSIVE_ACTION_TYPES) expect(defensiveChannels).toContain(t);
  });

  it("every map declares a unique id, a title and at least one event type", () => {
    const ids = new Set<string>();
    for (const m of listMaps()) {
      expect(m.title.length).toBeGreaterThan(0);
      expect(m.eventTypes.length).toBeGreaterThan(0);
      expect(ids.has(m.id)).toBe(false);
      ids.add(m.id);
    }
  });
});
