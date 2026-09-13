import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { zodValidator } from "@tanstack/zod-adapter";
import { PageHeader } from "@/components/common/page-header";
import { TeamNav } from "@/components/team-profile";
import { TeamSectionTabs } from "@/components/team-profile/team-section-tabs";
import { TeamDefendingView } from "@/components/team-defending";
import { TeamTransitionsView } from "@/components/team-transitions";

const VIEWS = ["defending", "transitions"] as const;
type View = (typeof VIEWS)[number];

const searchSchema = z.object({
  view: z.enum(VIEWS).default("defending"),
});

export const Route = createFileRoute("/_authenticated/team/out-of-possession")({
  validateSearch: zodValidator(searchSchema),
  component: OutOfPossessionPage,
  head: () => ({
    meta: [
      { title: "Team Out Of Possession — SHABANA FC" },
      {
        name: "description",
        content:
          "What we do without the ball: defensive actions, recoveries, duels, goals against us, and the moments right after we win or lose the ball.",
      },
      { property: "og:title", content: "Team Out Of Possession — SHABANA FC" },
      {
        property: "og:description",
        content:
          "Defending and transitions in one section, built only from tagged events and reconstructed sequences.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const DESCRIPTION: Record<View, string> = {
  defending:
    "How much defensive work we do, how much of it we win, where we regain the ball, and how goals against us arrive.",
  transitions:
    "What we do in the moments after we win the ball back, and what happens in the moments after we lose it.",
};

function OutOfPossessionPage() {
  const { view } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Squad" title="Out Of Possession" description={DESCRIPTION[view]} />
      <TeamNav />
      <TeamSectionTabs
        value={view}
        onChange={(next) => navigate({ search: { view: next } })}
        tabs={[
          { value: "defending", label: "Defending" },
          { value: "transitions", label: "Transitions" },
        ]}
      />
      {view === "defending" && <TeamDefendingView />}
      {view === "transitions" && <TeamTransitionsView />}
    </div>
  );
}
