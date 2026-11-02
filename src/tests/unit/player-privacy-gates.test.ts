// Player privacy gates — teammates' individual data must be unreachable
// through permissions the player role holds ("stats.view", "load.view").
import { describe, it, expect, vi } from "vitest";

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const chain = {
      middleware: () => chain,
      inputValidator: () => chain,
      handler: (fn: unknown) => fn,
    };
    return chain;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));

import { getPlayerStatisticsDataset } from "@/lib/player-statistics.functions";
import { getPlayerAnalysisDataset } from "@/lib/player-analysis.functions";
import { getDashboardOverview } from "@/lib/dashboard.functions";
import { getReadinessOverview, getMatchReadiness } from "@/lib/analysis-readiness.functions";
import {
  listSessionSrpe,
  getPlayerLoadAnalytics,
  getTeamLoadDashboard,
  getDailySrpeBoard,
} from "@/lib/srpe.functions";

type Handler = (input: { data?: unknown; context: unknown }) => Promise<unknown>;

/** Chainable query mock; every terminal awaits to `result`. */
function makeChain(result: unknown) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const chain: any = {};
  for (const m of [
    "select",
    "eq",
    "is",
    "or",
    "in",
    "order",
    "range",
    "limit",
    "gte",
    "lte",
    "upsert",
  ]) {
    chain[m] = () => chain;
  }
  chain.maybeSingle = () => Promise.resolve(result);
  chain.single = () => Promise.resolve(result);
  chain.then = (resolve: (v: unknown) => unknown) => resolve(result);
  return chain;
}

/** Supabase mock where the caller holds ONLY the given permission keys. */
function supabaseWith(heldKeys: string[], ownPlayerId: string | null = null) {
  const rpc = vi.fn((_name: string, args: { _permission_key?: string }) =>
    Promise.resolve({ data: heldKeys.includes(args._permission_key ?? ""), error: null }),
  );
  const from = vi.fn((table: string) =>
    makeChain(
      table === "players"
        ? { data: ownPlayerId ? { id: ownPlayerId } : null, error: null }
        : { data: [], error: null },
    ),
  );
  return { rpc, from };
}

const PLAYER_KEYS = [
  "stats.view",
  "load.view",
  "video_library.view",
  "srpe.submit",
  "wellness.submit",
  "corrective.complete",
];

describe("player privacy gates", () => {
  it("players cannot call the staff dashboard endpoint", async () => {
    const supabase = supabaseWith(PLAYER_KEYS, "own-player");
    await expect(
      (getDashboardOverview as unknown as Handler)({ context: { userId: "caller", supabase } }),
    ).rejects.toThrow("Forbidden");
    expect(supabase.from).not.toHaveBeenCalled();
  });
  it("getPlayerStatisticsDataset rejects a player asking for a teammate", async () => {
    const supabase = supabaseWith(PLAYER_KEYS, "own-player");
    await expect(
      (getPlayerStatisticsDataset as unknown as Handler)({
        data: { playerId: "teammate" },
        context: { userId: "caller", supabase },
      }),
    ).rejects.toThrow("Forbidden");
  });

  it("getPlayerStatisticsDataset still serves the player's own dataset", async () => {
    const supabase = supabaseWith(PLAYER_KEYS, "own-player");
    const result = (await (getPlayerStatisticsDataset as unknown as Handler)({
      data: { playerId: "own-player" },
      context: { userId: "caller", supabase },
    })) as { matches: unknown[]; participations: unknown[]; events: unknown[] };
    expect(result).toEqual({ matches: [], participations: [], events: [] });
  });

  it("getPlayerAnalysisDataset rejects a player (squad-wide dataset)", async () => {
    const supabase = supabaseWith(PLAYER_KEYS);
    await expect(
      (getPlayerAnalysisDataset as unknown as Handler)({
        data: undefined,
        context: { userId: "caller", supabase },
      }),
    ).rejects.toThrow("Forbidden");
  });

  it.each([
    ["getReadinessOverview", getReadinessOverview, undefined],
    ["getMatchReadiness", getMatchReadiness, { matchId: "m1" }],
  ])("%s rejects a stats.view-only caller", async (_name, fn, data) => {
    const supabase = supabaseWith(PLAYER_KEYS);
    await expect(
      (fn as unknown as Handler)({ data, context: { userId: "caller", supabase } }),
    ).rejects.toThrow("Forbidden");
  });

  it.each([
    ["listSessionSrpe", listSessionSrpe, { sessionId: "s1" }],
    ["getTeamLoadDashboard", getTeamLoadDashboard, undefined],
    ["getDailySrpeBoard", getDailySrpeBoard, { date: "2026-10-01" }],
  ])("%s rejects a load.view-only caller (teammate load data)", async (_name, fn, data) => {
    const supabase = supabaseWith(PLAYER_KEYS);
    await expect(
      (fn as unknown as Handler)({ data, context: { userId: "caller", supabase } }),
    ).rejects.toThrow("Forbidden");
  });

  it("getPlayerLoadAnalytics rejects a player asking for a teammate", async () => {
    const supabase = supabaseWith(PLAYER_KEYS, "own-player");
    await expect(
      (getPlayerLoadAnalytics as unknown as Handler)({
        data: { playerId: "teammate" },
        context: { userId: "caller", supabase },
      }),
    ).rejects.toThrow("Forbidden");
  });

  it("getPlayerLoadAnalytics still serves the player's own load", async () => {
    const supabase = supabaseWith(PLAYER_KEYS, "own-player");
    const result = await (getPlayerLoadAnalytics as unknown as Handler)({
      data: { playerId: "own-player" },
      context: { userId: "caller", supabase },
    });
    expect(result).toBeTruthy();
  });

  it("staff with stats.manage still pass the non-self gates", async () => {
    const supabase = supabaseWith(["stats.manage"], null);
    const result = (await (getPlayerStatisticsDataset as unknown as Handler)({
      data: { playerId: "any-player" },
      context: { userId: "staff", supabase },
    })) as { events: unknown[] };
    expect(result.events).toEqual([]);
  });
});
