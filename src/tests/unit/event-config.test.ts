// Phase 2 — configurable event system. Verifies that the configuration layer
// drives the tagging registry (no parallel model) and that disabled/hidden
// events remain readable for historical matches.

import { beforeEach, describe, expect, it } from "vitest";
import {
  buildEventConfigPayload,
  validateKey,
  type MatchEventConfig,
  type EventTypeRow,
} from "@/lib/matches/event-config.shared";
import {
  applyEventConfig,
  EVENT_DEF_MAP,
  eventDefs,
  resetEventConfig,
} from "@/lib/matches/event-schema";

function type(over: Partial<EventTypeRow> & { key: string }): EventTypeRow {
  return {
    id: over.key,
    label: over.label ?? over.key,
    category_key: "passing",
    is_enabled: true,
    is_visible: true,
    sort_order: 10,
    hotkey: null,
    needs_start: false,
    needs_end: false,
    needs_receiver: false,
    needs_player: true,
    color_class: "bg-slate-500/15",
    metadata_fields: [],
    is_system: false,
    ...over,
  } as EventTypeRow;
}

function config(partial: Partial<MatchEventConfig>): MatchEventConfig {
  return {
    categories: [{ id: "c1", key: "passing", label: "Passing", sort_order: 10, is_system: true }],
    types: [],
    outcomes: [],
    ...partial,
  };
}

describe("configurable event system", () => {
  beforeEach(() => {
    resetEventConfig?.();
  });

  it("an event with no configured results records a single neutral result", () => {
    applyEventConfig(buildEventConfigPayload(config({ types: [type({ key: "clearance_x" })] })));
    expect(EVENT_DEF_MAP["clearance_x"]?.outcomes).toEqual(["neutral"]);
  });

  it("keeps successful / unsuccessful when configured", () => {
    applyEventConfig(
      buildEventConfigPayload(
        config({
          types: [type({ key: "pass_x" })],
          outcomes: [
            {
              id: "o1",
              event_type_key: "pass_x",
              value: "successful",
              label: "Successful",
              is_enabled: true,
              sort_order: 10,
            },
            {
              id: "o2",
              event_type_key: "pass_x",
              value: "unsuccessful",
              label: "Unsuccessful",
              is_enabled: true,
              sort_order: 20,
            },
          ],
        }),
      ),
    );
    expect(EVENT_DEF_MAP["pass_x"]?.outcomes).toEqual(["successful", "unsuccessful"]);
  });

  it("supports fully custom result sets", () => {
    applyEventConfig(
      buildEventConfigPayload(
        config({
          types: [type({ key: "shot_x" })],
          outcomes: [
            {
              id: "o1",
              event_type_key: "shot_x",
              value: "goal",
              label: "Goal",
              is_enabled: true,
              sort_order: 10,
            },
            {
              id: "o2",
              event_type_key: "shot_x",
              value: "blocked",
              label: "Blocked",
              is_enabled: true,
              sort_order: 20,
            },
            {
              id: "o3",
              event_type_key: "shot_x",
              value: "retired",
              label: "Retired",
              is_enabled: false,
              sort_order: 30,
            },
          ],
        }),
      ),
    );
    expect(EVENT_DEF_MAP["shot_x"]?.outcomes).toEqual(["goal", "blocked"]);
    expect(EVENT_DEF_MAP["shot_x"]?.outcomeLabels?.["goal"]).toBe("Goal");
  });

  it("hidden and disabled events stay out of the palette but remain readable", () => {
    applyEventConfig(
      buildEventConfigPayload(
        config({
          types: [
            type({ key: "visible_x" }),
            type({ key: "hidden_x", is_visible: false }),
            type({ key: "disabled_x", is_enabled: false }),
          ],
        }),
      ),
    );
    const palette = eventDefs().map((d) => d.type);
    expect(palette).toContain("visible_x");
    expect(palette).not.toContain("hidden_x");
    expect(palette).not.toContain("disabled_x");
    // Historical data must still resolve labels/colours.
    expect(EVENT_DEF_MAP["hidden_x"]?.label).toBe("hidden_x");
    expect(EVENT_DEF_MAP["disabled_x"]?.label).toBe("disabled_x");
  });

  it("carries player / receiver / location requirements into the registry", () => {
    applyEventConfig(
      buildEventConfigPayload(
        config({
          types: [
            type({
              key: "cross_x",
              needs_player: true,
              needs_receiver: true,
              needs_start: true,
              needs_end: true,
            }),
          ],
        }),
      ),
    );
    const def = EVENT_DEF_MAP["cross_x"]!;
    expect([def.needsPlayer, def.needsReceiver, def.needsStart, def.needsEnd]).toEqual([
      true,
      true,
      true,
      true,
    ]);
  });

  it("configuration changes replace the previous registry state", () => {
    applyEventConfig(buildEventConfigPayload(config({ types: [type({ key: "first_x" })] })));
    expect(eventDefs().map((d) => d.type)).toContain("first_x");
    applyEventConfig(buildEventConfigPayload(config({ types: [type({ key: "second_x" })] })));
    expect(eventDefs().map((d) => d.type)).toEqual(["second_x"]);
  });

  it("validates configuration keys", () => {
    expect(validateKey("build_up_pass")).toBeNull();
    expect(validateKey("Bad Key")).not.toBeNull();
    expect(validateKey("1bad")).not.toBeNull();
  });
});
