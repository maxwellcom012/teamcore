import { createFileRoute } from "@tanstack/react-router";

/**
 * Silent push-receipt endpoint. Called by the service worker when a wellness
 * reminder push arrives on the device. Public (no bearer): the service worker
 * often has no session token, but the push_id is a random UUID minted at
 * dispatch time and validated here.
 */
export const Route = createFileRoute("/api/public/hooks/push-received")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await request.json().catch(() => ({}) as Record<string, unknown>);
          const push_id = typeof body.push_id === "string" ? body.push_id : "";
          if (!/^[0-9a-f-]{36}$/i.test(push_id)) {
            return new Response("bad push_id", { status: 400 });
          }

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

          const { data: disp } = await supabaseAdmin
            .from("wellness_push_dispatches")
            .select("id, player_id, profile_id, sent_at, delivered_at")
            .eq("id", push_id)
            .maybeSingle();
          if (!disp) return new Response("not found", { status: 404 });

          // ignore dispatches older than 24h
          const ageMs = Date.now() - new Date(disp.sent_at).getTime();
          if (ageMs > 24 * 3600 * 1000) return Response.json({ ok: true, stale: true });

          if (!disp.delivered_at) {
            await supabaseAdmin
              .from("wellness_push_dispatches")
              .update({ delivered_at: new Date().toISOString() })
              .eq("id", push_id);
          }

          await supabaseAdmin.from("presence_signals").insert({
            profile_id: disp.profile_id,
            player_id: disp.player_id,
            signal_type: "push_received",
            push_id,
          });

          return Response.json({ ok: true });
        } catch (err) {
          console.error("[push-received]", err);
          return new Response("error", { status: 500 });
        }
      },
    },
  },
});
