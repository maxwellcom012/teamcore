// Phase 2 — Match Analysis event configuration (shared, isomorphic).
// Maps persisted configuration rows onto the single EventDef model used by the
// tagging engine. No React, no server imports: safe on both sides.

import type { EventConfigPayload, EventDef, EventMetadataField } from "./event-schema";
import type { OutcomeClassification } from "./outcome-classification";

export type EventMetadataFieldInput = EventMetadataField;

export interface EventCategoryRow {
  id: string;
  key: string;
  label: string;
  sort_order: number;
  is_system: boolean;
}

export interface EventTypeRow {
  id: string;
  key: string;
  label: string;
  category_key: string;
  is_enabled: boolean;
  is_visible: boolean;
  sort_order: number;
  hotkey: string | null;
  needs_start: boolean;
  needs_end: boolean;
  needs_receiver: boolean;
  needs_player: boolean;
  color_class: string;
  metadata_fields: EventMetadataField[];
  is_system: boolean;
  icon_key: string | null;
  needs_notes: boolean;
  outcome_required: boolean;
  supports_sequence: boolean;
}

export interface EventOutcomeRow {
  id: string;
  event_type_key: string;
  /** Stable key. Analytics depend on this, never on `label`. */
  value: string;
  label: string;
  is_enabled: boolean;
  sort_order: number;
  description?: string | null;
  is_positive?: boolean;
  is_negative?: boolean;
  counts_as_attempt?: boolean;
  counts_as_success?: boolean;
  counts_as_failure?: boolean;
  counts_as_goal?: boolean;
  counts_as_on_target?: boolean;
  counts_as_blocked?: boolean;
  /** Kept for historical readability only; never offered for new tagging. */
  is_legacy?: boolean;
}

export interface MatchEventConfig {
  categories: EventCategoryRow[];
  types: EventTypeRow[];
  outcomes: EventOutcomeRow[];
}

const bySort = <T extends { sort_order: number; label?: string }>(a: T, b: T) =>
  a.sort_order - b.sort_order || (a.label ?? "").localeCompare(b.label ?? "");

/** Outcome values a tagger may choose for an event (enabled options only). */
export function enabledOutcomes(config: MatchEventConfig, eventTypeKey: string): EventOutcomeRow[] {
  return config.outcomes
    .filter((o) => o.event_type_key === eventTypeKey && o.is_enabled)
    .sort(bySort);
}

function toClassification(o: EventOutcomeRow): OutcomeClassification {
  return {
    countsAsAttempt: o.counts_as_attempt !== false,
    countsAsSuccess: !!o.counts_as_success,
    countsAsFailure: !!o.counts_as_failure,
    countsAsGoal: !!o.counts_as_goal,
    countsAsOnTarget: !!o.counts_as_on_target,
    countsAsBlocked: !!o.counts_as_blocked,
    // A configured value with no analytical meaning at all stays "unknown" so
    // percentages never silently absorb it.
    known:
      !!o.counts_as_success ||
      !!o.counts_as_failure ||
      !!o.counts_as_goal ||
      !!o.counts_as_on_target ||
      !!o.counts_as_blocked ||
      (!o.is_legacy && o.value === "neutral"),
    legacy: !!o.is_legacy,
  };
}

function toDef(row: EventTypeRow, outcomes: EventOutcomeRow[]): EventDef {
  // Every configured value for this event, enabled or not — historical events
  // must keep their label and analytical meaning after an option is disabled.
  const all = outcomes.filter((o) => o.event_type_key === row.key).sort(bySort);
  const opts = all.filter((o) => o.is_enabled);
  // Events without configured results record a single neutral result — the
  // system never forces Successful/Unsuccessful onto an event.
  const values = opts.length ? opts.map((o) => o.value) : ["neutral"];
  return {
    type: row.key,
    label: row.label,
    category: row.category_key,
    ...(row.hotkey ? { hotkey: row.hotkey } : {}),
    needsStart: row.needs_start,
    needsEnd: row.needs_end,
    needsReceiver: row.needs_receiver,
    needsPlayer: row.needs_player,
    outcomes: values,
    colorClass: row.color_class,
    outcomeLabels: Object.fromEntries(all.map((o) => [o.value, o.label])),
    outcomeDescriptions: Object.fromEntries(
      all.filter((o) => o.description).map((o) => [o.value, o.description as string]),
    ),
    outcomeClassifications: Object.fromEntries(all.map((o) => [o.value, toClassification(o)])),
    metadataFields: Array.isArray(row.metadata_fields) ? row.metadata_fields : [],
    ...(row.icon_key ? { iconKey: row.icon_key } : {}),
    needsNotes: !!row.needs_notes,
    // A result is only ever required when configured options exist.
    outcomeRequired: !!row.outcome_required && opts.length > 0,
    supportsSequence: !!row.supports_sequence,
  };
}

/** Build the registry payload consumed by `applyEventConfig`. */
export function buildEventConfigPayload(config: MatchEventConfig): EventConfigPayload {
  const types = [...config.types].sort(bySort);
  const allEvents = types.map((t) => toDef(t, config.outcomes));
  const usableKeys = new Set(
    types.filter((t) => t.is_enabled && t.is_visible).map((t) => t.key),
  );
  const activeCategories = [...config.categories].sort(bySort);
  return {
    categories: activeCategories.map((c) => ({ key: c.key, label: c.label })),
    events: allEvents.filter((e) => usableKeys.has(e.type)),
    allEvents,
  };
}

/** Validation shared by the settings UI and the server functions. */
export const KEY_PATTERN = /^[a-z][a-z0-9_]{1,40}$/;

export function validateKey(key: string): string | null {
  if (!KEY_PATTERN.test(key))
    return "Key must be lowercase letters, numbers or underscores (2–41 chars) and start with a letter.";
  return null;
}
