// Shared open/close window logic for the session RPE survey.
// Used by the player-facing queue/submit server functions and by the
// reminder cron hook so both agree on exactly when a survey is open.

export type SrpeCloseMode = "fixed_hours" | "end_of_day";

export type SrpeWindowConfig = {
  /** Minutes after the session END before the survey opens. */
  delay_minutes: number;
  /** How long the survey stays open when close_mode is "fixed_hours". */
  cutoff_hours: number;
  /** "end_of_day" closes at midnight of the session day, club time. */
  close_mode: SrpeCloseMode;
  reminder_enabled: boolean;
  reminder_interval_minutes: number;
};

/** Club-local timezone used for day boundaries and displayed times. */
export const CLUB_TIMEZONE = "Africa/Nairobi";

export const DEFAULT_SRPE_WINDOW: SrpeWindowConfig = {
  delay_minutes: 0,
  cutoff_hours: 12,
  close_mode: "end_of_day",
  reminder_enabled: true,
  reminder_interval_minutes: 10,
};

/** Offset (ms) to add to a club-local wall time to get the UTC instant. */
function tzOffsetMs(instant: number, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = dtf.formatToParts(new Date(instant));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? "0");
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") % 24,
    get("minute"),
    get("second"),
  );
  return asUtc - instant;
}

/** Last instant of `dateIso` (YYYY-MM-DD) in the club timezone. */
export function endOfClubDay(dateIso: string, timeZone: string = CLUB_TIMEZONE): number {
  const naive = new Date(dateIso + "T23:59:59.999Z").getTime();
  // Two passes settle DST edges.
  let utc = naive - tzOffsetMs(naive, timeZone);
  utc = naive - tzOffsetMs(utc, timeZone);
  return utc;
}

export function normalizeSrpeWindow(raw: unknown): SrpeWindowConfig {
  const v = (raw ?? {}) as Partial<SrpeWindowConfig>;
  const delay = Number(v.delay_minutes);
  const cutoff = Number(v.cutoff_hours);
  const interval = Number(v.reminder_interval_minutes);
  return {
    delay_minutes:
      Number.isFinite(delay) && delay >= 0
        ? Math.min(24 * 60, Math.round(delay))
        : DEFAULT_SRPE_WINDOW.delay_minutes,
    cutoff_hours:
      Number.isFinite(cutoff) && cutoff > 0
        ? Math.min(24 * 14, Math.round(cutoff))
        : DEFAULT_SRPE_WINDOW.cutoff_hours,
    close_mode: v.close_mode === "fixed_hours" ? "fixed_hours" : "end_of_day",
    reminder_enabled: v.reminder_enabled === undefined ? true : !!v.reminder_enabled,
    reminder_interval_minutes:
      Number.isFinite(interval) && interval >= 10
        ? Math.min(24 * 60, Math.round(interval))
        : DEFAULT_SRPE_WINDOW.reminder_interval_minutes,
  };
}

/** Open/close instants for a session's RPE survey. */
export function srpeWindowFor(
  session: {
    session_date: string;
    ended_at?: string | null;
    /** Admin override: keeps the survey open until this instant. */
    srpe_reopened_until?: string | null;
  },
  win: SrpeWindowConfig,
): { opensAt: number; closesAt: number } {
  const reopened = session.srpe_reopened_until
    ? new Date(session.srpe_reopened_until).getTime()
    : null;
  const withReopen = (w: { opensAt: number; closesAt: number }) =>
    reopened && Number.isFinite(reopened) && reopened > w.closesAt
      ? { opensAt: w.opensAt, closesAt: reopened }
      : w;
  if (session.ended_at) {
    const opensAt = new Date(session.ended_at).getTime() + win.delay_minutes * 60_000;
    const closesAt =
      win.close_mode === "end_of_day"
        ? endOfClubDay(session.session_date)
        : opensAt + win.cutoff_hours * 3_600_000;
    // Never close before it opens (e.g. a session ending just before midnight).
    return withReopen({ opensAt, closesAt: Math.max(closesAt, opensAt + 60_000) });
  }
  // Legacy sessions with a manual duration and no recorded end time: open now,
  // close at the end of the session day.
  return withReopen({ opensAt: 0, closesAt: endOfClubDay(session.session_date) });
}
