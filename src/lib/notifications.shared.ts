export const NOTIFICATION_TYPES = [
  "wellness_reminder",
  "wellness_escalation",
  "srpe_reminder",
  "srpe_escalation",
  "corrective_assigned",
  "corrective_reminder",
  "corrective_escalation",
  "club_announcement",
  "custom",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_CHANNELS = ["push", "inapp", "email", "sms"] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export const NOTIFICATION_MODULE_KEYS = [
  "attendance",
  "wellness",
  "corrective",
  "srpe",
  "training_load",
  "gps",
] as const;
export type NotificationModuleKey = (typeof NOTIFICATION_MODULE_KEYS)[number];

export const DAYS_OF_WEEK: { value: number; label: string }[] = [
  { value: 0, label: "Sun" },
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
];

export type TemplateInput = {
  key: string;
  name: string;
  description: string | null;
  type: NotificationType;
  module_key: NotificationModuleKey | null;
  title_template: string;
  message_template: string;
  default_channels: NotificationChannel[];
  supported_variables: string[];
  is_active: boolean;
};

export type ScheduleInput = {
  name: string;
  type: NotificationType;
  module_key: NotificationModuleKey | null;
  template_id: string | null;
  reminder_times: string[]; // e.g. ["08:00","20:00"]
  days_of_week: number[];
  timezone: string | null;
  is_active: boolean;
};

/** Compute the next execution timestamp from reminder_times + days_of_week. */
export function computeNextExecution(
  reminderTimes: string[],
  daysOfWeek: number[],
  now: Date = new Date(),
): Date | null {
  if (!reminderTimes.length || !daysOfWeek.length) return null;
  const times = reminderTimes
    .map((t) => {
      const [h, m] = t.split(":").map((x) => Number.parseInt(x, 10));
      if (Number.isNaN(h) || Number.isNaN(m)) return null;
      return { h, m };
    })
    .filter((v): v is { h: number; m: number } => !!v)
    .sort((a, b) => a.h * 60 + a.m - (b.h * 60 + b.m));
  if (!times.length) return null;
  const days = new Set(daysOfWeek);
  for (let offset = 0; offset < 8; offset++) {
    const candidate = new Date(now);
    candidate.setDate(candidate.getDate() + offset);
    if (!days.has(candidate.getDay())) continue;
    for (const t of times) {
      const d = new Date(candidate);
      d.setHours(t.h, t.m, 0, 0);
      if (d > now) return d;
    }
  }
  return null;
}

export function formatFrequency(reminderTimes: string[], daysOfWeek: number[]): string {
  const times = reminderTimes.length ? reminderTimes.join(", ") : "—";
  const days =
    daysOfWeek.length === 7
      ? "Every day"
      : daysOfWeek.length === 0
        ? "No days"
        : daysOfWeek
            .slice()
            .sort((a, b) => a - b)
            .map((d) => DAYS_OF_WEEK[d]?.label ?? String(d))
            .join(", ");
  return `${days} · ${times}`;
}

/**
 * Compute the latest occurrence at or before `now` for a schedule.
 * Returns null if no matching (day, time) exists in the trailing week.
 */
export function computePreviousOccurrence(
  reminderTimes: string[],
  daysOfWeek: number[],
  now: Date = new Date(),
): Date | null {
  if (!reminderTimes.length || !daysOfWeek.length) return null;
  const times = reminderTimes
    .map((t) => {
      const [h, m] = t.split(":").map((x) => Number.parseInt(x, 10));
      if (Number.isNaN(h) || Number.isNaN(m)) return null;
      return { h, m };
    })
    .filter((v): v is { h: number; m: number } => !!v)
    .sort((a, b) => b.h * 60 + b.m - (a.h * 60 + a.m));
  if (!times.length) return null;
  const days = new Set(daysOfWeek);
  for (let offset = 0; offset < 8; offset++) {
    const candidate = new Date(now);
    candidate.setDate(candidate.getDate() - offset);
    if (!days.has(candidate.getDay())) continue;
    for (const t of times) {
      const d = new Date(candidate);
      d.setHours(t.h, t.m, 0, 0);
      if (d <= now) return d;
    }
  }
  return null;
}

/** Simple {{var}} placeholder substitution used by dispatcher + preview. */
export function renderTemplate(template: string, vars: Record<string, string>): string {
  if (!template) return "";
  return template.replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (_m, key: string) => {
    const v = vars[key];
    return v === undefined || v === null ? "" : String(v);
  });
}

/** Audience config JSON stored on notification_schedules.audience. */
export type ScheduleAudience = {
  user_ids?: string[];
  role_keys?: string[];
  all_players?: boolean;
  all_users?: boolean;
};

/** Deterministic dedupe key for one occurrence of a schedule. */
export function scheduleOccurrenceKey(scheduleId: string, occurrence: Date): string {
  return `sched:${scheduleId}:${occurrence.toISOString()}`;
}
