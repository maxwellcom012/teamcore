import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { zodValidator } from "@tanstack/zod-adapter";
import { PageHeader } from "@/components/common/page-header";
import { TeamNav } from "@/components/team-profile";
import { TeamComparisonView } from "@/components/team-comparison";

const searchSchema = z.object({
  teams: z.string().optional(),
});

export const Route = createFileRoute("/_authenticated/team/compare")({
  validateSearch: zodValidator(searchSchema),
  component: TeamComparePage,
  head: () => ({
    meta: [
      { title: "Team Comparison — SHABANA FC" },
      {
        name: "description",
        content:
          "Compare 2 to 4 teams side by side across the shared Team Statistics Engine with matching filters.",
      },
      { property: "og:title", content: "Team Comparison — SHABANA FC" },
      {
        property: "og:description",
        content:
          "Side-by-side team statistics comparison for 2–4 teams — raw, per-match, and leader highlighting.",
      },
    ],
  }),
});

function TeamComparePage() {
  const search = Route.useSearch();
  const initialTeamIds = (search.teams ?? "")
    .split(",")
    .map((s: string) => s.trim())
    .filter(Boolean);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Team"
        title="Team Comparison"
        description="Compare 2 to 4 teams side by side. Raw, per-match, and difference vs the leader across every registered team statistic."
      />
      <TeamNav />
      <TeamComparisonView
        key={initialTeamIds.join("|") || "empty"}
        initialTeamIds={initialTeamIds}
      />
    </div>
  );
}
