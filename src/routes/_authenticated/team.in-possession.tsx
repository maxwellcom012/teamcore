import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { zodValidator } from "@tanstack/zod-adapter";
import { PageHeader } from "@/components/common/page-header";
import { TeamNav } from "@/components/team-profile";
import { TeamSectionTabs } from "@/components/team-profile/team-section-tabs";
import { TeamPassingView } from "@/components/team-passing";
import { TeamSequenceAnalysisView } from "@/components/team-sequences";
import { TeamAttackingView } from "@/components/team-attacking";

const VIEWS = ["passing", "sequences", "attacking"] as const;
type View = (typeof VIEWS)[number];

const searchSchema = z.object({
  view: z.enum(VIEWS).default("passing"),
});

export const Route = createFileRoute("/_authenticated/team/in-possession")({
  validateSearch: zodValidator(searchSchema),
  component: InPossessionPage,
  head: () => ({
    meta: [
      { title: "Team In Possession — SHABANA FC" },
      {
        name: "description",
        content:
          "What we do with the ball: passing and circulation, possession sequences and build-up, and attacking output — all from tagged events only.",
      },
      { property: "og:title", content: "Team In Possession — SHABANA FC" },
      {
        property: "og:description",
        content:
          "Passing, sequences and attacking analysis in one section, with untagged information reported as untagged.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const DESCRIPTION: Record<View, string> = {
  passing: "How we circulate, progress and finish possession — from tagged events only.",
  sequences:
    "Build-up, progression and attack sequences across every played match, reconstructed from tagged events.",
  attacking:
    "Where our shots come from, how good the chances are, and how often our attacks turn into them.",
};

function InPossessionPage() {
  const { view } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Squad" title="In Possession" description={DESCRIPTION[view]} />
      <TeamNav />
      <TeamSectionTabs
        value={view}
        onChange={(next) => navigate({ search: { view: next } })}
        tabs={[
          { value: "passing", label: "Passing" },
          { value: "sequences", label: "Sequences" },
          { value: "attacking", label: "Attacking" },
        ]}
      />
      {view === "passing" && <TeamPassingView />}
      {view === "sequences" && <TeamSequenceAnalysisView />}
      {view === "attacking" && <TeamAttackingView />}
    </div>
  );
}
