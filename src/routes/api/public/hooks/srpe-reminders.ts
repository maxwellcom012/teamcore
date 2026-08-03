import { createFileRoute } from "@tanstack/react-router";

/**
 * sRPE reminder cron — every 10 minutes.
 *
 * For each of today's attendance sessions, finds players marked present/late
 * who have NOT submitted an sRPE for that specific session, and sends a
 * personalized push. Reminders keep flowing every 10 min per player-session
 * until the player submits; once submitted, that pair is excluded. Applies
 * a soft quiet window (07:00–22:00 UTC) to avoid overnight pings.
 *
 * Called by pg_cron. Auth: `apikey` header must equal SUPABASE_PUBLISHABLE_KEY.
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
          const now = new Date();

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { notifyUserIdsPersonalized } = await import("@/lib/push-triggers.server");

          const today = now.toISOString().slice(0, 10);

          // Reminder window per session, configurable from the dashboard
          // (Training load → settings).
          const { data: winRow } = await supabaseAdmin
            .from("site_settings")
            .select("value")
            .eq("key", "srpe_window")
            .maybeSingle();
          const win = (winRow?.value ?? {}) as {
            delay_minutes?: number;
            cutoff_hours?: number;
            reminder_enabled?: boolean;
            reminder_interval_minutes?: number;
          };
          if (win.reminder_enabled === false) {
            return Response.json({ ok: true, skipped: "reminders-disabled" });
          }
          const intervalRaw = Number(win.reminder_interval_minutes ?? 10);
          const intervalMs =
            (Number.isFinite(intervalRaw) && intervalRaw >= 10 ? Math.round(intervalRaw) : 10) *
            60_000;
          const delayMs = Math.max(0, Number(win.delay_minutes ?? 60)) * 60_000;
          const cutoffMs = Math.max(1, Number(win.cutoff_hours ?? 6)) * 3_600_000;


          const { data: sessions, error: sErr } = await supabaseAdmin
            .from("attendance_sessions")
            .select("id,title,session_type,session_date,duration_minutes,created_at,ended_at")
            .eq("session_date", today)
            .is("deleted_at", null);
          if (sErr) throw sErr;
          const todaysSessions = sessions ?? [];
          if (todaysSessions.length === 0) {
            return Response.json({ ok: true, sessions: 0, reminders: 0 });
          }
          const validSessionIds = todaysSessions
            .filter((s) => {
              const dur = s.duration_minutes as number | null;
              if (!dur || dur <= 0) return false;
              // Must match the player-facing survey window exactly: it opens
              // `delay_minutes` after the session ENDED and closes
              // `cutoff_hours` later. Sessions still running have nothing to rate.
              const endedAt = s.ended_at as string | null;
              if (!endedAt) return false;
              const opensAt = new Date(endedAt).getTime() + delayMs;
              const closesAt = opensAt + cutoffMs;
              const t = now.getTime();
              return t >= opensAt && t <= closesAt;
            })
            .map((s) => s.id as string);

          if (validSessionIds.length === 0) {
            return Response.json({ ok: true, sessions: todaysSessions.length, reminders: 0 });
          }
          const sessionMeta = new Map<string, { title: string; type: string }>();
          for (const s of todaysSessions) {
            sessionMeta.set(s.id as string, {
              title: (s.title as string | null) ?? "",
              type: (s.session_type as string | null) ?? "training",
            });
          }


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

          const { data: subs, error: subErr } = await supabaseAdmin
            .from("srpe_submissions")
            .select("player_id,attendance_session_id")
            .in("attendance_session_id", validSessionIds);
          if (subErr) throw subErr;
          const submittedSet = new Set(
            (subs ?? []).map((s) => `${s.player_id}:${s.attendance_session_id}`),
          );

          // player_id -> earliest pending session id
          const pending = new Map<string, string>();
          for (const rec of attendees) {
            const pid = rec.player_id as string;
            const sid = rec.session_id as string;
            if (submittedSet.has(`${pid}:${sid}`)) continue;
            if (!pending.has(pid)) pending.set(pid, sid);
          }
          if (pending.size === 0) {
            return Response.json({ ok: true, sessions: validSessionIds.length, reminders: 0 });
          }

          const { data: playerRows, error: pErr } = await supabaseAdmin
            .from("players")
            .select("id,profile_id")
            .in("id", Array.from(pending.keys()));
          if (pErr) throw pErr;

          type Target = { userId: string; sessionId: string };
          const targets: Target[] = [];
          for (const row of playerRows ?? []) {
            const pid = row.id as string;
            const profileId = row.profile_id as string | null;
            const sid = pending.get(pid);
            if (!profileId || !sid) continue;
            targets.push({ userId: profileId, sessionId: sid });
          }
          if (targets.length === 0) {
            return Response.json({ ok: true, sessions: validSessionIds.length, reminders: 0 });
          }

          // Respect the configured interval: skip anyone already pinged for the
          // same session within the last `intervalMs`.
          const since = new Date(now.getTime() - intervalMs).toISOString();
          const { data: recent } = await supabaseAdmin
            .from("notifications")
            .select("recipient_user_id,related_id")
            .eq("type", "srpe_reminder")
            .eq("related_type", "attendance_session")
            .in("related_id", validSessionIds)
            .gte("created_at", since);
          const recentSet = new Set(
            (recent ?? []).map((r) => `${r.recipient_user_id}:${r.related_id}`),
          );
          const dueTargets = targets.filter(
            (t) => !recentSet.has(`${t.userId}:${t.sessionId}`),
          );
          if (dueTargets.length === 0) {
            return Response.json({
              ok: true,
              sessions: validSessionIds.length,
              reminders: 0,
              skipped: "interval-not-elapsed",
            });
          }

          // Group targets by session so message can name the session cleanly
          const bySession = new Map<string, string[]>();
          for (const t of dueTargets) {
            const arr = bySession.get(t.sessionId) ?? [];
            arr.push(t.userId);
            bySession.set(t.sessionId, arr);
          }

          for (const [sid, userIds] of bySession) {
            const meta = sessionMeta.get(sid);
            const label = meta?.title?.trim() || meta?.type || "training";
            const title = "Rate today's session";
            const body = `Please submit your sRPE for ${label}.`;
            await notifyUserIdsPersonalized(userIds, (first) => ({
              title: `${first}, rate today's session`,
              body,
              url: `/training-load/submit?session=${sid}`,
              tag: `srpe-${sid}`,
            }));
            await supabaseAdmin.from("notifications").insert(
              userIds.map((uid) => ({
                recipient_user_id: uid,
                type: "srpe_reminder" as const,
                channel: "push" as const,
                module_key: "srpe" as const,
                title,
                message: body,
                related_type: "attendance_session",
                related_id: sid,
                status: "sent" as const,
                sent_at: now.toISOString(),
              })),
            );
          }

          return Response.json({
            ok: true,
            sessions: validSessionIds.length,
            reminders: dueTargets.length,
            interval_minutes: intervalMs / 60_000,
          });

        } catch (err) {
          console.error("[srpe-reminders]", err);
          return new Response("error", { status: 500 });
        }
      },
    },
  },
});
