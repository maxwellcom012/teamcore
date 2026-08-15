import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission, requirePermission } from "@/lib/require-permission";

export type AttendanceSessionType = "training" | "match";
export type AttendanceStatus = "present" | "absent" | "late" | "excused" | "injured";

export type AttendanceSessionListItem = {
  id: string;
  session_date: string;
  session_type: AttendanceSessionType;
  title: string;
  notes: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  records_count: number;
};

export const listAttendanceSessions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { q?: string; type?: string; fromDate?: string; toDate?: string }) => input ?? {},
  )
  .handler(async ({ data, context }): Promise<AttendanceSessionListItem[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["attendance.view", "attendance.manage"]);

    let q = supabase
      .from("attendance_sessions")
      .select("id,session_date,session_type,title,notes,created_by,created_at")
      .is("deleted_at", null)
      .order("session_date", { ascending: false });

    if (data.type && data.type !== "all")
      q = q.eq("session_type", data.type as AttendanceSessionType);
    if (data.fromDate) q = q.gte("session_date", data.fromDate);
    if (data.toDate) q = q.lte("session_date", data.toDate);
    if (data.q) q = q.ilike("title", `%${data.q}%`);

    const { data: rows, error } = await q.limit(500);
    if (error) throw new Error(error.message);

    const ids = (rows ?? []).map((r) => r.id as string);
    const creatorIds = Array.from(
      new Set((rows ?? []).map((r) => r.created_by).filter(Boolean) as string[]),
    );

    const [countsRes, profilesRes] = await Promise.all([
      ids.length
        ? supabase.from("attendance_records").select("session_id").in("session_id", ids)
        : Promise.resolve({ data: [], error: null }),
      creatorIds.length
        ? supabase.from("profiles").select("id,full_name,display_name,email").in("id", creatorIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (countsRes.error) throw new Error(countsRes.error.message);
    if (profilesRes.error) throw new Error(profilesRes.error.message);

    const countMap = new Map<string, number>();
    for (const r of (countsRes.data ?? []) as { session_id: string }[]) {
      countMap.set(r.session_id, (countMap.get(r.session_id) ?? 0) + 1);
    }
    const nameMap = new Map<string, string>();
    for (const p of (profilesRes.data ?? []) as {
      id: string;
      full_name: string | null;
      display_name: string | null;
      email: string | null;
    }[]) {
      nameMap.set(p.id, p.full_name || p.display_name || p.email || "—");
    }

    return (rows ?? []).map(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (r: any): AttendanceSessionListItem => ({
        id: r.id,
        session_date: r.session_date,
        session_type: r.session_type,
        title: r.title,
        notes: r.notes,
        created_by: r.created_by,
        created_by_name: r.created_by ? (nameMap.get(r.created_by) ?? null) : null,
        created_at: r.created_at,
        records_count: countMap.get(r.id) ?? 0,
      }),
    );
  });

export const getAttendanceSession = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["attendance.view", "attendance.manage"]);
    const { data: row, error } = await supabase
      .from("attendance_sessions")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Attendance session not found");
    return row;
  });

type SessionInput = {
  title: string;
  session_type: AttendanceSessionType;
  session_date: string;
  duration_minutes: number | null;
  notes: string | null;
};

async function resolveCurrentSeasonId(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
): Promise<string> {
  const { data, error } = await supabase.rpc("get_current_season");
  if (error) throw new Error(error.message);
  if (!data) throw new Error("No current season is set. Please mark a season as current.");
  return data as string;
}

export const createAttendanceSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: SessionInput) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "attendance.manage");
    const season_id = await resolveCurrentSeasonId(supabase);
    const { data: row, error } = await supabase
      .from("attendance_sessions")
      .insert({
        title: data.title,
        session_type: data.session_type,
        session_date: data.session_date,
        duration_minutes: data.duration_minutes,
        notes: data.notes,
        season_id,
        created_by: userId,
        updated_by: userId,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row.id as string };
  });

