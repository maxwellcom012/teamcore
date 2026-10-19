import { describe, expect, it, vi } from "vitest";
import { normalizeUserFilters, assertAccountRemoval, assertPermanentDeletion } from "@/lib/users-directory";

vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const chain = { middleware: () => chain, inputValidator: () => chain, handler: (fn: unknown) => fn };
  return chain;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
import { archiveUser, deleteUser, getUserDependencies, listUsers } from "@/lib/users.functions";

describe("user directory rules", () => {
  it.each([10,25,50])("accepts %i users per page", (pageSize) => expect(normalizeUserFilters({ pageSize }).pageSize).toBe(pageSize));
  it("clamps invalid pages and unsupported page sizes", () => expect(normalizeUserFilters({ page: -10, pageSize: 500 })).toMatchObject({ page: 1, pageSize: 25 }));
  it("preserves role and player filters before pagination", () => expect(normalizeUserFilters({ role: "coach", accountType: "players", page: 3 })).toMatchObject({ role: "coach", accountType: "players", page: 3 }));
  it("blocks self removal even when another admin exists", () => expect(() => assertAccountRemoval("a","a",true,2)).toThrow("own account"));
  it("protects the final active administrator", () => expect(() => assertAccountRemoval("a","b",true,0)).toThrow("last active administrator"));
  it("allows removal when another active administrator remains", () => expect(() => assertAccountRemoval("a","b",true,1)).not.toThrow());
  it("blocks deletion of a linked player", () => expect(() => assertPermanentDeletion([{ table: "players", count: 1 }])).toThrow("linked records"));
  it("blocks deletion of historical records", () => expect(() => assertPermanentDeletion([{ table: "matches", count: 2 }])).toThrow("linked records"));
  it("permits deletion with no dependencies", () => expect(() => assertPermanentDeletion([])).not.toThrow());
  it.each([[archiveUser,"users.manage"],[deleteUser,"users.manage"],[getUserDependencies,"users.manage"],[listUsers,"users.view"]])("denies unauthorized account operations before accessing data", async (fn, permission) => {
    const rpc = vi.fn().mockResolvedValue({ data: false, error: null });
    const from = vi.fn();
    await expect((fn as unknown as (input: unknown) => Promise<unknown>)({ data: { id: "b" }, context: { userId: "a", supabase: { rpc, from } } })).rejects.toThrow("Forbidden");
    expect(rpc).toHaveBeenCalledWith("has_permission", { _user_id: "a", _permission_key: permission });
    expect(from).not.toHaveBeenCalled();
  });
});