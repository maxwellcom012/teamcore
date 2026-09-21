import { createFileRoute } from "@tanstack/react-router";
import { createHash, timingSafeEqual } from "crypto";
import { segmentationRequestSchema } from "@/lib/telestration/player-segmentation";

export const Route = createFileRoute("/api/public/player-segmentation")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const configured = process.env["PLAYER_SEGMENTATION_WEBHOOK_SECRET"];
        const inferenceUrl = process.env["PLAYER_SEGMENTATION_SERVICE_URL"];
        if (!configured || !inferenceUrl) {
          return Response.json({ error: "Player segmentation service is not configured" }, { status: 503 });
        }
        const supplied = request.headers.get("x-teamcore-segmentation-key") ?? "";
        const expectedHash = createHash("sha256").update(configured).digest();
        const suppliedHash = createHash("sha256").update(supplied).digest();
        if (!timingSafeEqual(expectedHash, suppliedHash)) {
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        }
        const parsed = segmentationRequestSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return Response.json({ error: "Invalid frame request" }, { status: 400 });
        const response = await fetch(inferenceUrl, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(parsed.data),
          signal: AbortSignal.timeout(30_000),
        });
        if (!response.ok) return Response.json({ error: "Segmentation provider failed" }, { status: 502 });
        return new Response(await response.text(), {
          status: 200,
          headers: { "content-type": "application/json", "cache-control": "no-store" },
        });
      },
    },
  },
});