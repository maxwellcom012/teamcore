// Types shared between server and client for AI Staff Assistant.

export type AiAlertSeverity = "info" | "warning" | "critical";
export type AiAlertCategory =
  | "load_spike"
  | "monotony"
  | "absence_pattern"
  | "wellness_drop"
  | "corrective_lag";
export type AiAlertStatus = "open" | "acknowledged" | "snoozed" | "resolved";

export type AiEvidenceValue = string | number | boolean | null;
export type AiEvidence = Record<string, AiEvidenceValue>;

export type AiAlert = {
  id: string;
  severity: AiAlertSeverity;
  category: AiAlertCategory;
  player_id: string | null;
  title: string;
  summary: string;
  recommendation: string | null;
  evidence: AiEvidence;
  status: AiAlertStatus;
  acknowledged_by: string | null;
  acknowledged_at: string | null;
  snoozed_until: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  push_sent_at: string | null;
  created_at: string;
  updated_at: string;
  player_name?: string | null;
};

export type AiAssistantSettings = {
  srpe_spike_ratio: number;
  srpe_monotony_threshold: number;
  absence_count_14d: number;
  late_count_14d: number;
  wellness_drop_points: number;
  wellness_absolute_floor: number;
  corrective_lag_day: number;
  corrective_lag_pct: number;
  categories_enabled: AiAlertCategory[];
  push_min_severity: AiAlertSeverity;
  /** Open alerts older than this are closed automatically as expired. */
  stale_alert_days: number;
  /** Same player + category inside this window collapses to the newest alert. */
  dedupe_window_days: number;
};

export const CATEGORY_LABELS: Record<AiAlertCategory, string> = {
  load_spike: "Load spike",
  monotony: "Training monotony",
  absence_pattern: "Absence pattern",
  wellness_drop: "Wellness drop",
  corrective_lag: "Corrective lag",
};

export const SEVERITY_ORDER: Record<AiAlertSeverity, number> = {
  info: 0,
  warning: 1,
  critical: 2,
};
