import type { Json } from "@/integrations/supabase/types";

const MAX_CACHE_BYTES = 1_500_000;
// Durable leases deduplicate cold requests across users/Worker invocations.
// Revision checked both before read and atomically before publication.
export async function cachedTeamAnalysis<T>(key: string, ids: string[], compute: () => Promise<T>): Promise<T> {
  // Keys include authorized roster/filter scope and can exceed PostgreSQL's
  // btree entry limit. Persist a fixed-size digest, not the JSON description.
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  key = `team-v3:${Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("")}`;
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  // Wait at most ~6s for another builder; then compute locally rather than
  // blocking the page (compute is cheap; the cache is an optimisation).
  for (let attempt = 0; attempt < 20; attempt++) {
    const { data, error } = await db.rpc("claim_team_analysis", { _key: key, _ids: ids });
    if (error) {
      console.error("[team-analysis] cache claim failed", error.code ?? "gateway", error.message);
      return compute();
    }
    const claim = data as { state?: string; payload?: T; token?: string; revision?: string } | null;
    if (claim?.state === "ready" && claim.payload != null) return claim.payload;
    if (claim?.state === "claimed" && claim.token && claim.revision) {
      let result: T;
      try {
        result = await compute();
      } catch (error) {
        await db.from("team_analysis_cache").delete().eq("cache_key", key).eq("claim_token", claim.token);
        throw error;
      }
      const serialised = JSON.stringify(result);
      // Very large payloads time out on write; serve them without persisting.
      if (serialised.length > MAX_CACHE_BYTES) {
        await db.from("team_analysis_cache").delete().eq("cache_key", key).eq("claim_token", claim.token);
        return result;
      }
      const { data: committed, error: writeError } = await db.rpc("commit_team_analysis", { _key: key, _token: claim.token, _revision: claim.revision, _payload: JSON.parse(serialised) as Json });
      if (writeError) {
        console.error("[team-analysis] cache commit failed", writeError.code ?? "gateway", writeError.message);
        await db.from("team_analysis_cache").delete().eq("cache_key", key).eq("claim_token", claim.token);
        return result;
      }
      // Concurrent edit invalidated it: still a correct-at-read result, just not published.
      if (!committed) return result;
      return result;
    }
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  return compute();
}