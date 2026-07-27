import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requirePermission } from "@/lib/require-permission";
import { z } from "zod";

// Tables included in a full backup. Order matters for restore (parents first).
// EXCLUDED intentionally:
//  - corrective_exercises / corrective_programs / corrective_program_exercises
//    (library — must remain immutable across backup/restore/reset)
//  - audit_logs / sync_queue / sync_conflicts / presence_signals /
//    wellness_push_dispatches (operational logs; not user data)
export const BACKUP_TABLES = [
  "seasons",
  "profiles",
  "roles",
  "permissions",
  "role_permissions",
  "user_roles",
  "module_settings",
  "site_settings",
  "auth_settings",
  "ai_assistant_settings",
  "wellness_questions",
  "players",
  "player_availability",
  "injuries",
  "attendance_sessions",
  "attendance_records",
  "wellness_submissions",
  "wellness_answers",
  "srpe_submissions",
  "matches",
  "match_squads",
  "match_participations",
  "match_events",
  "match_possessions",
  "match_player_stats",
  "match_time_breakdown_actions",
  "announcements",
  "notification_templates",
  "notification_schedules",
  "notifications",
  "corrective_assignments",
  "corrective_assignment_progress",
  "ai_alerts",
  "user_preferences",
  "push_subscriptions",
] as const;

export type BackupTable = (typeof BACKUP_TABLES)[number];

export interface FullBackup {
  version: 1;
  exportedAt: string;
  tables: Record<string, Record<string, unknown>[]>;
}

// ---------- EXPORT ----------
// Returns the backup as a JSON string to sidestep TanStack's serializer
// bailing on `Record<string, unknown>` — the client parses it back.
export const exportFullBackup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<string> => {
    await requirePermission(context.supabase, context.userId, "settings.manage");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const tables: Record<string, Record<string, unknown>[]> = {};
    for (const t of BACKUP_TABLES) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabaseAdmin.from(t as any) as any).select("*");
      if (error) throw new Error(`Failed to export ${t}: ${error.message}`);
      tables[t] = (data ?? []) as Record<string, unknown>[];
    }

    const backup: FullBackup = {
      version: 1,
      exportedAt: new Date().toISOString(),
      tables,
    };
    return JSON.stringify(backup);
  });

// ---------- RESTORE ----------
const RestoreInput = z.object({
  backup: z.object({
    version: z.literal(1),
    exportedAt: z.string(),
    tables: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
  }),
  mode: z.enum(["merge", "replace"]),
  password: z.string().min(1).optional(),
});

export const restoreFullBackup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => RestoreInput.parse(input))
  .handler(async ({ data, context }) => {
    await requirePermission(context.supabase, context.userId, "settings.manage");

    if (data.mode === "replace") {
      if (!data.password) throw new Error("Admin password required for replace mode");
      await verifyAdminPassword(context.userId, data.password);
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    if (data.mode === "replace") {
      const { error } = await supabaseAdmin.rpc("reset_club_data");
      if (error) throw new Error(`Reset failed: ${error.message}`);
    }

    let inserted = 0;
    for (const t of BACKUP_TABLES) {
      const rows = data.backup.tables[t];
      if (!rows || rows.length === 0) continue;
      // Upsert on primary key. Most tables use `id`; user_preferences uses `user_id`;
      // module_settings uses `module_key`; auth_settings/ai_assistant_settings use `id` (boolean singleton).
      const onConflict =
        t === "user_preferences" ? "user_id" : t === "module_settings" ? "module_key" : "id";
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabaseAdmin.from(t as any) as any).upsert(rows, { onConflict });
      if (error) throw new Error(`Failed to restore ${t}: ${error.message}`);
      inserted += rows.length;
    }

    return { ok: true, inserted };
  });

// ---------- RESET ----------
const ResetInput = z.object({ password: z.string().min(1), confirm: z.literal("RESET") });

export const resetAllData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ResetInput.parse(input))
  .handler(async ({ data, context }) => {
    await requirePermission(context.supabase, context.userId, "settings.manage");
    await verifyAdminPassword(context.userId, data.password);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("reset_club_data");
    if (error) throw new Error(`Reset failed: ${error.message}`);
    return { ok: true };
  });

// ---------- helpers ----------
async function verifyAdminPassword(userId: string, password: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: userRes, error: userErr } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (userErr || !userRes?.user?.email) throw new Error("Unable to resolve admin email");
  const email = userRes.user.email;

  const SUPABASE_URL = process.env.SUPABASE_URL!;
  const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY!;
  const { createClient } = await import("@supabase/supabase-js");
  const isolated = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (
          SUPABASE_PUBLISHABLE_KEY.startsWith("sb_") &&
          h.get("Authorization") === `Bearer ${SUPABASE_PUBLISHABLE_KEY}`
        ) {
          h.delete("Authorization");
        }
        h.set("apikey", SUPABASE_PUBLISHABLE_KEY);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
  const { error } = await isolated.auth.signInWithPassword({ email, password });
  if (error) throw new Error("Incorrect admin password");
}
