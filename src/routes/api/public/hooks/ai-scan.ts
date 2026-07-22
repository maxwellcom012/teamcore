// Cron/webhook endpoint that runs the AI Assistant detection scan.
// Public route: bypasses auth, so we verify the Supabase anon key in the
// `apikey` header before running (canonical Lovable Cloud cron pattern).

import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/hooks/ai-scan")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const anon = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY;
        const provided = request.headers.get("apikey");
        if (!anon || !provided || provided !== anon) {
          return new Response("Unauthorized", { status: 401 });
        }
        try {
          const { runAiAssistantScan } = await import("@/lib/ai-assistant-scan.server");
          const result = await runAiAssistantScan();
          return Response.json({ ok: true, ...result });
        } catch (err) {
          console.error("[ai-scan] error", err);
          return Response.json({ ok: false, error: (err as Error).message }, { status: 500 });
        }
      },
    },
  },
});
