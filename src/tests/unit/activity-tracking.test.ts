import { describe, expect, it } from "vitest";
import { describeRoute } from "@/lib/activity/route-describer";
import { parseUserAgent, safeRoute } from "@/lib/activity/tracker";
import { summarizeUsers } from "@/lib/activity/aggregate";
import type { ActivityDataset } from "@/lib/activity.functions";

const M = "927bbef4-957c-437a-b79e-40b8e890514b";
describe("activity tracking", () => {
  it("strips query strings and hashes", () => {
    expect(safeRoute("/reset?token=abc#x")).toBe("/reset");
  });
  it("describes match sub-pages with entity + domain events", () => {
    const d = describeRoute("/_authenticated/matches/$id/visualization", { id: M });
    expect(d.base.matchId).toBe(M);
    expect(d.base.pageName).toBe("Match Visualization");
    expect(d.domain.map((x) => x.eventType)).toEqual(["match_opened", "visualization_opened"]);
  });
  it("describes player profile and plain pages", () => {
    expect(describeRoute("/_authenticated/players/$id/", { id: M }).domain[0]!.eventType).toBe("player_profile_opened");
    expect(describeRoute("/_authenticated/dashboard", {}).base.pageName).toBe("Dashboard");
  });
  it("parses devices", () => {
    expect(parseUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17) Safari").device_type).toBe("mobile");
    expect(parseUserAgent("Mozilla/5.0 (Windows NT 10.0) Chrome/120").operating_system).toBe("Windows");
  });
  it("counts only active sessions toward active days and time", () => {
    const ds: ActivityDataset = {
      users: [{ id: "u", name: "P", email: null, role: "player", playerId: null }],
      sessions: [
        { id: "s1", user_id: "u", user_role: "player", started_at: "2026-10-01T09:00:00Z", last_activity_at: "2026-10-01T09:30:00Z", ended_at: null, end_reason: null, active_seconds: 600, device_type: null, browser: null, operating_system: null },
        { id: "s2", user_id: "u", user_role: "player", started_at: "2026-10-02T09:00:00Z", last_activity_at: "2026-10-02T09:00:00Z", ended_at: null, end_reason: null, active_seconds: 0, device_type: null, browser: null, operating_system: null },
      ],
      events: [], matches: {}, players: {}, truncated: false,
    };
    const [u] = summarizeUsers(ds);
    expect(u!.activeSeconds).toBe(600);
    expect(u!.activeDays).toBe(1);
  });
});
