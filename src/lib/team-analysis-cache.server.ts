import type { Json } from "@/integrations/supabase/types";

// Durable leases deduplicate cold requests across users/Worker invocations.
// Revision checked both before read and atomically before publication.
export async function cachedTeamAnalysis<T>(key: string, ids: string[], compute: () => Promise<T>): Promise<T> {
  // Keys include authorized roster/filter scope and can exceed PostgreSQL's
  // btree entry limit. Persist a fixed-size digest, not the JSON description.
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  key = `team-v3:${Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("")}`;
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  for (let attempt = 0; attempt < 100; attempt++) {
    const { data, error } = await db.rpc("claim_team_analysis", { _key: key, _ids: ids });
    if (error) {
      console.error("[team-analysis] cache claim failed", error.code ?? "gateway", error.code ? error.message : "Backend gateway returned a non-JSON error");
      throw new Error("Analysis cache unavailable");
    }
    const claim = data as { state?: string; payload?: T; token?: string; revision?: string } | null;
    if (claim?.state === "ready" && claim.payload != null) return claim.payload;
    if (claim?.state === "claimed" && claim.token && claim.revision) {
      try {
        const result = await compute();
        const { data: committed, error: writeError } = await db.rpc("commit_team_analysis", { _key: key, _token: claim.token, _revision: claim.revision, _payload: JSON.parse(JSON.stringify(result)) as Json });
        if (writeError) {
          console.error("[team-analysis] cache commit failed", writeError.code ?? "gateway", writeError.code ? writeError.message : "Backend gateway returned a non-JSON error");
          throw new Error("Analysis cache unavailable");
        }
        if (committed) return result;
      } catch (error) {
        await db.from("team_analysis_cache").delete().eq("cache_key", key).eq("claim_token", claim.token);
        throw error;
      }
      // A concurrent edit invalidated the computation; never publish it.
      continue;
    }
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  throw new Error("Analysis is being updated. Please try again.");
}