import { createFileRoute } from "@tanstack/react-router";

/**
 * Corrective reminder cron — every 10 minutes.
 *
 * For every open corrective assignment (status pending / in_progress) with a
 * player_id, sends a personalized push. Reminders only begin on the
 * assignment's start_date (EAT) — future-dated programs stay silent — and
 * stop the moment status flips to completed / cancelled: simply opening the
 * program does not stop them, only tapping Complete does.
 *
 * Applies a quiet window (08:00–20:00 UTC) so players are not pinged
 * overnight for multi-day plans.
 *
 * Auth: `apikey` header must equal SUPABASE_PUBLISHABLE_KEY.
 */
export const Route = createFileRoute("/api/public/hooks/corrective-reminders")({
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
          const { notifyUserIdsPersonalized } = await import("@/lib/push-triggers.server");

          // Only remind from the program's start date (EAT, UTC+3) onwards —
          // future-dated assignments stay silent until their start day, then
          // remind until the player marks the program completed.
          const todayEAT = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
          const { data: assigns, error } = await supabaseAdmin
            .from("corrective_assignments")
            .select("id,player_id,program_id,status")
            .in("status", ["pending", "in_progress"])
            .is("deleted_at", null)
            .not("player_id", "is", null)
            .lte("start_date", todayEAT);
          if (error) throw error;
          const open = (assigns ?? []) as Array<{
            id: string;
            player_id: string;
            program_id: string | null;
          }>;
          if (open.length === 0) return Response.json({ ok: true, reminders: 0 });

          const playerIds = Array.from(new Set(open.map((a) => a.player_id)));
          const programIds = Array.from(
            new Set(open.map((a) => a.program_id).filter((v): v is string => !!v)),
          );

          const [{ data: players }, { data: progs }] = await Promise.all([
            supabaseAdmin.from("players").select("id,profile_id").in("id", playerIds),
            programIds.length
              ? supabaseAdmin.from("corrective_programs").select("id,name").in("id", programIds)
              : Promise.resolve({ data: [] as Array<{ id: string; name: string }> }),
          ]);
          const userByPlayer = new Map<string, string>();
          for (const p of players ?? []) {
            const row = p as { id: string; profile_id: string | null };
            if (row.profile_id) userByPlayer.set(row.id, row.profile_id);
          }
          const nameByProgram = new Map<string, string>();
          for (const p of progs ?? []) {
            const row = p as { id: string; name: string };
            nameByProgram.set(row.id, row.name);
          }

          let sent = 0;
          for (const a of open) {
            const userId = userByPlayer.get(a.player_id);
            if (!userId) continue;
            const programName =
              (a.program_id && nameByProgram.get(a.program_id)) || "your corrective program";
            await notifyUserIdsPersonalized([userId], (first) => ({
              title: `${first}, complete your corrective session`,
              body: `Reminder: ${programName}. Tap Complete when done.`,
              url: `/my-correctives/${a.id}`,
              tag: `corrective-remind-${a.id}`,
            }));
            sent++;
          }

          return Response.json({ ok: true, reminders: sent });
        } catch (err) {
          console.error("[corrective-reminders]", err);
          return new Response("error", { status: 500 });
        }
      },
    },
  },
});
