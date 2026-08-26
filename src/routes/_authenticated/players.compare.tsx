import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { zodValidator } from "@tanstack/zod-adapter";
import { PageHeader } from "@/components/common/page-header";
import { PlayerAnalysisView } from "@/components/player-analysis";

const searchSchema = z.object({
  // Comma-separated ids, e.g. ?players=abc,def — deep links from player pages.
  players: z.string().optional(),
});

export const Route = createFileRoute("/_authenticated/players/compare")({
  validateSearch: zodValidator(searchSchema),
  component: PlayerAnalysisPage,
  head: () => ({
    meta: [
      { title: "Player Analysis — SHABANA FC" },
      {
        name: "description",
        content:
          "Individual player profiles and multi-player comparison from tagged match data — position-specific radars, per-90 and total statistics.",
      },
      { property: "og:title", content: "Player Analysis — SHABANA FC" },
      {
        property: "og:description",
        content:
          "Position-aware player analysis: normalized radars, detailed statistics tables, and player comparison from real match events.",
      },
    ],
  }),
});

function PlayerAnalysisPage() {
  const search = Route.useSearch();
  const initialPlayerIds = (search.players ?? "")
    .split(",")
    .map((s: string) => s.trim())
    .filter(Boolean);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Squad"
        title="Player Analysis"
        description="Individual profiles and multi-player comparison — position-specific radars and detailed statistics from tagged match data."
      />
      <PlayerAnalysisView
        key={initialPlayerIds.join("|") || "empty"}
        initialPlayerIds={initialPlayerIds}
      />
    </div>
  );
}
