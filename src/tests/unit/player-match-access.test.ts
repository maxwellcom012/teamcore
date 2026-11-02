import { describe, it, expect, vi } from "vitest";
import { requirePlayerMatchAccess, hasStaffVideoAccess } from "@/lib/player-match-access";

describe("canonical match authorization boundary", () => {
  it("uses the membership RPC without reading or truncating squad rows", async () => {
    const db = { rpc: vi.fn().mockResolvedValue({ data: true, error: null }), from: vi.fn() };
    await requirePlayerMatchAccess(db, "player-user", "match");
    expect(db.rpc).toHaveBeenCalledWith("player_match_access", {
      _user_id: "player-user",
      _match_id: "match",
    });
    expect(db.from).not.toHaveBeenCalled();
  });
  it.each([false, null])("denies an uncertified membership %s", async (data) => {
    await expect(
      requirePlayerMatchAccess({ rpc: vi.fn().mockResolvedValue({ data, error: null }) }, "u", "m"),
    ).rejects.toThrow("Forbidden");
  });
  it("fails closed on a membership error", async () => {
    await expect(
      requirePlayerMatchAccess(
        { rpc: vi.fn().mockResolvedValue({ data: true, error: new Error("offline") }) },
        "u",
        "m",
      ),
    ).rejects.toThrow("Forbidden");
  });
  it("a player library permission is not staff authorization", async () => {
    const db = {
      rpc: vi.fn((name: string) =>
        Promise.resolve({ data: name === "has_permission", error: null }),
      ),
    };
    expect(await hasStaffVideoAccess(db, "u")).toBe(false);
  });
});
