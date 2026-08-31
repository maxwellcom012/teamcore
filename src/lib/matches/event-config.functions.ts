// Phase 2 — server functions for the Match Analysis event configuration.
// Reads are open to any signed-in staff member (the tagging workspace needs
// them); every write requires match_analysis.settings or settings.manage.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import {
  KEY_PATTERN,
  type EventCategoryRow,
  type EventMetadataFieldInput,
  type EventOutcomeRow,
  type EventTypeRow,
  type MatchEventConfig,
} from "./event-config.shared";

const MANAGE = ["match_analysis.settings", "settings.manage"];

const TYPE_COLUMNS =
  "id,key,label,category_key,is_enabled,is_visible,sort_order,hotkey,needs_start,needs_end,needs_receiver,needs_player,color_class,metadata_fields,is_system,icon_key,needs_notes,outcome_required,supports_sequence";

const OUTCOME_COLUMNS =
  "id,event_type_key,value,label,is_enabled,sort_order,description,is_positive,is_negative,counts_as_attempt,counts_as_success,counts_as_failure,counts_as_goal,counts_as_on_target,counts_as_blocked,is_legacy";

function assertKey(key: string) {
  if (!KEY_PATTERN.test(key)) throw new Error("Invalid key format");
}

function normalizeMetadata(fields: EventMetadataFieldInput[] | undefined) {
  if (!fields) return [];
  return fields
    .filter((f) => f.key && f.label)
    .map((f) => ({
      key: f.key,
      label: f.label,
      type: f.type,
      ...(f.options?.length ? { options: f.options } : {}),
      ...(f.required ? { required: true } : {}),
    }));
}

export const getMatchEventConfig = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MatchEventConfig> => {
    const { supabase } = context;
    const [cats, types, outcomes] = await Promise.all([
      supabase
        .from("match_event_categories")
        .select("id,key,label,sort_order,is_system")
        .order("sort_order"),
      supabase.from("match_event_types").select(TYPE_COLUMNS).order("sort_order"),
      supabase
        .from("match_event_outcome_options")
        .select(OUTCOME_COLUMNS)
        .order("sort_order"),
    ]);
    if (cats.error) throw new Error(cats.error.message);
    if (types.error) throw new Error(types.error.message);
    if (outcomes.error) throw new Error(outcomes.error.message);
    return {
      categories: (cats.data ?? []) as EventCategoryRow[],
      types: (types.data ?? []) as unknown as EventTypeRow[],
      outcomes: (outcomes.data ?? []) as EventOutcomeRow[],
    };
  });

export const upsertEventCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { key: string; label: string; sort_order?: number }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, MANAGE);
    assertKey(data.key);
    if (!data.label.trim()) throw new Error("Category name is required");
    const { data: existing } = await supabase
      .from("match_event_categories")
      .select("id")
      .eq("key", data.key)
      .maybeSingle();
    const payload = {
      label: data.label.trim(),
      sort_order: data.sort_order ?? 999,
      updated_by: userId,
    };
    const { error } = existing?.id
      ? await supabase.from("match_event_categories").update(payload).eq("id", existing.id)
      : await supabase
          .from("match_event_categories")
          .insert({ key: data.key, ...payload, is_system: false });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteEventCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { key: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, MANAGE);
    const { count } = await supabase
      .from("match_event_types")
      .select("key", { count: "exact", head: true })
      .eq("category_key", data.key);
    if ((count ?? 0) > 0) throw new Error("Category still has events assigned");
    const { error } = await supabase
      .from("match_event_categories")
      .delete()
      .eq("key", data.key)
      .eq("is_system", false);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Result option as edited in Match Analysis Settings. `value` is the stable
 *  key analytics depend on; `label` is free to rename at any time. */
export interface OutcomeOptionInput {
  value: string;
  label: string;
  is_enabled: boolean;
  sort_order?: number;
  description?: string | null;
  is_positive?: boolean;
  is_negative?: boolean;
  counts_as_attempt?: boolean;
  counts_as_success?: boolean;
  counts_as_failure?: boolean;
  counts_as_goal?: boolean;
  counts_as_on_target?: boolean;
  counts_as_blocked?: boolean;
  is_legacy?: boolean;
}

