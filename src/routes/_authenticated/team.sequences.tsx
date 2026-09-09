import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/common/page-header";
import { TeamNav } from "@/components/team-profile";
import { TeamSequenceAnalysisView } from "@/components/team-sequences";

export const Route = createFileRoute("/_authenticated/team/sequences")({
  component: TeamSequencesPage,
  head: () => ({
    meta: [
      { title: "Team Sequence Analysis — SHABANA FC" },
      {
        name: "description",
        content:
          "Own-team possession sequences across every match: build-up types, outcomes, entering the final third and box, and the players who start and finish them.",
      },
      { property: "og:title", content: "Team Sequence Analysis — SHABANA FC" },
      {
        property: "og:description",
        content:
          "Squad-wide sequence analysis from tagged events, with partial possessions reported separately.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function TeamSequencesPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Squad"
        title="Sequence Analysis"
        description="Build-up, progression and attack sequences across every played match, reconstructed from tagged events only."
      />
      <TeamNav />
      <TeamSequenceAnalysisView />
    </div>
  );
}
