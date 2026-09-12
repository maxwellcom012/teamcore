import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/common/page-header";
import { TeamNav } from "@/components/team-profile";
import { TeamIntelligenceView } from "@/components/team-intelligence";

export const Route = createFileRoute("/_authenticated/team/intelligence")({
  component: TeamIntelligencePage,
  head: () => ({
    meta: [
      { title: "Team Intelligence — SHABANA FC" },
      {
        name: "description",
        content:
          "Statistically supported team patterns read from our own tagged data: attacking and build-up patterns, sequence productivity, progression zones, entries, passing combinations, recoveries, concessions, set pieces and trends.",
      },
      { property: "og:title", content: "Team Intelligence — SHABANA FC" },
      {
        property: "og:description",
        content:
          "Every pattern carries its evidence, value, sample size, matches and data-quality status. Observed patterns only — never an inferred conclusion presented as fact.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function TeamIntelligencePage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Squad"
        title="Team Intelligence"
        description="Patterns our own tagged data supports, each with its evidence, sample size and data-quality status."
      />
      <TeamNav />
      <TeamIntelligenceView />
    </div>
  );
}
