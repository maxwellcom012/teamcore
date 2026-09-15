// Client-safe server functions for the AI Staff Assistant module.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { AiAlert, AiAlertStatus, AiAssistantSettings } from "@/lib/ai-assistant.shared";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function requirePermission(supabase: any, userId: string, key: string) {
  const { data, error } = await supabase.rpc("has_permission", {
    _user_id: userId,
    _permission_key: key,
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error(`Forbidden: missing permission "${key}"`);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function requireModule(supabase: any, key: string) {
  const { data } = await supabase.rpc("is_module_active", { _module: key });
  if (!data) throw new Error("AI Assistant module is disabled");
}

export const listAiAlerts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (
      input:
        | {
            status?: AiAlertStatus | "all";
            limit?: number;
          }
        | undefined,
    ) => input ?? {},
  )
  .handler(async ({ data, context }): Promise<AiAlert[]> => {
    const { supabase, userId } = context;
    await requireModule(supabase, "ai_assistant");
    await requirePermission(supabase, userId, "ai.view");
    let q = supabase
      .from("ai_alerts")
      .select(
        "id, severity, category, player_id, title, summary, recommendation, evidence, status, acknowledged_by, acknowledged_at, snoozed_until, resolved_by, resolved_at, push_sent_at, created_at, updated_at",
      )
      .order("created_at", { ascending: false })
      .limit(data.limit ?? 100);
    if (data.status && data.status !== "all") q = q.eq("status", data.status);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return ((rows ?? []) as unknown as AiAlert[]).map((r) => ({
      ...r,
      player_name:
        ((r.evidence as Record<string, unknown> | null)?.player_name as
          | string
          | null
          | undefined) ?? null,
    }));
  });

export const updateAiAlertStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { id: string; action: "acknowledge" | "resolve" | "snooze"; snoozeHours?: number }) =>
      input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireModule(supabase, "ai_assistant");
    await requirePermission(supabase, userId, "ai.manage");
    const now = new Date().toISOString();
    const patch: {
      status?: AiAlertStatus;
      acknowledged_by?: string | null;
      acknowledged_at?: string | null;
      resolved_by?: string | null;
      resolved_at?: string | null;
      snoozed_until?: string | null;
    } = {};
    if (data.action === "acknowledge") {
      patch.status = "acknowledged";
      patch.acknowledged_by = userId;
      patch.acknowledged_at = now;
    } else if (data.action === "resolve") {
      patch.status = "resolved";
      patch.resolved_by = userId;
      patch.resolved_at = now;
    } else if (data.action === "snooze") {
      const hours = Math.max(1, Math.min(72, data.snoozeHours ?? 24));
      patch.status = "snoozed";
      patch.snoozed_until = new Date(Date.now() + hours * 3_600_000).toISOString();
    }
    const { error } = await supabase.from("ai_alerts").update(patch).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getAiAssistantSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AiAssistantSettings> => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "ai.view");
    const { data, error } = await supabase
      .from("ai_assistant_settings")
      .select("*")
      .eq("id", true)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data as AiAssistantSettings;
  });

export const updateAiAssistantSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: Partial<AiAssistantSettings>) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "ai.manage");
    const { error } = await supabase
      .from("ai_assistant_settings")
      .update({ ...data })
      .eq("id", true);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Acknowledge or resolve many alerts at once. Guarded by ai.manage. */
export const bulkUpdateAiAlertStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { ids: string[]; action: "acknowledge" | "resolve" }) => {
    if (!Array.isArray(input.ids) || input.ids.length === 0) throw new Error("No alerts selected");
    if (input.ids.length > 1000) throw new Error("Too many alerts selected at once");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireModule(supabase, "ai_assistant");
    await requirePermission(supabase, userId, "ai.manage");
    const now = new Date().toISOString();
    const patch =
      data.action === "acknowledge"
        ? { status: "acknowledged" as AiAlertStatus, acknowledged_by: userId, acknowledged_at: now }
        : { status: "resolved" as AiAlertStatus, resolved_by: userId, resolved_at: now };

    let updated = 0;
    const CHUNK = 200;
    for (let i = 0; i < data.ids.length; i += CHUNK) {
      const slice = data.ids.slice(i, i + CHUNK);
      const { error } = await supabase.from("ai_alerts").update(patch).in("id", slice);
      if (error) throw new Error(error.message);
      updated += slice.length;
    }
    return { ok: true, updated };
  });

/**
 * Alert housekeeping: close open alerts that aged out of the review window and
 * collapse duplicates of the same player + category to the newest one. The
 * detection rules are untouched — only the lifecycle of stored alerts changes.
 */
export const runAiAlertCleanupNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await requireModule(supabase, "ai_assistant");
    await requirePermission(supabase, userId, "ai.manage");
    const { runAiAlertLifecycle } = await import("@/lib/ai-alerts/lifecycle.server");
    return await runAiAlertLifecycle();
  });

/** Manually trigger a scan from the UI. Guarded by ai.manage. */
export const runAiAssistantScanNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await requireModule(supabase, "ai_assistant");
    await requirePermission(supabase, userId, "ai.manage");
    const { runAiAssistantScan } = await import("@/lib/ai-assistant-scan.server");
    return await runAiAssistantScan();
  });
