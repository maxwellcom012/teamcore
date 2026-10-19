import { describe, it, expect, vi } from "vitest";

vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const chain = { middleware: () => chain, inputValidator: () => chain, handler: (fn: unknown) => fn };
  return chain;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
import { updateVideoLibrarySettings } from "@/lib/video-library-settings.functions";
import { upsertVideoSource, updateVideoSourceMeta, deleteVideoSource } from "@/lib/match-video.functions";

describe("video mutation authorization", () => {
  it.each([
    [updateVideoLibrarySettings, "video_library.settings"],
    [upsertVideoSource, "match_analysis.tag"],
    [updateVideoSourceMeta, "match_analysis.tag"],
    [deleteVideoSource, "match_analysis.tag"],
  ])("rejects a missing permission before any table write", async (fn, permission) => {
    const rpc = vi.fn().mockResolvedValue({ data: false, error: null });
    const from = vi.fn();
    const handler = fn as unknown as (input: unknown) => Promise<unknown>;
    await expect(handler({ data: {}, context: { userId: "caller", supabase: { rpc, from } } })).rejects.toThrow("Forbidden");
    expect(rpc).toHaveBeenCalledWith("has_permission", { _user_id: "caller", _permission_key: permission });
    expect(from).not.toHaveBeenCalled();
  });
});