export const updateAttendanceSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: SessionInput & { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "attendance.manage");
    const { id, ...patch } = data;
    const { error } = await supabase
      .from("attendance_sessions")
      .update({ ...patch, updated_by: userId })
      .eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const archiveAttendanceSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "attendance.manage");
    const { error } = await supabase
      .from("attendance_sessions")
      .update({
        deleted_at: new Date().toISOString(),
        deleted_by: userId,
        updated_by: userId,
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export type ArchivedAttendanceSession = {
  id: string;
  title: string;
  session_date: string;
  session_type: AttendanceSessionType;
  deleted_at: string;
};

export const listArchivedAttendanceSessions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input?: Record<string, never>) => input ?? {})
  .handler(async ({ context }): Promise<ArchivedAttendanceSession[]> => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "attendance.manage");
    const { data: rows, error } = await supabase
      .from("attendance_sessions")
      .select("id,title,session_date,session_type,deleted_at")
      .not("deleted_at", "is", null)
      .order("deleted_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (rows ?? []) as any as ArchivedAttendanceSession[];
  });

export const restoreAttendanceSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "attendance.manage");
    const { error } = await supabase
      .from("attendance_sessions")
      .update({ deleted_at: null, deleted_by: null, updated_by: userId })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });


export type AttendanceRecordRow = {
  id: string;
  session_id: string;
  player_id: string;
  status: AttendanceStatus;
  injury_id: string | null;
  injury_notes: string | null;
  notes: string | null;
  marked_by: string | null;
  marked_at: string;
};

export const listAttendanceRecords = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { sessionId: string }) => input)
  .handler(async ({ data, context }): Promise<AttendanceRecordRow[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["attendance.view", "attendance.manage"]);
    const { data: rows, error } = await supabase
      .from("attendance_records")
      .select("id,session_id,player_id,status,injury_id,injury_notes,notes,marked_by,marked_at")
      .eq("session_id", data.sessionId);
    if (error) throw new Error(error.message);
    return (rows ?? []) as AttendanceRecordRow[];
  });

export type MarkingPlayerRow = {
  player_id: string;
  full_name: string;
  jersey_number: number | null;
  primary_position: string | null;
  photo_path: string | null;
  current_availability: string | null;
  record: AttendanceRecordRow | null;
};

export const getMarkingBoard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { sessionId: string }) => input)
  .handler(async ({ data, context }): Promise<MarkingPlayerRow[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["attendance.view", "attendance.manage"]);

    const [playersRes, recordsRes] = await Promise.all([
      supabase
        .from("players")
        .select("id,full_name,first_name,last_name,jersey_number,primary_position,photo_path")
        .is("deleted_at", null)
        .order("last_name"),
      supabase
        .from("attendance_records")
        .select("id,session_id,player_id,status,injury_id,injury_notes,notes,marked_by,marked_at")
        .eq("session_id", data.sessionId),
    ]);
    if (playersRes.error) throw new Error(playersRes.error.message);
    if (recordsRes.error) throw new Error(recordsRes.error.message);

    const players = (playersRes.data ?? []) as Array<{
      id: string;
      full_name: string | null;
      first_name: string;
      last_name: string;
      jersey_number: number | null;
      primary_position: string | null;
      photo_path: string | null;
    }>;
    const records = (recordsRes.data ?? []) as AttendanceRecordRow[];
    const recordMap = new Map(records.map((r) => [r.player_id, r]));

    // Fetch current availability per player from the RPC
    const availabilities = await Promise.all(
      players.map((p) =>
        supabase
          .rpc("get_current_availability", { _player_id: p.id })
          .then((r: { data: string | null; error: unknown }) =>
            r.error ? null : (r.data as string | null),
          ),
      ),
    );

    return players.map((p, i) => ({
      player_id: p.id,
      full_name: p.full_name || `${p.first_name} ${p.last_name}`.trim(),
      jersey_number: p.jersey_number,
      primary_position: p.primary_position,
      photo_path: p.photo_path,
      current_availability: availabilities[i],
      record: recordMap.get(p.id) ?? null,
    }));
  });

