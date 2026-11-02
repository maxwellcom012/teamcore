import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type DashboardOverview = {
  players: { total: number; available: number; unavailable: number };
  corrective: { active_assignments: number; overdue_assignments: number };
  injuries: { active: number; recovering: number };
  wellness: { submitted_today: number; completion_rate_today: number };
  attendance: { latest_session_rate: number | null };
  notifications: { unread_count: number };
  recent_matches: Array<{
    id: string;
    opponent_name: string;
    kickoff_at: string;
    venue_type: string;
    score_own: number | null;
    score_opponent: number | null;
  }>;
  srpe: { submitted_today: number };
  recent_activity: Array<{
    at: string;
    type: string;
    title: string;
    detail?: string;
  }>;
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export const getDashboardOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<DashboardOverview> => {
    const { supabase, userId } = context;
    // Match the existing staff-dashboard boundary at the callable endpoint.
    // Player dashboards already use separate self-scoped functions.
    let staff = false;
    for (const key of ["admin", "coach", "analyst", "staff"]) {
      const { data: allowed, error } = await supabase.rpc("has_role", {
        _user_id: userId,
        _role_key: key,
      });
      if (error) throw new Error("Authorization unavailable");
      if (allowed) {
        staff = true;
        break;
      }
    }
    if (!staff) throw new Error("Forbidden: staff dashboard only");
    const today = todayIso();

    // Players — total (non-deleted)
    const playersRes = await supabase
      .from("players")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null);
    const totalPlayers = playersRes.count ?? 0;

    // Current availability rows (effective_to is null = currently in-force)
    const currentAvailRes = await supabase
      .from("player_availability")
      .select("state")
      .is("deleted_at", null)
      .is("effective_to", null);
    let available = 0;
    let unavailable = 0;
    (currentAvailRes.data ?? []).forEach((row) => {
      if (row.state === "available") available += 1;
      else unavailable += 1;
    });

    // Corrective assignments: active + overdue
    const activeAssignRes = await supabase
      .from("corrective_assignments")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null)
      .in("status", ["pending", "in_progress"]);
    const activeAssignments = activeAssignRes.count ?? 0;

    const overdueAssignRes = await supabase
      .from("corrective_assignments")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null)
      .in("status", ["pending", "in_progress"])
      .lt("end_date", today)
      .not("end_date", "is", null);
    const overdueAssignments = overdueAssignRes.count ?? 0;

    // Injuries: active + recovering
    const activeInjRes = await supabase
      .from("injuries")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null)
      .eq("status", "active");
    const recoveringInjRes = await supabase
      .from("injuries")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null)
      .eq("status", "recovering");

    // Wellness submitted today
    const wellnessTodayRes = await supabase
      .from("wellness_submissions")
      .select("player_id")
      .eq("submission_date", today);
    const submittedToday = new Set((wellnessTodayRes.data ?? []).map((r) => r.player_id)).size;
    const completionRate = totalPlayers > 0 ? Math.round((submittedToday / totalPlayers) * 100) : 0;

    // Latest attendance session -> present rate
    const latestSessionRes = await supabase
      .from("attendance_sessions")
      .select("id, title, session_date")
      .is("deleted_at", null)
      .order("session_date", { ascending: false })
      .limit(1)
      .maybeSingle();

    let latestSessionRate: number | null = null;
    if (latestSessionRes.data) {
      const recs = await supabase
        .from("attendance_records")
        .select("status")
        .eq("session_id", latestSessionRes.data.id);
      const rows = recs.data ?? [];
      if (rows.length > 0) {
        const present = rows.filter((r) => r.status === "present").length;
        latestSessionRate = Math.round((present / rows.length) * 100);
      }
    }

    // Unread notifications for current user
    const unreadRes = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("recipient_user_id", userId)
      .is("opened_at", null);
    const unreadCount = unreadRes.count ?? 0;

    // Recent activity — pull small windows from each source, then merge.
    const [recentInjuries, recentAssignments, recentSessions, recentAnnouncements] =
      await Promise.all([
        supabase
          .from("injuries")
          .select("id, injury_type, status, created_at, actual_return_date, updated_at")
          .is("deleted_at", null)
          .order("updated_at", { ascending: false })
          .limit(5),
        supabase
          .from("corrective_assignments")
          .select("id, status, created_at, updated_at, completion_pct")
          .is("deleted_at", null)
          .order("updated_at", { ascending: false })
          .limit(5),
        supabase
          .from("attendance_sessions")
          .select("id, title, session_date, session_type, created_at")
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .limit(5),
        supabase
          .from("announcements")
          .select("id, title, published_at")
          .is("deleted_at", null)
          .not("published_at", "is", null)
          .order("published_at", { ascending: false })
          .limit(5),
      ]);

    type Activity = DashboardOverview["recent_activity"][number];
    const activity: Activity[] = [];

    (recentInjuries.data ?? []).forEach((r) => {
      if (r.status === "resolved" && r.actual_return_date) {
        activity.push({
          at: r.updated_at,
          type: "injury.resolved",
          title: "Injury resolved",
          detail: r.injury_type,
        });
      } else {
        activity.push({
          at: r.created_at,
          type: "injury.created",
          title: "Injury reported",
          detail: r.injury_type,
        });
      }
    });

    (recentAssignments.data ?? []).forEach((r) => {
      if (r.status === "completed") {
        activity.push({
          at: r.updated_at,
          type: "corrective.completed",
          title: "Corrective assignment completed",
        });
      } else {
        activity.push({
          at: r.created_at,
          type: "corrective.created",
          title: "Corrective assignment created",
        });
      }
    });

    (recentSessions.data ?? []).forEach((r) => {
      activity.push({
        at: r.created_at,
        type: "attendance.session_created",
        title: r.title,
        detail: `${r.session_type} · ${r.session_date}`,
      });
    });

    if (submittedToday > 0) {
      activity.push({
        at: new Date().toISOString(),
        type: "wellness.submissions_today",
        title: `${submittedToday} wellness submission${submittedToday === 1 ? "" : "s"} today`,
        detail: `${completionRate}% squad completion`,
      });
    }

    (recentAnnouncements.data ?? []).forEach((r) => {
      if (r.published_at) {
        activity.push({
          at: r.published_at,
          type: "announcement.published",
          title: "Announcement published",
          detail: r.title,
        });
      }
    });

    const [matchesRes, srpeTodayRes] = await Promise.all([
      supabase
        .from("matches")
        .select("id, opponent_name, kickoff_at, venue_type, score_own, score_opponent")
        .is("deleted_at", null)
        .eq("status", "completed")
        .order("kickoff_at", { ascending: false })
        .limit(5),
      supabase.from("srpe_submissions").select("player_id").gte("created_at", `${today}T00:00:00Z`),
    ]);
    const srpeToday = new Set((srpeTodayRes.data ?? []).map((r) => r.player_id)).size;

    activity.sort((a, b) => (a.at < b.at ? 1 : -1));

    return {
      players: { total: totalPlayers, available, unavailable },
      corrective: {
        active_assignments: activeAssignments,
        overdue_assignments: overdueAssignments,
      },
      injuries: {
        active: activeInjRes.count ?? 0,
        recovering: recoveringInjRes.count ?? 0,
      },
      wellness: {
        submitted_today: submittedToday,
        completion_rate_today: completionRate,
      },
      attendance: { latest_session_rate: latestSessionRate },
      notifications: { unread_count: unreadCount },
      recent_activity: activity.slice(0, 8),
      recent_matches: matchesRes.data ?? [],
      srpe: { submitted_today: srpeToday },
    };
  });