export interface EventTypeInput {
  key: string;
  label: string;
  category_key: string;
  is_enabled: boolean;
  is_visible: boolean;
  sort_order?: number;
  hotkey?: string | null;
  needs_start: boolean;
  needs_end: boolean;
  needs_receiver: boolean;
  needs_player: boolean;
  color_class?: string;
  icon_key?: string | null;
  needs_notes?: boolean;
  outcome_required?: boolean;
  supports_sequence?: boolean;
  metadata_fields?: EventMetadataFieldInput[];
  /** Result options for this event. An empty list means "no result required". */
  outcomes?: OutcomeOptionInput[];
}

export const upsertEventType = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: EventTypeInput) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, MANAGE);
    assertKey(data.key);
    if (!data.label.trim()) throw new Error("Event name is required");
    if (data.hotkey && data.hotkey.length !== 1) throw new Error("Shortcut must be one character");

    const { data: category } = await supabase
      .from("match_event_categories")
      .select("key")
      .eq("key", data.category_key)
      .maybeSingle();
    if (!category) throw new Error("Unknown category");

    const { data: existing } = await supabase
      .from("match_event_types")
      .select("id,is_system")
      .eq("key", data.key)
      .maybeSingle();

    const base = {
      label: data.label.trim(),
      category_key: data.category_key,
      is_enabled: data.is_enabled,
      is_visible: data.is_visible,
      hotkey: data.hotkey?.toLowerCase() || null,
      needs_start: data.needs_start,
      needs_end: data.needs_end,
      needs_receiver: data.needs_receiver,
      needs_player: data.needs_player,
      metadata_fields: normalizeMetadata(data.metadata_fields),
      icon_key: data.icon_key?.trim() || null,
      needs_notes: !!data.needs_notes,
      outcome_required: !!data.outcome_required,
      supports_sequence: !!data.supports_sequence,
      updated_by: userId,
      ...(data.color_class ? { color_class: data.color_class } : {}),
      ...(data.sort_order != null ? { sort_order: data.sort_order } : {}),
    };

    if (existing?.id) {
      const { error } = await supabase.from("match_event_types").update(base).eq("id", existing.id);
      if (error) throw new Error(error.message);
    } else {
      const { data: last } = await supabase
        .from("match_event_types")
        .select("sort_order")
        .order("sort_order", { ascending: false })
        .limit(1)
        .maybeSingle();
      const { error } = await supabase.from("match_event_types").insert({
        key: data.key,
        is_system: false,
        sort_order: data.sort_order ?? (last?.sort_order ?? 0) + 10,
        ...base,
      });
      if (error) throw new Error(error.message);
    }

    if (data.outcomes) {
      const keep = data.outcomes.map((o) => o.value);
      for (const o of data.outcomes) {
        if (!KEY_PATTERN.test(o.value)) throw new Error(`Invalid result value: ${o.value}`);
      }
      // Only remove options that no stored event actually uses.
      const { data: current } = await supabase
        .from("match_event_outcome_options")
        .select("id,value")
        .eq("event_type_key", data.key);
      for (const row of current ?? []) {
        if (keep.includes(row.value)) continue;
        const { count } = await supabase
          .from("match_events")
          .select("id", { count: "exact", head: true })
          .eq("event_type", data.key)
          .eq("outcome", row.value);
        if ((count ?? 0) > 0) {
          const { error } = await supabase
            .from("match_event_outcome_options")
            .update({ is_enabled: false, updated_by: userId })
            .eq("id", row.id);
          if (error) throw new Error(error.message);
        } else {
          const { error } = await supabase
            .from("match_event_outcome_options")
            .delete()
            .eq("id", row.id);
          if (error) throw new Error(error.message);
        }
      }
      let i = 0;
      for (const o of data.outcomes) {
        i += 10;
        const { error } = await supabase.from("match_event_outcome_options").upsert(
          {
            event_type_key: data.key,
            value: o.value,
            label: o.label.trim() || o.value,
            is_enabled: o.is_enabled,
            sort_order: o.sort_order ?? i,
            description: o.description?.trim() || null,
            is_positive: !!o.is_positive,
            is_negative: !!o.is_negative,
            counts_as_attempt: o.counts_as_attempt !== false,
            counts_as_success: !!o.counts_as_success,
            counts_as_failure: !!o.counts_as_failure,
            counts_as_goal: !!o.counts_as_goal,
            counts_as_on_target: !!o.counts_as_on_target,
            counts_as_blocked: !!o.counts_as_blocked,
            is_legacy: !!o.is_legacy,
            updated_by: userId,
          },
          { onConflict: "event_type_key,value" },
        );
        if (error) throw new Error(error.message);
      }
    }
    return { ok: true };
  });