export const bulkMarkAttendance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      sessionId: string;
      entries: Array<{
        player_id: string;
        status: AttendanceStatus;
        notes?: string | null;
        injury_id?: string | null;
        injury_notes?: string | null;
      }>;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "attendance.manage");

    const now = new Date().toISOString();
    const rows = data.entries.map((e) => ({
      session_id: data.sessionId,
      player_id: e.player_id,
      status: e.status,
      notes: e.notes ?? null,
      injury_id: e.status === "injured" ? (e.injury_id ?? null) : null,
      injury_notes: e.status === "injured" ? (e.injury_notes ?? null) : null,
      marked_by: userId,
      updated_by: userId,
      marked_at: now,
    }));

    if (rows.length === 0) return { ok: true, count: 0 };

    const { error } = await supabase
      .from("attendance_records")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .upsert(rows as any, { onConflict: "session_id,player_id" });
    if (error) throw new Error(error.message);

    // Web-push notifications (best-effort).
    try {
      const { data: session } = await supabase
        .from("attendance_sessions")
        .select("id,title,session_date,session_type")
        .eq("id", data.sessionId)
        .maybeSingle();
      const sess = session as {
        id: string;
        title: string;
        session_date: string;
        session_type: string;
      } | null;
      if (sess) {
        const { notifyPlayer, notifyPermission } = await import("@/lib/push-triggers.server");

        // 1) Notify each player marked absent or late.
        const flagged = data.entries.filter((e) => e.status === "absent" || e.status === "late");
        await Promise.all(
          flagged.map((e) =>
            notifyPlayer(e.player_id, {
              title: e.status === "absent" ? "You were marked absent" : "You were marked late",
              body: `${sess.title} — ${sess.session_date}`,
              url: `/attendance/${sess.id}`,
              tag: `attendance-${sess.id}-${e.player_id}`,
              icon: "/icons/icon-192.png",
              badge: "/icons/icon-192.png",
            }),
          ),
        );

        // 2) Summary push to attendance managers.
        const counts = data.entries.reduce(
          (acc, e) => {
            acc[e.status] = (acc[e.status] ?? 0) + 1;
            return acc;
          },
          {} as Record<string, number>,
        );
        const summary = ["present", "absent", "late", "excused", "injured"]
          .filter((k) => counts[k])
          .map((k) => `${counts[k]} ${k}`)
          .join(", ");
        await notifyPermission("attendance.manage", {
          title: `Attendance recorded: ${sess.title}`,
          body: summary || `${data.entries.length} records saved`,
          url: `/attendance/${sess.id}`,
          tag: `attendance-summary-${sess.id}`,
          icon: "/icons/icon-192.png",
          badge: "/icons/icon-192.png",
        });
      }
    } catch (err) {
      console.warn("[attendance] push notify failed", (err as Error).message);
    }

    return { ok: true, count: rows.length };
  });

export type PlayerAttendanceHistoryRow = {
  id: string;
  session_id: string;
  session_title: string;
  session_date: string;
  session_type: AttendanceSessionType;
  status: AttendanceStatus;
  notes: string | null;
};

export const getPlayerAttendanceHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string; limit?: number }) => input)
  .handler(async ({ data, context }): Promise<PlayerAttendanceHistoryRow[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["attendance.view", "attendance.manage"]);
    const { data: rows, error } = await supabase
      .from("attendance_records")
      .select(
        "id,session_id,status,notes,session:attendance_sessions!inner(id,title,session_date,session_type,deleted_at)",
      )
      .eq("player_id", data.playerId)
      .is("session.deleted_at", null)
      .order("marked_at", { ascending: false })
      .limit(data.limit ?? 20);
    if (error) throw new Error(error.message);
    return (
      (rows ?? []) as unknown as Array<{
        id: string;
        session_id: string;
        status: AttendanceStatus;
        notes: string | null;
        session: {
          id: string;
          title: string;
          session_date: string;
          session_type: AttendanceSessionType;
        };
      }>
    ).map((r) => ({
      id: r.id,
      session_id: r.session_id,
      session_title: r.session.title,
      session_date: r.session.session_date,
      session_type: r.session.session_type,
      status: r.status,
      notes: r.notes,
    }));
  });

