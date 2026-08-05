import { createFileRoute } from "@tanstack/react-router";

/**
 * Announcement dispatch cron — every 5 minutes.
 *
 * Sends notifications (in-app + push) for published announcements whose
 * publish time has arrived but which have not been dispatched yet. This is
 * what makes scheduled announcements work: publishing with a future
 * "Notify at" time stays silent until this hook picks it up.
 *
 * Auth: `apikey` header must equal SUPABASE_PUBLISHABLE_KEY.
 */
export const Route = createFileRoute("/api/public/hooks/announcement-dispatch")({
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
          const { dispatchAnnouncementNotifications } = await import(
            "@/lib/announcements-dispatch.server"
          );

          const nowIso = new Date().toISOString();
          const { data: due, error } = await supabaseAdmin
            .from("announcements")
            .select("id")
            .is("deleted_at", null)
            .is("notification_sent_at", null)
            .not("published_at", "is", null)
            .lte("published_at", nowIso)
            .order("published_at", { ascending: true })
            .limit(25);
          if (error) throw error;

          let dispatched = 0;
          for (const row of due ?? []) {
            const result = await dispatchAnnouncementNotifications(row.id);
            if (result.sent) dispatched += 1;
          }

          return Response.json({ ok: true, due: (due ?? []).length, dispatched });
        } catch (err) {
          console.error("[announcement-dispatch] failed", err);
          return Response.json(
            { ok: false, error: (err as Error).message },
            { status: 500 },
          );
        }
      },
    },
  },
});
