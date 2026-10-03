import type { ActivityDataset, ActivityEventRow } from "@/lib/activity.functions";

export interface UserSummary {
  userId: string;
  name: string;
  role: string | null;
  lastLogin: string | null;
  lastActive: string | null;
  sessions: number;
  activeDays: number;
  activeSeconds: number;
  pageViews: number;
  matchesViewed: number;
  reportsViewed: number;
  videosViewed: number;
}

const day = (iso: string) => iso.slice(0, 10);

/** Per-user usage. Active time comes only from heartbeats sent while the tab was in use. */
export function summarizeUsers(ds: ActivityDataset): UserSummary[] {
  const by = new Map<string, UserSummary & { days: Set<string>; matches: Set<string> }>();
  for (const u of ds.users) {
    by.set(u.id, {
      userId: u.id,
      name: u.name,
      role: u.role,
      lastLogin: null,
      lastActive: null,
      sessions: 0,
      activeDays: 0,
      activeSeconds: 0,
      pageViews: 0,
      matchesViewed: 0,
      reportsViewed: 0,
      videosViewed: 0,
      days: new Set(),
      matches: new Set(),
    });
  }
  for (const s of ds.sessions) {
    const u = by.get(s.user_id);
    if (!u) continue;
    u.sessions += 1;
    u.activeSeconds += s.active_seconds;
    if (s.active_seconds > 0) u.days.add(day(s.started_at));
    if (s.active_seconds > 0 && (!u.lastActive || s.last_activity_at > u.lastActive))
      u.lastActive = s.last_activity_at;
  }
  for (const e of ds.events) {
    const u = by.get(e.user_id);
    if (!u) continue;
    if (e.event_type === "login" && (!u.lastLogin || e.occurred_at > u.lastLogin))
      u.lastLogin = e.occurred_at;
    if (e.event_type === "page_view") {
      u.pageViews += 1;
      u.days.add(day(e.occurred_at));
      if (e.match_id) u.matches.add(e.match_id);
      if (e.feature && ["visualization", "analysis", "time-breakdown", "sequences"].includes(e.feature))
        u.reportsViewed += 1;
    }
    if (e.event_type === "clip_opened" || e.event_type === "video_opened") u.videosViewed += 1;
  }
  return [...by.values()].map(({ days, matches, ...rest }) => ({
    ...rest,
    activeDays: days.size,
    matchesViewed: matches.size,
  }));
}

export function countBy<T>(rows: T[], key: (r: T) => string | null | undefined) {
  const m = new Map<string, number>();
  for (const r of rows) {
    const k = key(r);
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

/** Unique active users per calendar day (UTC). */
export function dailyActiveUsers(ds: ActivityDataset, from: Date, to: Date) {
  const days = new Map<string, Set<string>>();
  for (let d = new Date(from); d < to; d.setUTCDate(d.getUTCDate() + 1)) days.set(day(d.toISOString()), new Set());
  for (const e of ds.events) if (e.event_type === "page_view") days.get(day(e.occurred_at))?.add(e.user_id);
  return [...days.entries()].map(([date, s]) => ({ date: date.slice(5), users: s.size }));
}

/** Average active seconds a page stays in use, from page_exit records. */
export function pageDurations(events: ActivityEventRow[]) {
  const m = new Map<string, { total: number; n: number }>();
  for (const e of events) {
    if (e.event_type !== "page_exit" || !e.page_name || e.duration_ms == null) continue;
    const v = m.get(e.page_name) ?? { total: 0, n: 0 };
    v.total += e.duration_ms;
    v.n += 1;
    m.set(e.page_name, v);
  }
  return m;
}

export const EVENT_LABEL: Record<string, string> = {
  login: "Login",
  logout: "Logout",
  session_start: "Session started",
  session_end: "Session ended",
  page_view: "Page view",
  page_exit: "Left page",
  match_opened: "Match opened",
  player_profile_opened: "Player profile opened",
  visualization_opened: "Visualization opened",
  sequence_opened: "Sequences opened",
  analysis_opened: "Analysis opened",
  tagging_opened: "Tagging workspace opened",
  video_opened: "Video opened",
  clip_opened: "Clip opened",
};

export function formatDuration(seconds: number) {
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}

export function toCsv(rows: (string | number | null)[][]) {
  return rows
    .map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\n");
}
