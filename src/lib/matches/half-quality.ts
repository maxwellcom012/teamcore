// Per-half data quality checklist for the Tagging Workspace.
//
// Read-only counting of what is actually stored: nothing is inferred and no
// value is filled in. The analyst sees, per half, how many tagged actions are
// missing the pieces the analysis engines need (start point, receiver on a
// passing action, a video moment) before the match is treated as ready.

import { receiverRequired } from "./receiver-requirement";

export interface HalfQualityInput {
  period?: string | null;
  event_type: string;
  x_start?: number | null;
  related_player_id?: string | null;
  video_start_ms?: number | null;
  side?: string | null;
}

export interface HalfQuality {
  period: string;
  total: number;
  missingStart: number;
  missingReceiver: number;
  missingVideo: number;
  /** True when every checked field is present on every event of the half. */
  clean: boolean;
}

const LABELS: Record<string, string> = {
  first_half: "First half",
  second_half: "Second half",
  extra_time_first: "Extra time 1",
  extra_time_second: "Extra time 2",
};

export function periodLabel(period: string): string {
  return LABELS[period] ?? period.replace(/_/g, " ");
}

export function summarizeHalfQuality(
  events: readonly HalfQualityInput[],
): HalfQuality[] {
  const map = new Map<string, HalfQuality>();
  for (const e of events) {
    const period = e.period ?? "unknown";
    const row =
      map.get(period) ??
      ({
        period,
        total: 0,
        missingStart: 0,
        missingReceiver: 0,
        missingVideo: 0,
        clean: true,
      } satisfies HalfQuality);
    row.total += 1;
    if (e.x_start == null) row.missingStart += 1;
    if (receiverRequired(e.event_type) && !e.related_player_id) row.missingReceiver += 1;
    if (e.video_start_ms == null) row.missingVideo += 1;
    map.set(period, row);
  }
  for (const row of map.values()) {
    row.clean = row.missingStart === 0 && row.missingReceiver === 0 && row.missingVideo === 0;
  }
  return [...map.values()].sort((a, b) => a.period.localeCompare(b.period));
}
