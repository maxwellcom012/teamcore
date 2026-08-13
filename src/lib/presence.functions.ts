import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";

export type PresenceStatus = "online" | "recent" | "today" | "offline" | "never";

export type PresenceRow = {
  playerId: string;
  playerName: string;
  jerseyNumber: number | null;
  profileId: string | null;
  lastSeenAt: string | null;
  lastPlatform: string | null;
  status: PresenceStatus;
  minutesSinceSeen: number | null;
  /** Activity on the selected date */
  dateSignals: number;
  dateFirstAt: string | null;
  dateLastAt: string | null;
  dateTimes: string[];
  wellnessSubmitted: boolean;
  srpeSubmitted: boolean;
  /** true when the player was online that day but skipped a pending survey */
  ignoredSurvey: boolean;
};

export type PresenceBoard = {
  date: string;
  generatedAt: string;
  rows: PresenceRow[];
  summary: {
    total: number;
    online: number;
    recent: number;
    offline: number;
    neverSeen: number;
    seenOnDate: number;
    ignoredSurvey: number;
  };
};

const ONLINE_MINUTES = 6;
const RECENT_MINUTES = 60;

function toDateKey(iso: string): string {
  return iso.slice(0, 10);
}

export const getPresenceBoard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { date?: string } | undefined) => ({
    date:
      typeof input?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.date)
        ? input.date
        : new Date().toISOString().slice(0, 10),
  }))
  .handler(async ({ data, context }): Promise<PresenceBoard> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "players.view",
      "players.manage",
      "wellness.view",
      "wellness.manage",
      "srpe.view",
      "srpe.manage",
    ]);

    const now = new Date();
    const date = data.date;
    const dayStart = `${date}T00:00:00.000Z`;
    const dayEnd = `${date}T23:59:59.999Z`;
    // 30-day window is enough context for "last seen"
    const since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

    const [playersRes, signalsRes, dateSignalsRes, wellnessRes, srpeRes] = await Promise.all([
      supabase
        .from("players")
        .select("id, full_name, jersey_number, profile_id")
        .is("deleted_at", null)
        .order("jersey_number", { ascending: true, nullsFirst: false }),
      supabase
        .from("presence_signals")
        .select("profile_id, player_id, occurred_at, platform")
        .gte("occurred_at", since)
        .order("occurred_at", { ascending: false })
        .limit(5000),
      supabase
        .from("presence_signals")
        .select("profile_id, player_id, occurred_at")
        .gte("occurred_at", dayStart)
        .lte("occurred_at", dayEnd)
        .order("occurred_at", { ascending: true })
        .limit(5000),
      supabase.from("wellness_submissions").select("player_id").eq("submission_date", date),
      supabase.from("srpe_submissions").select("player_id").eq("session_date", date),
    ]);

    if (playersRes.error) throw new Error(playersRes.error.message);

    type Signal = {
      profile_id: string;
      player_id: string | null;
      occurred_at: string;
      platform?: string | null;
    };

    const latestByProfile = new Map<string, Signal>();
    const latestByPlayer = new Map<string, Signal>();
    for (const s of (signalsRes.data ?? []) as Signal[]) {
      if (s.profile_id && !latestByProfile.has(s.profile_id)) latestByProfile.set(s.profile_id, s);
      if (s.player_id && !latestByPlayer.has(s.player_id)) latestByPlayer.set(s.player_id, s);
    }

    const dateByProfile = new Map<string, string[]>();
    const dateByPlayer = new Map<string, string[]>();
    for (const s of (dateSignalsRes.data ?? []) as Signal[]) {
      if (s.profile_id) {
        const arr = dateByProfile.get(s.profile_id) ?? [];
        arr.push(s.occurred_at);
        dateByProfile.set(s.profile_id, arr);
      }
      if (s.player_id) {
        const arr = dateByPlayer.get(s.player_id) ?? [];
        arr.push(s.occurred_at);
        dateByPlayer.set(s.player_id, arr);
      }
    }

    const wellnessDone = new Set((wellnessRes.data ?? []).map((r) => r.player_id as string));
    const srpeDone = new Set((srpeRes.data ?? []).map((r) => r.player_id as string));

    const roster = (playersRes.data ?? []) as Array<{
      id: string;
      full_name: string;
      jersey_number: number | null;
      profile_id: string | null;
    }>;

    const rows: PresenceRow[] = roster.map((p) => {
      const latest =
        (p.profile_id ? latestByProfile.get(p.profile_id) : undefined) ??
        latestByPlayer.get(p.id) ??
        null;
      const lastSeenAt = latest?.occurred_at ?? null;
      const minutes = lastSeenAt
        ? Math.max(0, Math.round((now.getTime() - new Date(lastSeenAt).getTime()) / 60000))
        : null;

      let status: PresenceStatus = "never";
      if (minutes !== null) {
        if (minutes <= ONLINE_MINUTES) status = "online";
        else if (minutes <= RECENT_MINUTES) status = "recent";
        else if (lastSeenAt && toDateKey(lastSeenAt) === toDateKey(now.toISOString()))
          status = "today";
        else status = "offline";
      }

      const times = [
        ...((p.profile_id ? dateByProfile.get(p.profile_id) : undefined) ?? []),
        ...(dateByPlayer.get(p.id) ?? []),
      ]
        .filter((v, i, a) => a.indexOf(v) === i)
        .sort();

      const wellnessSubmitted = wellnessDone.has(p.id);
      const srpeSubmitted = srpeDone.has(p.id);

      return {
        playerId: p.id,
        playerName: p.full_name,
        jerseyNumber: p.jersey_number,
        profileId: p.profile_id,
        lastSeenAt,
        lastPlatform: latest?.platform ?? null,
        status,
        minutesSinceSeen: minutes,
        dateSignals: times.length,
        dateFirstAt: times[0] ?? null,
        dateLastAt: times.length > 0 ? times[times.length - 1]! : null,
        dateTimes: times,
        wellnessSubmitted,
        srpeSubmitted,
        ignoredSurvey: times.length > 0 && (!wellnessSubmitted || !srpeSubmitted),
      };
    });

    const statusOrder: Record<PresenceStatus, number> = {
      online: 0,
      recent: 1,
      today: 2,
      offline: 3,
      never: 4,
    };
    rows.sort(
      (a, b) =>
        statusOrder[a.status] - statusOrder[b.status] || a.playerName.localeCompare(b.playerName),
    );

    return {
      date,
      generatedAt: now.toISOString(),
      rows,
      summary: {
        total: rows.length,
        online: rows.filter((r) => r.status === "online").length,
        recent: rows.filter((r) => r.status === "recent").length,
        offline: rows.filter((r) => r.status === "offline" || r.status === "today").length,
        neverSeen: rows.filter((r) => r.status === "never").length,
        seenOnDate: rows.filter((r) => r.dateSignals > 0).length,
        ignoredSurvey: rows.filter((r) => r.ignoredSurvey).length,
      },
    };
  });
