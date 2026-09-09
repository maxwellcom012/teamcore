import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/common/page-header";
import { TeamNav } from "@/components/team-profile";
import { TeamPassingView } from "@/components/team-passing";

export const Route = createFileRoute("/_authenticated/team/passing")({
  component: TeamPassingPage,
  head: () => ({
    meta: [
      { title: "Team Passing Analysis — SHABANA FC" },
      {
        name: "description",
        content:
          "Own-team passing analysis across every match: pass matrix by zone, completion by zone, channels, progression, passing network and the combinations that lead to shots.",
      },
      { property: "og:title", content: "Team Passing Analysis — SHABANA FC" },
      {
        property: "og:description",
        content:
          "Squad-wide passing analysis built from tagged events, with tagged, derived and unavailable data clearly separated.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function TeamPassingPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Squad"
        title="Passing Analysis"
        description="How we circulate, progress and finish possession — from tagged events only, our team."
      />
      <TeamNav />
      <TeamPassingView />
    </div>
  );
}
