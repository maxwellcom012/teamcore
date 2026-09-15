// AI alert lifecycle: alerts age out and duplicates collapse, without any
// change to how alerts are detected.

import { describe, expect, it } from "vitest";
import {
  DEFAULT_LIFECYCLE_SETTINGS,
  activeDedupeKeys,
  dedupeKeyOf,
  planAlertLifecycle,
  type LifecycleAlert,
} from "@/lib/ai-alerts/lifecycle";

const NOW = new Date("2026-09-15T12:00:00.000Z");
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString();

function alert(p: Partial<LifecycleAlert> & { id: string }): LifecycleAlert {
  return {
    category: "monotony",
    player_id: "p1",
    status: "open",
    created_at: daysAgo(1),
    ...p,
  };
}

describe("planAlertLifecycle", () => {
  it("expires open alerts older than the stale window", () => {
    const plan = planAlertLifecycle(
      [alert({ id: "old", created_at: daysAgo(30) })],
      DEFAULT_LIFECYCLE_SETTINGS,
      NOW,
    );
    expect(plan.expired).toEqual(["old"]);
    expect(plan.kept).toEqual([]);
  });

  it("keeps only the newest alert per player and category", () => {
    const plan = planAlertLifecycle(
      [
        alert({ id: "new", created_at: daysAgo(1) }),
        alert({ id: "mid", created_at: daysAgo(3) }),
        alert({ id: "older", created_at: daysAgo(5) }),
      ],
      DEFAULT_LIFECYCLE_SETTINGS,
      NOW,
    );
    expect(plan.kept).toEqual(["new"]);
    expect(plan.superseded.sort()).toEqual(["mid", "older"]);
  });

  it("treats a different category or player as a different situation", () => {
    const plan = planAlertLifecycle(
      [
        alert({ id: "a" }),
        alert({ id: "b", category: "load_spike" }),
        alert({ id: "c", player_id: "p2" }),
        alert({ id: "d", player_id: null }),
      ],
      DEFAULT_LIFECYCLE_SETTINGS,
      NOW,
    );
    expect(plan.kept.sort()).toEqual(["a", "b", "c", "d"]);
    expect(plan.superseded).toEqual([]);
  });

  it("never touches resolved alerts", () => {
    const plan = planAlertLifecycle(
      [alert({ id: "done", status: "resolved", created_at: daysAgo(90) })],
      DEFAULT_LIFECYCLE_SETTINGS,
      NOW,
    );
    expect(plan.expired).toEqual([]);
    expect(plan.superseded).toEqual([]);
  });

  it("does not expire acknowledged or snoozed alerts", () => {
    const plan = planAlertLifecycle(
      [
        alert({ id: "ack", status: "acknowledged", created_at: daysAgo(60) }),
        alert({ id: "snz", status: "snoozed", category: "load_spike", created_at: daysAgo(60) }),
      ],
      DEFAULT_LIFECYCLE_SETTINGS,
      NOW,
    );
    expect(plan.expired).toEqual([]);
  });

  it("keys team-wide alerts separately from player alerts", () => {
    expect(dedupeKeyOf(alert({ id: "x", player_id: null }))).toBe("monotony:team");
    expect(dedupeKeyOf(alert({ id: "y" }))).toBe("monotony:p1");
  });

  it("blocks re-creating a situation that is still on the staff queue", () => {
    const keys = activeDedupeKeys([
      alert({ id: "a", status: "acknowledged" }),
      alert({ id: "b", status: "resolved", category: "load_spike" }),
    ]);
    expect(keys.has("monotony:p1")).toBe(true);
    expect(keys.has("load_spike:p1")).toBe(false);
  });
});
