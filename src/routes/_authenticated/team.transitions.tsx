import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/common/page-header";
import { TeamNav } from "@/components/team-profile";
import { TeamTransitionsView } from "@/components/team-transitions";

export const Route = createFileRoute("/_authenticated/team/transitions")({
  component: TeamTransitionsPage,
  head: () => ({
    meta: [
      { title: "Team Transition Analysis — SHABANA FC" },
      {
        name: "description",
        content:
          "Own-team transition analysis: where we win the ball back, the first action after the regain, progression to the final third, box, shots and goals, and what happens after we lose it.",
      },
      { property: "og:title", content: "Team Transition Analysis — SHABANA FC" },
      {
        property: "og:description",
        content:
          "Attacking and defensive transitions built only from tagged events and reconstructed sequences, with untagged information reported as untagged.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function TeamTransitionsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Squad"
        title="Transition Analysis"
        description="What we do in the moments after we win the ball back, and what happens in the moments after we lose it."
      />
      <TeamNav />
      <TeamTransitionsView />
    </div>
  );
}
