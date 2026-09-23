/** Match periods marked on the video timeline by the analyst. */
export type PeriodId = "first_half" | "second_half" | "extra_time_first" | "extra_time_second";

export const PERIOD_ORDER: readonly PeriodId[] = [
  "first_half",
  "second_half",
  "extra_time_first",
  "extra_time_second",
];

export const PERIOD_LABEL: Record<PeriodId, string> = {
  first_half: "1st half",
  second_half: "2nd half",
  extra_time_first: "ET 1",
  extra_time_second: "ET 2",
};

/** Kick-off time of each period inside this video file, in seconds. */
export type PeriodMarks = Partial<Record<PeriodId, number>>;

export interface PeriodRange {
  readonly id: PeriodId;
  readonly label: string;
  readonly startSeconds: number;
  readonly endSeconds: number;
}

/** Marked periods in video order; each ends where the next one starts. */
export function periodRanges(marks: PeriodMarks, durationSeconds: number): PeriodRange[] {
  const marked = PERIOD_ORDER.filter((id) => marks[id] != null)
    .map((id) => ({ id, start: marks[id] as number }))
    .sort((a, b) => a.start - b.start);
  return marked.map((entry, index) => ({
    id: entry.id,
    label: PERIOD_LABEL[entry.id],
    startSeconds: entry.start,
    endSeconds: marked[index + 1]?.start ?? durationSeconds,
  }));
}

export function periodAt(
  timeSeconds: number,
  marks: PeriodMarks,
  durationSeconds: number,
): PeriodId | null {
  const ranges = periodRanges(marks, durationSeconds);
  for (let i = ranges.length - 1; i >= 0; i -= 1) {
    const range = ranges[i]!;
    if (timeSeconds >= range.startSeconds) return range.id;
  }
  return null;
}

/** Timeline window for the selected scope ("full" = whole file). */
export function scopeWindow(
  scope: PeriodId | "full",
  marks: PeriodMarks,
  durationSeconds: number,
): { start: number; end: number } {
  if (scope === "full") return { start: 0, end: durationSeconds };
  const range = periodRanges(marks, durationSeconds).find((r) => r.id === scope);
  return range ? { start: range.startSeconds, end: range.endSeconds } : { start: 0, end: durationSeconds };
}
