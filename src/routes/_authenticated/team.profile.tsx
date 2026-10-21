import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/common/page-header";
import { TeamNav, TeamProfileView } from "@/components/team-profile";
import { TeamReadinessPanel } from "@/components/analysis-readiness/team-readiness";

export const Route = createFileRoute("/_authenticated/team/profile")({
  component: TeamProfilePage,
  head: () => ({
    meta: [
      { title: "Team Profile — SHABANA FC" },
      {
        name: "description",
        content:
          "Team identity: overview, performance, style, most used players and positions, captain, and competition breakdown.",
      },
      { property: "og:title", content: "Team Profile — SHABANA FC" },
      {
        property: "og:description",
        content: "Squad identity across all competitions and seasons.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function TeamProfilePage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Squad"
        title="Team Profile"
        description="Team identity across all competitions and seasons."
      />
      <TeamNav />
      <TeamReadinessPanel />
      <TeamProfileView />
    </div>
  );
}
