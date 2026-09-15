// AI alert lifecycle — persistence.
// SERVER-ONLY: never import from a client-reachable module at top level.
//
// Applies the decisions taken in ./lifecycle.ts. Alerts are only ever CLOSED
// (status = resolved) with a machine-readable reason kept in evidence; nothing
// is deleted, and no detector logic runs here.

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  DEFAULT_LIFECYCLE_SETTINGS,
  planAlertLifecycle,
  type LifecycleAlert,
  type LifecycleSettings,
} from "./lifecycle";

export type LifecycleRunResult = {
  reviewed: number;
  expired: number;
  superseded: number;
  stillOpen: number;
};

export async function loadLifecycleSettings(): Promise<LifecycleSettings> {
  const { data } = await supabaseAdmin
    .from("ai_assistant_settings")
    .select("stale_alert_days, dedupe_window_days")
    .eq("id", true)
    .maybeSingle();
  const row = data as { stale_alert_days?: number; dedupe_window_days?: number } | null;
  return {
    staleAlertDays: row?.stale_alert_days ?? DEFAULT_LIFECYCLE_SETTINGS.staleAlertDays,
    dedupeWindowDays: row?.dedupe_window_days ?? DEFAULT_LIFECYCLE_SETTINGS.dedupeWindowDays,
  };
}

async function loadOpenAlerts(): Promise<LifecycleAlert[]> {
  const rows: LifecycleAlert[] = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabaseAdmin
      .from("ai_alerts")
      .select("id, category, player_id, status, created_at")
      .eq("status", "open")
      .order("created_at", { ascending: false })
      .range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const page = (data ?? []) as LifecycleAlert[];
    rows.push(...page);
    if (page.length < PAGE) break;
  }
  return rows;
}

async function closeAlerts(ids: string[], reason: "expired" | "superseded") {
  const CHUNK = 200;
  const now = new Date().toISOString();
  for (let i = 0; i < ids.length; i += CHUNK) {
    const slice = ids.slice(i, i + CHUNK);
    const { error } = await supabaseAdmin
      .from("ai_alerts")
      .update({ status: "resolved", resolved_at: now })
      .in("id", slice);
    if (error) throw new Error(error.message);
  }
  // The reason is recorded per alert so the queue stays auditable.
  for (let i = 0; i < ids.length; i += CHUNK) {
    const slice = ids.slice(i, i + CHUNK);
    const { data } = await supabaseAdmin
      .from("ai_alerts")
      .select("id, evidence")
      .in("id", slice);
    for (const row of (data ?? []) as Array<{ id: string; evidence: Record<string, unknown> }>) {
      await supabaseAdmin
        .from("ai_alerts")
        .update({
          evidence: { ...(row.evidence ?? {}), auto_closed: reason } as never,
        })
        .eq("id", row.id);
    }
  }
}

export async function runAiAlertLifecycle(): Promise<LifecycleRunResult> {
  const settings = await loadLifecycleSettings();
  const open = await loadOpenAlerts();
  const plan = planAlertLifecycle(open, settings);

  if (plan.expired.length) await closeAlerts(plan.expired, "expired");
  if (plan.superseded.length) await closeAlerts(plan.superseded, "superseded");

  return {
    reviewed: open.length,
    expired: plan.expired.length,
    superseded: plan.superseded.length,
    stillOpen: plan.kept.length,
  };
}

/** Dedupe keys the next scan must not re-create (open / acknowledged / snoozed). */
export async function loadActiveDedupeKeys(): Promise<Set<string>> {
  const { data } = await supabaseAdmin
    .from("ai_alerts")
    .select("id, category, player_id, status, created_at, evidence")
    .neq("status", "resolved");
  const keys = new Set<string>();
  for (const row of (data ?? []) as Array<
    LifecycleAlert & { evidence: Record<string, unknown> | null }
  >) {
    keys.add(`${row.category}:${row.player_id ?? "team"}`);
    const legacy = row.evidence?.dedupe_key;
    if (typeof legacy === "string" && legacy) keys.add(legacy);
  }
  return keys;
}
