import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { attempt, fail, ok, StudioError, type Result } from "../../core/errors";
import type {
  CloudAuth,
  CloudSync,
  MatchSummary,
  StudioSession,
  TelestrationScene,
} from "../../core/contracts";
import type { Logger } from "../../core/logger";
import type { DesktopConfig } from "../../core/config";

const NOT_CONFIGURED = "The TeamCore connection is not set up on this computer yet.";

export function createSupabaseClient(config: DesktopConfig): SupabaseClient | null {
  if (!config.cloudEnabled) return null;
  return createClient(config.supabaseUrl, config.supabasePublishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: "teamcore-desktop-auth" },
  });
}

function toSession(data: {
  user: { id: string; email?: string | null } | null;
  access_token?: string;
}): StudioSession | null {
  if (!data.user || !data.access_token) return null;
  return { userId: data.user.id, email: data.user.email ?? null, accessToken: data.access_token };
}

/** Reuses the existing TeamCore accounts — no new auth system, no schema change. */
export function createCloudAuth(client: SupabaseClient | null, logger: Logger): CloudAuth {
  const log = logger.child("cloud:auth");
  return {
    id: "supabase-auth",
    configured() {
      return client !== null;
    },
    async currentSession(): Promise<Result<StudioSession | null>> {
      if (!client) return fail(new StudioError("config", "No client", NOT_CONFIGURED));
      return attempt("auth", "Your session could not be checked.", async () => {
        const { data, error } = await client.auth.getSession();
        if (error) throw error;
        return data.session ? toSession(data.session) : null;
      });
    },
    async signIn(email, password): Promise<Result<StudioSession>> {
      if (!client) return fail(new StudioError("config", "No client", NOT_CONFIGURED));
      const result = await attempt("auth", "Sign in failed. Check the email and password.", async () => {
        const { data, error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        const session = data.session ? toSession(data.session) : null;
        if (!session) throw new Error("No session returned");
        return session;
      });
      if (result.ok) log.info("Signed in", { userId: result.value.userId });
      return result;
    },
    async signOut(): Promise<Result<void>> {
      if (!client) return ok(undefined);
      return attempt("auth", "Sign out failed.", async () => {
        await client.auth.signOut();
      });
    },
  };
}

/** Read-only match lookup plus an offline-first outbox for saved scenes. */
export function createCloudSync(client: SupabaseClient | null, logger: Logger): CloudSync {
  const log = logger.child("cloud:sync");
  const outbox: TelestrationScene[] = [];

  return {
    id: "supabase-sync",
    async listMatches(limit = 30): Promise<Result<readonly MatchSummary[]>> {
      if (!client) return fail(new StudioError("config", "No client", NOT_CONFIGURED));
      return attempt("sync", "Matches could not be loaded.", async () => {
        const { data, error } = await client
          .from("matches")
          .select("id, opponent, match_date")
          .order("match_date", { ascending: false })
          .limit(limit);
        if (error) throw error;
        return (data ?? []).map((row) => ({
          id: String(row.id),
          label: String(row.opponent ?? "Match"),
          playedAt: row.match_date ? String(row.match_date) : null,
        }));
      });
    },
    queueScene(scene): Result<void> {
      outbox.push(scene);
      log.info("Scene queued for sync", { id: scene.id, pending: outbox.length });
      return ok(undefined);
    },
    pendingCount() {
      return outbox.length;
    },
    async flush(): Promise<Result<number>> {
      if (!client) return fail(new StudioError("config", "No client", NOT_CONFIGURED));
      if (outbox.length === 0) return ok(0);
      // Phase 2 wires this to the shared annotation store; the queue keeps the
      // analyst's work safe in the meantime.
      log.warn("Scene sync endpoint not enabled yet; keeping items queued", {
        pending: outbox.length,
      });
      return ok(0);
    },
  };
}
