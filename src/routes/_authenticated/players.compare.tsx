import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/common/page-header";
import { PlayerComparisonView } from "@/components/player-comparison";

export const Route = createFileRoute("/_authenticated/players/compare")({
  component: PlayerComparePage,
  head: () => ({
    meta: [
      { title: "Player Comparison — SHABANA FC" },
      {
        name: "description",
        content:
          "Compare two players side by side across the existing statistics with shared filters.",
      },
      { property: "og:title", content: "Player Comparison — SHABANA FC" },
      {
        property: "og:description",
        content: "Side-by-side player statistics comparison powered by the shared engine.",
      },
    ],
  }),
});

function PlayerComparePage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Squad"
        title="Player Comparison"
        description="Select two players and compare their statistics side by side."
      />
      <PlayerComparisonView />
    </div>
  );
}
