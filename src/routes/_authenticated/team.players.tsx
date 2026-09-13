import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { zodValidator } from "@tanstack/zod-adapter";
import { PageHeader } from "@/components/common/page-header";
import { TeamNav } from "@/components/team-profile";
import { TeamSectionTabs } from "@/components/team-profile/team-section-tabs";
import { TeamBenchmarksView } from "@/components/team-benchmarks";
import { PlayerAnalysisView } from "@/components/player-analysis";

const VIEWS = ["benchmarks", "analysis"] as const;
type View = (typeof VIEWS)[number];

const searchSchema = z.object({
  view: z.enum(VIEWS).default("benchmarks"),
  players: z.string().optional(),
});

export const Route = createFileRoute("/_authenticated/team/players")({
  validateSearch: zodValidator(searchSchema),
  component: TeamPlayersPage,
  head: () => ({
    meta: [
      { title: "Squad Players — SHABANA FC" },
      {
        name: "description",
        content:
          "Compare the players of one position group using the real figures from tagged matches, then open a single player profile with position-specific radars and detailed statistics.",
      },
      { property: "og:title", content: "Squad Players — SHABANA FC" },
      {
        property: "og:description",
        content:
          "Position-group benchmarks and individual player analysis from tagged match data only.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const DESCRIPTION: Record<View, string> = {
  benchmarks:
    "Compare the players of one position group using the real figures from tagged matches.",
  analysis:
    "Individual profiles and multi-player comparison — position-specific radars and detailed statistics from tagged match data.",
};

function TeamPlayersPage() {
  const { view, players } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  const initialPlayerIds = (players ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Squad" title="Players" description={DESCRIPTION[view]} />
      <TeamNav />
      <TeamSectionTabs
        value={view}
        onChange={(next) => navigate({ search: (prev) => ({ ...prev, view: next }) })}
        tabs={[
          { value: "benchmarks", label: "Benchmarks" },
          { value: "analysis", label: "Player Analysis" },
        ]}
      />
      {view === "benchmarks" ? (
        <TeamBenchmarksView />
      ) : (
        <PlayerAnalysisView
          key={initialPlayerIds.join("|") || "empty"}
          initialPlayerIds={initialPlayerIds}
        />
      )}
    </div>
  );
}
