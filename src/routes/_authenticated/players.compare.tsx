import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/common/page-header";
import { PlayerAnalysisView } from "@/components/player-analysis";

export const Route = createFileRoute("/_authenticated/players/compare")({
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
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Squad"
        title="Player Analysis"
        description="Individual profiles and multi-player comparison — position-specific radars and detailed statistics from tagged match data."
      />
      <PlayerAnalysisView />
    </div>
  );
}
