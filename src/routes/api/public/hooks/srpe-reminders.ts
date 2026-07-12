import { createFileRoute } from "@tanstack/react-router";

/**
 * sRPE reminder cron.
 *
 * Called every 30 minutes. Finds players marked present/late for a session
 * whose date is today AND for whom no srpe_submission exists yet, then
 * sends a push reminder. Best-effort — silent failures are logged.
 *
 * Called by pg_cron. Auth: apikey header must match SUPABASE_PUBLISHABLE_KEY.
 */
export const Route = createFileRoute("/api/public/hooks/srpe-reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apiKey = request.headers.get("apikey") ?? "";
        const expected = process.env.SUPABASE_PUBLISHABLE_KEY ?? "";
        if (!apiKey || apiKey !== expected) {
          return new Response("Unauthorized", { status: 401 });
        }

        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { notifyUserIds } = await import("@/lib/push-triggers.server");

          const today = new Date().toISOString().slice(0, 10);

          // Today's sessions
          const { data: sessions, error: sErr } = await supabaseAdmin
            .from("attendance_sessions")
            .select("id,title,session_type,session_date,duration_minutes")
            .eq("session_date", today)
            .is("deleted_at", null);
          if (sErr) throw sErr;
          const todaysSessions = sessions ?? [];
          if (todaysSessions.length === 0) {
            return Response.json({ ok: true, sessions: 0, reminders: 0 });
          }
          const sessionIds = todaysSessions.map((s) => s.id as string);
          // Skip sessions with no duration — can't compute load anyway.
          const validSessionIds = todaysSessions
            .filter((s) => (s.duration_minutes as number | null) && (s.duration_minutes as number) > 0)
            .map((s) => s.id as string);
          if (validSessionIds.length === 0) {
            return Response.json({ ok: true, sessions: sessionIds.length, reminders: 0 });
          }

          // Attendance records: present/late players for today's sessions
          const { data: records, error: rErr } = await supabaseAdmin
            .from("attendance_records")
            .select("session_id,player_id,status")
            .in("session_id", validSessionIds)
            .in("status", ["present", "late"]);
          if (rErr) throw rErr;
          const attendees = records ?? [];
          if (attendees.length === 0) {
            return Response.json({ ok: true, sessions: validSessionIds.length, reminders: 0 });
          }

          const playerIds = Array.from(new Set(attendees.map((r) => r.player_id as string)));

          // Existing submissions today
          const { data: subs, error: subErr } = await supabaseAdmin
            .from("srpe_submissions")
            .select("player_id,attendance_session_id")
            .in("attendance_session_id", validSessionIds);
          if (subErr) throw subErr;
          const submittedSet = new Set(
            (subs ?? []).map((s) => `${s.player_id}:${s.attendance_session_id}`),
          );

          // Players that still owe at least one submission today
          const pendingPlayerIds = new Set<string>();
          for (const rec of attendees) {
            const key = `${rec.player_id}:${rec.session_id}`;
            if (!submittedSet.has(key)) pendingPlayerIds.add(rec.player_id as string);
          }
          if (pendingPlayerIds.size === 0) {
            return Response.json({ ok: true, sessions: validSessionIds.length, reminders: 0 });
          }

          // Map players → user (profile) ids
          const { data: playerRows, error: pErr } = await supabaseAdmin
            .from("players")
            .select("id,profile_id")
            .in("id", Array.from(pendingPlayerIds));
          if (pErr) throw pErr;
          const userIds = (playerRows ?? [])
            .map((p) => p.profile_id as string | null)
            .filter((v): v is string => !!v);

          if (userIds.length === 0) {
            return Response.json({ ok: true, sessions: validSessionIds.length, reminders: 0 });
          }

          await notifyUserIds(userIds, {
            title: "Rate today's session",
            body: "Don't forget to submit your sRPE for today's training.",
            url: "/training-load/submit",
            tag: "srpe-reminder",
          });

          void playerIds;
          return Response.json({
            ok: true,
            sessions: validSessionIds.length,
            reminders: userIds.length,
          });
        } catch (err) {
          console.error("[srpe-reminders]", err);
          return new Response("error", { status: 500 });
        }
      },
    },
  },
});
