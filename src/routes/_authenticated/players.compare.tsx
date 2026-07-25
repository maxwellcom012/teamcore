import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { zodValidator } from "@tanstack/zod-adapter";
import { PageHeader } from "@/components/common/page-header";
import { PlayerComparisonView } from "@/components/player-comparison";

const searchSchema = z.object({
  // Comma-separated ids, e.g. ?players=abc,def,ghi
  players: z.string().optional(),
});

export const Route = createFileRoute("/_authenticated/players/compare")({
  validateSearch: zodValidator(searchSchema),
  component: PlayerComparePage,
  head: () => ({
    meta: [
      { title: "Player Comparison — SHABANA FC" },
      {
        name: "description",
        content:
          "Compare 2 to 4 players side by side across the shared statistics engine with matching filters.",
      },
      { property: "og:title", content: "Player Comparison — SHABANA FC" },
      {
        property: "og:description",
        content:
          "Side-by-side player statistics comparison for 2–4 players — raw, per 90, and leader highlighting.",
      },
    ],
  }),
});

function PlayerComparePage() {
  const search = Route.useSearch();
  const initialPlayerIds = (search.players ?? "")
    .split(",")
    .map((s: string) => s.trim())
    .filter(Boolean);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Squad"
        title="Player Comparison"
        description="Compare 2 to 4 players side by side. Raw, per 90, and difference vs the leader — across all categories."
      />
      <PlayerComparisonView
        key={initialPlayerIds.join("|") || "empty"}
        initialPlayerIds={initialPlayerIds}
      />
    </div>
  );
}
