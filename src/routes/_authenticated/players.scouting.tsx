import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/common/page-header";
import { StatisticsNav } from "@/components/matches/statistics-nav";
import { ScoutingView } from "@/components/scouting";

export const Route = createFileRoute("/_authenticated/players/scouting")({
  component: PlayerScoutingPage,
  head: () => ({
    meta: [
      { title: "Scouting — SHABANA FC" },
      {
        name: "description",
        content:
          "Search, filter, rank and discover players across the shared Player Statistics Engine.",
      },
      { property: "og:title", content: "Scouting — SHABANA FC" },
      {
        property: "og:description",
        content:
          "Scouting workspace: filters, ranking, column customisation, and one-click player comparison.",
      },
    ],
  }),
});

function PlayerScoutingPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Squad"
        title="Scouting"
        description="Discover, rank and shortlist players using the shared statistics engine."
      />
      <StatisticsNav active="scouting" />
      <ScoutingView />
    </div>
  );
}
