// AI alert lifecycle — pure decision logic.
//
// The detection engine (ai-assistant-scan.server.ts) is untouched: it still
// decides WHAT is a risk. This module only decides which already-stored alerts
// no longer deserve a place in the open queue:
//
//   1. Stale — an open alert older than the configured window describes a
//      situation the staff never acted on and that the detectors have long
//      since re-evaluated. It is closed as expired, never deleted.
//   2. Superseded — the same player and the same category inside the dedupe
//      window is one situation, not many. Only the newest alert stays open.
//
// Nothing here invents data, changes a severity, or edits evidence values.

export type LifecycleAlert = {
  id: string;
  category: string;
  player_id: string | null;
  status: string;
  created_at: string;
};

export interface LifecycleSettings {
  /** Open alerts older than this are closed as expired. */
  staleAlertDays: number;
  /** Same player + category inside this window collapses to the newest alert. */
  dedupeWindowDays: number;
}

export const DEFAULT_LIFECYCLE_SETTINGS: LifecycleSettings = {
  staleAlertDays: 14,
  dedupeWindowDays: 7,
};

export interface LifecyclePlan {
  /** Closed because they aged out of the review window. */
  expired: string[];
  /** Closed because a newer alert covers the same player + category. */
  superseded: string[];
  /** Alerts that stay open. */
  kept: string[];
}

const DAY_MS = 86_400_000;

/** Stable grouping key: one situation per player per category. */
export function dedupeKeyOf(alert: LifecycleAlert): string {
  return `${alert.category}:${alert.player_id ?? "team"}`;
}

export function planAlertLifecycle(
  alerts: readonly LifecycleAlert[],
  settings: LifecycleSettings = DEFAULT_LIFECYCLE_SETTINGS,
  now: Date = new Date(),
): LifecyclePlan {
  const staleDays = Math.max(1, settings.staleAlertDays);
  const windowDays = Math.max(1, settings.dedupeWindowDays);
  const nowMs = now.getTime();

  const open = alerts.filter((a) => a.status === "open");
  const expired: string[] = [];
  const active: LifecycleAlert[] = [];

  for (const a of open) {
    const ageDays = (nowMs - new Date(a.created_at).getTime()) / DAY_MS;
    if (ageDays >= staleDays) expired.push(a.id);
    else active.push(a);
  }

  // Newest first, so the first alert of each group is the one that survives.
  const byRecency = [...active].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );

  const newestOfGroup = new Map<string, LifecycleAlert>();
  const superseded: string[] = [];
  const kept: string[] = [];

  for (const a of byRecency) {
    const key = dedupeKeyOf(a);
    const newest = newestOfGroup.get(key);
    if (!newest) {
      newestOfGroup.set(key, a);
      kept.push(a.id);
      continue;
    }
    const gapDays =
      (new Date(newest.created_at).getTime() - new Date(a.created_at).getTime()) / DAY_MS;
    // Inside the dedupe window it is the same situation as the newer alert.
    // Older than the window it is a separate, still-unreviewed instance, so it
    // stays open for the staff to see.
    if (gapDays <= windowDays) superseded.push(a.id);
    else kept.push(a.id);
  }

  return { expired, superseded, kept };
}

/** Keys of alerts that must not be re-created by the next scan. */
export function activeDedupeKeys(alerts: readonly LifecycleAlert[]): Set<string> {
  const keys = new Set<string>();
  for (const a of alerts) {
    if (a.status === "resolved") continue;
    keys.add(dedupeKeyOf(a));
  }
  return keys;
}