/* -------------------- Detailed export -------------------- */

export type AttendanceExportRow = {
  player_id: string;
  player_name: string;
  jersey_number: number | null;
  position: string | null;
  status: AttendanceStatus;
  session_id: string;
  session_title: string;
  session_date: string;
  session_type: AttendanceSessionType;
  notes: string | null;
};

export type AttendanceExportPayload = {
  from_date: string;
  to_date: string;
  sessions: Array<{
    id: string;
    date: string;
    title: string;
    type: AttendanceSessionType;
    present: number;
    absent: number;
    late: number;
    excused: number;
    injured: number;
    total: number;
  }>;
  records: AttendanceExportRow[];
};

export const exportAttendanceReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { fromDate: string; toDate: string }) => input)
  .handler(async ({ data, context }): Promise<AttendanceExportPayload> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "attendance.view",
      "attendance.manage",
      "attendance.export",
    ]);

    const { data: sessions, error: sErr } = await supabase
      .from("attendance_sessions")
      .select("id,session_date,session_type,title")
      .is("deleted_at", null)
      .gte("session_date", data.fromDate)
      .lte("session_date", data.toDate)
      .order("session_date", { ascending: true });
    if (sErr) throw new Error(sErr.message);
    const sess = (sessions ?? []) as Array<{
      id: string;
      session_date: string;
      session_type: AttendanceSessionType;
      title: string;
    }>;
    const sessionIds = sess.map((s) => s.id);

    if (sessionIds.length === 0) {
      return { from_date: data.fromDate, to_date: data.toDate, sessions: [], records: [] };
    }

    const { data: records, error: rErr } = await supabase
      .from("attendance_records")
      .select(
        "player_id,status,session_id,notes,player:players!inner(id,full_name,first_name,last_name,jersey_number,primary_position)",
      )
      .in("session_id", sessionIds);
    if (rErr) throw new Error(rErr.message);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const recs = (records ?? []) as any[];
    const sessionMap = new Map(sess.map((s) => [s.id, s]));

    const rows: AttendanceExportRow[] = recs.map((r) => {
      const s = sessionMap.get(r.session_id)!;
      const pname =
        r.player?.full_name ||
        [r.player?.first_name, r.player?.last_name].filter(Boolean).join(" ") ||
        "—";
      return {
        player_id: r.player_id,
        player_name: pname,
        jersey_number: r.player?.jersey_number ?? null,
        position: r.player?.primary_position ?? null,
        status: r.status as AttendanceStatus,
        session_id: r.session_id,
        session_title: s.title,
        session_date: s.session_date,
        session_type: s.session_type,
        notes: r.notes ?? null,
      };
    });

    const summaryMap = new Map<
      string,
      {
        id: string;
        date: string;
        title: string;
        type: AttendanceSessionType;
        present: number;
        absent: number;
        late: number;
        excused: number;
        injured: number;
        total: number;
      }
    >();
    for (const s of sess) {
      summaryMap.set(s.id, {
        id: s.id,
        date: s.session_date,
        title: s.title,
        type: s.session_type,
        present: 0,
        absent: 0,
        late: 0,
        excused: 0,
        injured: 0,
        total: 0,
      });
    }
    for (const r of rows) {
      const item = summaryMap.get(r.session_id)!;
      item[r.status] += 1;
      item.total += 1;
    }

    return {
      from_date: data.fromDate,
      to_date: data.toDate,
      sessions: Array.from(summaryMap.values()),
      records: rows,
    };
  });
