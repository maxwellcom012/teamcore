import { createFileRoute } from "@tanstack/react-router";

/**
 * Fires when a corrective_assignments row transitions to status = 'completed'
 * (via DB trigger). Body: { assignment_id: string }
 *
 * Notifies all users holding `corrective.manage` permission with a link back
 * to the assignment detail page (which also links to player + program).
 * Auth: `apikey` header must equal SUPABASE_PUBLISHABLE_KEY.
 */
export const Route = createFileRoute("/api/public/hooks/corrective-completed")({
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
          const { notifyPermission } = await import("@/lib/push-triggers.server");

          const { data: a, error } = await supabaseAdmin
            .from("corrective_assignments")
            .select("id,player_id,program_id,status")
            .eq("id", assignmentId)
            .maybeSingle();
          if (error) throw error;
          if (!a || a.status !== "completed") {
            return Response.json({ ok: true, skipped: "not-completed" });
          }

          let playerName = "A player";
          if (a.player_id) {
            const { data: p } = await supabaseAdmin
              .from("players")
              .select("full_name,first_name,last_name")
              .eq("id", a.player_id as string)
              .maybeSingle();
            if (p) {
              const row = p as {
                full_name: string | null;
                first_name: string | null;
                last_name: string | null;
              };
              playerName =
                (row.full_name || "").trim() ||
                [row.first_name, row.last_name].filter(Boolean).join(" ").trim() ||
                playerName;
            }
          }

          let programName = "a corrective program";
          if (a.program_id) {
            const { data: prog } = await supabaseAdmin
              .from("corrective_programs")
              .select("name")
              .eq("id", a.program_id as string)
              .maybeSingle();
            if (prog?.name) programName = prog.name as string;
          }

          await notifyPermission("corrective.manage", {
            title: "Corrective program completed",
            body: `${playerName} completed ${programName}.`,
            url: `/corrective-programs/assignments/${assignmentId}`,
            tag: `corrective-done-${assignmentId}`,
          });

          return Response.json({ ok: true });
        } catch (err) {
          console.error("[corrective-completed]", err);
          return new Response("error", { status: 500 });
        }
      },
    },
  },
});
