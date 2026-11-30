import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { TaggingWorkspace } from "@/components/matches/tagging/tagging-workspace";
import { getMatch, getMatchSquad, type SquadRow } from "@/lib/matches.functions";
import { listPlayers } from "@/lib/players.functions";
import { qk } from "@/lib/query-keys";
import type { RosterPlayer } from "@/components/matches/squad-picker";

export const Route = createFileRoute("/_authenticated/matches/$id/tag")({
  component: TagPage,
  head: () => ({ meta: [
    { title: "Match Tagging — TeamCore" },
    { name: "description", content: "Tag match events, shot origins, goalkeeper saves and goal placement in TeamCore." },
    { property: "og:title", content: "Match Tagging — TeamCore" },
    { property: "og:description", content: "Match event and goalkeeper save tagging with recorded video moments." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
});

function TagPage() {
  const { id } = Route.useParams();
  const matchQ = useQuery({
    queryKey: qk.matches.detail(id),
    queryFn: () => getMatch({ data: { id } }),
  });
  const squadQ = useQuery({
    queryKey: qk.matches.squad(id),
    queryFn: () => getMatchSquad({ data: { matchId: id } }),
  });
  const rosterQ = useQuery({
    queryKey: qk.players.list({ status: "active" }),
    queryFn: () => listPlayers({ data: { status: "active", page: 1, pageSize: 200 } }),
  });

  const notFound = matchQ.isError || (matchQ.isSuccess && !matchQ.data);
  if (notFound) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        This match could not be found. It may have been deleted, or the link is incorrect.{" "}
        <Link to="/matches" className="text-primary underline">
          Back to matches
        </Link>
      </div>
    );
  }

  if (!matchQ.data || !squadQ.data || !rosterQ.data) {
    return <div className="p-6 text-sm text-muted-foreground">Loading tagging workspace…</div>;
  }

  const match = matchQ.data as {
    opponent_name: string;
    status: string;
    formation_own: string | null;
  };
  const roster = (rosterQ.data?.rows ?? []) as RosterPlayer[];

  return (
    <TaggingWorkspace
      matchId={id}
      opponent={match.opponent_name}
      status={match.status}
      formationKey={match.formation_own ?? "4-3-3"}
      squad={squadQ.data as SquadRow[]}
      roster={roster}
    />
  );
}
