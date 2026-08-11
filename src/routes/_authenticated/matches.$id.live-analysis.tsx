import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LiveAnalysisWorkspace } from "@/components/matches/live/live-analysis-workspace";
import { getMatch } from "@/lib/matches.functions";
import { listPlayers } from "@/lib/players.functions";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";
import type { RosterPlayer } from "@/components/matches/squad-picker";

export const Route = createFileRoute("/_authenticated/matches/$id/live-analysis")({
  head: () => ({
    meta: [
      { title: "Live Game Analysis | SHABANA FC" },
      {
        name: "description",
        content:
          "Tag build-up, transitions, pressing and box entries live during the match with an authoritative match clock.",
      },
      { property: "og:title", content: "Live Game Analysis | SHABANA FC" },
      {
        property: "og:description",
        content: "Real-time tactical observation workspace for SHABANA FC analysts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LiveAnalysisPage,
});

function LiveAnalysisPage() {
  const { id } = Route.useParams();
  const { hasPermission } = usePermissions();
  const canTag = hasPermission("match_analysis.tag") || hasPermission("match_analysis.manage");

  const matchQ = useQuery({
    queryKey: qk.matches.detail(id),
    queryFn: () => getMatch({ data: { id } }),
  });
  const rosterQ = useQuery({
    queryKey: qk.players.list({ status: "active" }),
    queryFn: () => listPlayers({ data: { status: "active", page: 1, pageSize: 200 } }),
  });

  if (!canTag) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        You do not have permission to run live match analysis.
      </div>
    );
  }
  if (!matchQ.data || !rosterQ.data) {
    return <div className="p-6 text-sm text-muted-foreground">Loading live analysis…</div>;
  }
  const match = matchQ.data as { opponent_name: string };
  const roster = (rosterQ.data?.rows ?? []) as RosterPlayer[];

  return (
    <LiveAnalysisWorkspace matchId={id} opponent={match.opponent_name} roster={roster} />
  );
}
