import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/common/page-header";
import { TeamNav } from "@/components/team-profile";
import { TeamDefendingView } from "@/components/team-defending";

export const Route = createFileRoute("/_authenticated/team/defending")({
  component: TeamDefendingPage,
  head: () => ({
    meta: [
      { title: "Team Defensive Analysis — SHABANA FC" },
      {
        name: "description",
        content:
          "Own-team defensive analysis: defensive actions, recoveries, tackles, interceptions, clearances, duels, ball losses, defensive channels and every goal against us from tagged information only.",
      },
      { property: "og:title", content: "Team Defensive Analysis — SHABANA FC" },
      {
        property: "og:description",
        content:
          "Defensive volume, success, recovery behaviour and concession behaviour kept apart, with untagged information reported as untagged.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function TeamDefendingPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Squad"
        title="Defensive Analysis"
        description="How much defensive work we do, how much of it we win, where we regain the ball, and how goals against us arrive."
      />
      <TeamNav />
      <TeamDefendingView />
    </div>
  );
}
