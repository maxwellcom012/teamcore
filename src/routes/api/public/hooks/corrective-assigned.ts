import { createFileRoute } from "@tanstack/react-router";

/**
 * Fires when a corrective_assignments row is INSERTED (via DB trigger).
 * Body: { assignment_id: string }
 *
 * Sends the assigned player a personalized push linking to the assignment.
 * Auth: `apikey` header must equal SUPABASE_PUBLISHABLE_KEY.
 */
export const Route = createFileRoute("/api/public/hooks/corrective-assigned")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apiKey = request.headers.get("apikey") ?? "";
        const expected = process.env.SUPABASE_PUBLISHABLE_KEY ?? "";
        if (!apiKey || apiKey !== expected) {
          return new Response("Unauthorized", { status: 401 });
        }
        try {
          const body = (await request.json().catch(() => ({}))) as {
            assignment_id?: string;
          };
          const assignmentId = body.assignment_id;
          if (!assignmentId) return new Response("Missing assignment_id", { status: 400 });

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { notifyUserIdsPersonalized } = await import("@/lib/push-triggers.server");

          const { data: a, error } = await supabaseAdmin
            .from("corrective_assignments")
            .select("id,player_id,program_id,status,deleted_at,start_date")
            .eq("id", assignmentId)
            .maybeSingle();
          if (error) throw error;
          if (!a || a.deleted_at || !a.player_id) {
            return Response.json({ ok: true, skipped: "no-target" });
          }

          // Hold notifications until the program's start date (EAT, UTC+3):
          // a future-dated assignment stays silent until its start day, when
          // the reminders cron takes over.
          const todayEAT = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
          if ((a.start_date as string) > todayEAT) {
            return Response.json({ ok: true, skipped: "future-start" });
          }

          const { data: player } = await supabaseAdmin
            .from("players")
            .select("profile_id")
            .eq("id", a.player_id as string)
            .maybeSingle();
          const userId = (player as { profile_id: string | null } | null)?.profile_id;
          if (!userId) return Response.json({ ok: true, skipped: "no-profile" });

          let programName = "a corrective program";
          if (a.program_id) {
            const { data: prog } = await supabaseAdmin
              .from("corrective_programs")
              .select("name")
              .eq("id", a.program_id as string)
              .maybeSingle();
            if (prog?.name) programName = prog.name as string;
          }

          await notifyUserIdsPersonalized([userId], (first) => ({
            title: `${first}, new corrective program`,
            body: `Coach assigned you: ${programName}. Tap to open.`,
            url: `/my-correctives/${assignmentId}`,
            tag: `corrective-assigned-${assignmentId}`,
          }));

          return Response.json({ ok: true });
        } catch (err) {
          console.error("[corrective-assigned]", err);
          return new Response("error", { status: 500 });
        }
      },
    },
  },
});
