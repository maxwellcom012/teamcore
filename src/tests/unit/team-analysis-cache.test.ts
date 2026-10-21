import { beforeEach, describe, expect, it, vi } from "vitest";
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc } }));
import { cachedTeamAnalysis } from "@/lib/team-analysis-cache.server";

describe("durable team analysis cache", () => {
  beforeEach(() => rpc.mockReset());
  it("reuses a ready summary without reading events or recomputing", async () => {
    rpc.mockResolvedValueOnce({ data: { state: "ready", payload: { passes: 10 } }, error: null });
    const compute = vi.fn();
    expect(await cachedTeamAnalysis("match", ["m1"], compute)).toEqual({ passes: 10 });
    expect(compute).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith("claim_team_analysis", { _key: expect.stringMatching(/^team-v3:[a-f0-9]{64}$/), _ids: ["m1"] });
  });
  it("recomputes when a concurrent source edit rejects publication", async () => {
    rpc.mockResolvedValueOnce({ data: { state: "claimed", token: "t1", revision: "r1" }, error: null })
      .mockResolvedValueOnce({ data: false, error: null })
      .mockResolvedValueOnce({ data: { state: "claimed", token: "t2", revision: "r2" }, error: null })
      .mockResolvedValueOnce({ data: true, error: null });
    const compute = vi.fn().mockResolvedValueOnce({ passes: 10 }).mockResolvedValueOnce({ passes: 11 });
    expect(await cachedTeamAnalysis("match", ["m1"], compute)).toEqual({ passes: 11 });
    expect(compute).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenLastCalledWith("commit_team_analysis", expect.objectContaining({ _revision: "r2", _payload: { passes: 11 } }));
  });
});