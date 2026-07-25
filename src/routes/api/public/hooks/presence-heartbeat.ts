import { createFileRoute } from "@tanstack/react-router";

/**
 * Client heartbeat endpoint. Called from the PWA whenever the app is opened
 * / becomes visible. Requires a valid Supabase user bearer token.
 */
export const Route = createFileRoute("/api/public/hooks/presence-heartbeat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const auth = request.headers.get("authorization") ?? "";
          const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
          if (!token) return new Response("Unauthorized", { status: 401 });

          const { createClient } = await import("@supabase/supabase-js");
          const url = process.env.SUPABASE_URL!;
          const anon = process.env.SUPABASE_PUBLISHABLE_KEY!;
          const client = createClient(url, anon, {
            auth: { persistSession: false, autoRefreshToken: false },
            global: { headers: { Authorization: `Bearer ${token}` } },
          });
          const { data: userRes, error: uErr } = await client.auth.getUser(token);
          if (uErr || !userRes.user) return new Response("Unauthorized", { status: 401 });
          const profile_id = userRes.user.id;

          const body = await request.json().catch(() => ({}) as Record<string, unknown>);
          const user_agent =
            typeof body.user_agent === "string" ? body.user_agent.slice(0, 500) : null;
          const platform = typeof body.platform === "string" ? body.platform.slice(0, 100) : null;

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: player } = await supabaseAdmin
            .from("players")
            .select("id")
            .eq("profile_id", profile_id)
            .is("deleted_at", null)
            .maybeSingle();

          await supabaseAdmin.from("presence_signals").insert({
            profile_id,
            player_id: player?.id ?? null,
            signal_type: "heartbeat",
            user_agent,
            platform,
          });

          return Response.json({ ok: true });
        } catch (err) {
          console.error("[presence-heartbeat]", err);
          return new Response("error", { status: 500 });
        }
      },
    },
  },
});
