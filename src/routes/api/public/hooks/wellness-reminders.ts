import { createFileRoute } from "@tanstack/react-router";

/**
 * Wellness reminder cron — every 10 minutes.
 *
 * Sends a personalized wellness reminder to any active player who has NOT
 * submitted today's wellness survey, while the daily wellness window is open.
 * Auto-stops as soon as the player submits or the window closes.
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
          const hourUtc = now.getUTCHours();
          if (hourUtc < 7 || hourUtc >= 22) {
            return Response.json({ ok: true, skipped: "quiet-hours" });
          }

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { notifyUserIdsPersonalized } = await import("@/lib/push-triggers.server");

          // Read wellness window from site_settings
          const { data: winRow } = await supabaseAdmin
            .from("site_settings")
            .select("value")
            .eq("key", "wellness_window")
            .maybeSingle();
          const win = (winRow?.value ?? {}) as {
            start_time?: string;
            end_time?: string;
          };
          const start = /^\d{2}:\d{2}$/.test(win.start_time ?? "") ? win.start_time! : "05:00";
          const end = /^\d{2}:\d{2}$/.test(win.end_time ?? "") ? win.end_time! : "11:00";
          const hhmm = `${String(now.getUTCHours()).padStart(2, "0")}:${String(now.getUTCMinutes()).padStart(2, "0")}`;
          if (hhmm < start || hhmm >= end) {
            return Response.json({ ok: true, skipped: "outside-window", now: hhmm, start, end });
          }

          const today = now.toISOString().slice(0, 10);

          // Active + injured players (all non-deleted, non-archived)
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

          // Today's wellness submissions
          const { data: subs, error: sErr } = await supabaseAdmin
            .from("wellness_submissions")
            .select("player_id")
            .eq("submission_date", today);
          if (sErr) throw sErr;
          const submitted = new Set((subs ?? []).map((s) => s.player_id as string));

          const pendingUserIds = allPlayers
            .filter((p) => !submitted.has(p.id))
            .map((p) => p.profile_id);
          if (pendingUserIds.length === 0) {
            return Response.json({ ok: true, reminders: 0 });
          }

          await notifyUserIdsPersonalized(pendingUserIds, (first) => ({
            title: `${first}, complete today's wellness check`,
            body: `The wellness window closes at ${end}. Please submit your answers.`,
            url: "/wellness/today",
            tag: `wellness-${today}`,
          }));

          return Response.json({ ok: true, reminders: pendingUserIds.length });
        } catch (err) {
          console.error("[wellness-reminders]", err);
          return new Response("error", { status: 500 });
        }
      },
    },
  },
});
