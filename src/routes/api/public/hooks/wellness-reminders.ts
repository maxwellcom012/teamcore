import { createFileRoute } from "@tanstack/react-router";

/**
 * Wellness reminder cron — every 10 minutes.
 *
 * For every active player who has NOT submitted today's wellness survey,
 * we:
 *   1) allocate a wellness_push_dispatches row (mints push_id),
 *   2) send a personalized push carrying that push_id,
 *   3) the service worker POSTs /api/public/hooks/push-received on delivery,
 *      which stamps delivered_at and records a presence signal.
 *
 * Auth: `apikey` header must equal SUPABASE_PUBLISHABLE_KEY.
 */
export const Route = createFileRoute("/api/public/hooks/wellness-reminders")({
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
          const { sendWebPushNotification, isVapidConfigured } = await import("@/lib/webpush");
          const { firstNameByUserId } = await import("@/lib/push-triggers.server");

          // Module disabled → no reminders at all.
          const { data: modRow } = await supabaseAdmin
            .from("module_settings")
            .select("is_active")
            .eq("module_key", "wellness")
            .maybeSingle();
          if (!modRow?.is_active) {
            return Response.json({ ok: true, skipped: "wellness module disabled" });
          }

          // Read wellness window from site_settings
          const { data: winRow } = await supabaseAdmin
            .from("site_settings")
            .select("value")
            .eq("key", "wellness_window")
            .maybeSingle();
          const win = (winRow?.value ?? {}) as {
            start_time?: string;
            end_time?: string;
            timezone?: string;
            reminder_interval_minutes?: number;
            max_reminders_per_day?: number;
          };
          const intervalMin = Math.min(
            180,
            Math.max(5, Math.round(Number(win.reminder_interval_minutes) || 10)),
          );
          const maxPerDay = Math.min(
            50,
            Math.max(0, Math.round(Number(win.max_reminders_per_day) || 0)),
          );
          const start = /^\d{2}:\d{2}$/.test(win.start_time ?? "") ? win.start_time! : "06:00";
          const end = /^\d{2}:\d{2}$/.test(win.end_time ?? "") ? win.end_time! : "12:00";
          const tz = win.timezone || "Africa/Cairo";
          // Compare against CLUB-LOCAL time, not UTC — otherwise the window
          // drifts by the timezone offset and players get pinged at odd hours.
          const hhmm = new Intl.DateTimeFormat("en-GB", {
            timeZone: tz,
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          }).format(now);
          if (hhmm < start || hhmm >= end) {
            return Response.json({ ok: true, skipped: "outside-window", now: hhmm, start, end, tz });
          }


          const today = now.toISOString().slice(0, 10);

          const { data: players, error: pErr } = await supabaseAdmin
            .from("players")
            .select("id,profile_id")
            .is("deleted_at", null)
            .not("profile_id", "is", null);
          if (pErr) throw pErr;
          const allPlayers = (players ?? []) as Array<{ id: string; profile_id: string }>;
          if (allPlayers.length === 0) {
            return Response.json({ ok: true, reminders: 0 });
          }

          const { data: subsRows, error: sErr } = await supabaseAdmin
            .from("wellness_submissions")
            .select("player_id")
            .eq("submission_date", today);
          if (sErr) throw sErr;
          const submitted = new Set((subsRows ?? []).map((s) => s.player_id as string));

          let pending = allPlayers.filter((p) => !submitted.has(p.id));
          if (pending.length === 0) {
            return Response.json({ ok: true, reminders: 0 });
          }

          // Reminder pacing: skip players reminded within the configured
          // interval or who already hit the daily cap (staff-configurable in
          // Wellness → Settings). Dispatch rows are today's history.
          {
            const { data: dispRows } = await supabaseAdmin
              .from("wellness_push_dispatches")
              .select("player_id,sent_at")
              .eq("window_date", today)
              .in("player_id", pending.map((p) => p.id));
            const stats = new Map<string, { count: number; last: number }>();
            for (const r of dispRows ?? []) {
              const s = stats.get(r.player_id as string) ?? { count: 0, last: 0 };
              s.count += 1;
              const t = new Date(r.sent_at as string).getTime();
              if (t > s.last) s.last = t;
              stats.set(r.player_id as string, s);
            }
            const nowMs = now.getTime();
            pending = pending.filter((p) => {
              const s = stats.get(p.id);
              if (!s) return true;
              if (maxPerDay > 0 && s.count >= maxPerDay) return false;
              if (nowMs - s.last < intervalMin * 60_000) return false;
              return true;
            });
            if (pending.length === 0) {
              return Response.json({ ok: true, reminders: 0, skipped: "paced" });
            }
          }

          if (!isVapidConfigured()) {
            return Response.json({ ok: true, reminders: 0, skipped: "vapid" });
          }

          // Fetch push subscriptions for pending users
          const pendingUserIds = pending.map((p) => p.profile_id);
          const { data: subs } = await supabaseAdmin
            .from("push_subscriptions")
            .select("id,endpoint,p256dh,auth,user_id")
            .in("user_id", pendingUserIds)
            .is("deleted_at", null);
          const subsList = (subs ?? []) as Array<{
            id: string;
            endpoint: string;
            p256dh: string;
            auth: string;
            user_id: string;
          }>;
          if (subsList.length === 0) {
            return Response.json({ ok: true, reminders: 0, skipped: "no-subs" });
          }

          const names = await firstNameByUserId(
            Array.from(new Set(subsList.map((s) => s.user_id))),
          );
          const playerByUser = new Map(pending.map((p) => [p.profile_id, p.id]));

          // Group subs by user, allocate one dispatch row per (user, date)
          const dispatchByUser = new Map<string, string>();
          const nowIso = new Date().toISOString();
          let sent = 0;

          for (const sub of subsList) {
            const playerId = playerByUser.get(sub.user_id);
            if (!playerId) continue;

            let pushId = dispatchByUser.get(sub.user_id);
            if (!pushId) {
              const { data: disp, error: dErr } = await supabaseAdmin
                .from("wellness_push_dispatches")
                .insert({
                  player_id: playerId,
                  profile_id: sub.user_id,
                  window_date: today,
                  sent_at: nowIso,
                })
                .select("id")
                .single();
              if (dErr || !disp) {
                console.warn("[wellness-reminders] dispatch insert failed", dErr?.message);
                continue;
              }
              pushId = disp.id as string;
              dispatchByUser.set(sub.user_id, pushId);
            }

            const first = names.get(sub.user_id) ?? "there";
            const payload = {
              title: `${first}, complete today's wellness check`,
              body: `The wellness window closes at ${end}. Please submit your answers.`,
              url: "/wellness/today",
              tag: `wellness-${today}`,
              push_id: pushId,
            };
            try {
              const res = await sendWebPushNotification(
                { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
                payload,
                { urgency: "high", ttl: 60 },
              );
              if (res.ok) {
                sent += 1;
                await supabaseAdmin
                  .from("push_subscriptions")
                  .update({ last_seen_at: nowIso })
                  .eq("id", sub.id);
              } else if (res.gone) {
                await supabaseAdmin
                  .from("push_subscriptions")
                  .update({ deleted_at: nowIso })
                  .eq("id", sub.id);
              }
            } catch (err) {
              console.warn("[wellness-reminders] send exception", (err as Error).message);
            }
          }

          return Response.json({ ok: true, reminders: sent, dispatches: dispatchByUser.size });
        } catch (err) {
          console.error("[wellness-reminders]", err);
          return new Response("error", { status: 500 });
        }
      },
    },
  },
});
