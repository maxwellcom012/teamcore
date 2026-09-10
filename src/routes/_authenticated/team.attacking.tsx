import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/common/page-header";
import { TeamNav } from "@/components/team-profile";
import { TeamAttackingView } from "@/components/team-attacking";

export const Route = createFileRoute("/_authenticated/team/attacking")({
  component: TeamAttackingPage,
  head: () => ({
    meta: [
      { title: "Team Attacking Analysis — SHABANA FC" },
      {
        name: "description",
        content:
          "Own-team attacking analysis: shot map, shot zones and channels, xG distribution and efficiency, touches in the box, carries, chance creation and sequence conversion.",
      },
      { property: "og:title", content: "Team Attacking Analysis — SHABANA FC" },
      {
        property: "og:description",
        content:
          "Volume, efficiency and conversion kept apart, built only from tagged events and reconstructed sequences.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function TeamAttackingPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Squad"
        title="Attacking Analysis"
        description="Where our shots come from, how good the chances are, and how often our attacks turn into them."
      />
      <TeamNav />
      <TeamAttackingView />
    </div>
  );
}