export const setEventTypeFlags = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { key: string; is_enabled?: boolean; is_visible?: boolean }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, MANAGE);
    const patch = {
      updated_by: userId,
      ...(data.is_enabled != null ? { is_enabled: data.is_enabled } : {}),
      ...(data.is_visible != null ? { is_visible: data.is_visible } : {}),
    };
    const { error } = await supabase.from("match_event_types").update(patch).eq("key", data.key);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const reorderEventTypes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { keys: string[] }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, MANAGE);
    let order = 0;
    for (const key of data.keys) {
      order += 10;
      const { error } = await supabase
        .from("match_event_types")
        .update({ sort_order: order, updated_by: userId })
        .eq("key", key);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const deleteEventType = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { key: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, MANAGE);
    const { data: row } = await supabase
      .from("match_event_types")
      .select("key,is_system")
      .eq("key", data.key)
      .maybeSingle();
    if (!row) throw new Error("Event not found");
    if (row.is_system) throw new Error("Built-in events cannot be deleted — disable them instead");
    const { count } = await supabase
      .from("match_events")
      .select("id", { count: "exact", head: true })
      .eq("event_type", data.key);
    if ((count ?? 0) > 0)
      throw new Error("This event is used by tagged match data — disable it instead");
    const { error } = await supabase.from("match_event_types").delete().eq("key", data.key);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setOutcomeOptionEnabled = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; is_enabled: boolean }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, MANAGE);
    const { error } = await supabase
      .from("match_event_outcome_options")
      .update({ is_enabled: data.is_enabled, updated_by: userId })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------------------------------------------------------------------------
// Event Outcome Integrity — read-only diagnostic.
//
// Reports, per event type, how many stored events use each outcome value and
// whether that value still exists in the configuration. Nothing is written:
// orphaned historical values are surfaced, never repaired silently.
// ---------------------------------------------------------------------------

export interface OutcomeIntegrityRow {
  event_type: string;
  outcome: string;
  count: number;
  /** The value still exists as a configured option. */
  configured: boolean;
  /** Configured but no longer offered for new tagging. */
  legacy: boolean;
  label: string;
  /** Carries no verified football meaning for analytics. */
  unknown: boolean;
}

export const getEventOutcomeIntegrity = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<OutcomeIntegrityRow[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, MANAGE);

    const [{ data: options, error: optErr }, { data: events, error: evErr }] = await Promise.all([
      supabase.from("match_event_outcome_options").select(OUTCOME_COLUMNS),
      supabase
        .from("match_events")
        .select("event_type,outcome")
        .is("deleted_at", null)
        .limit(100000),
    ]);
    if (optErr) throw new Error(optErr.message);
    if (evErr) throw new Error(evErr.message);

    const optionMap = new Map<string, EventOutcomeRow>();
    for (const o of (options ?? []) as unknown as EventOutcomeRow[]) {
      optionMap.set(`${o.event_type_key}|${o.value}`, o);
    }

    const counts = new Map<string, number>();
    for (const e of events ?? []) {
      const key = `${e.event_type}|${e.outcome ?? ""}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    const rows: OutcomeIntegrityRow[] = [];
    for (const [key, count] of counts) {
      const [event_type = "", outcome = ""] = key.split("|");
      const opt = optionMap.get(key);
      const meaningful =
        !!opt &&
        (opt.counts_as_success ||
          opt.counts_as_failure ||
          opt.counts_as_goal ||
          opt.counts_as_on_target ||
          opt.counts_as_blocked ||
          (!opt.is_legacy && outcome === "neutral"));
      rows.push({
        event_type,
        outcome,
        count,
        configured: !!opt,
        legacy: !!opt?.is_legacy,
        label: opt?.label ?? outcome,
        unknown: !meaningful,
      });
    }
    rows.sort(
      (a, b) => a.event_type.localeCompare(b.event_type) || b.count - a.count,
    );
    return rows;
  });
