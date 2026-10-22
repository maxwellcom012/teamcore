import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { VisualizationWorkspace } from "@/components/matches/maps/visualization-workspace";
import {
  getMatch,
  listEvents,
  listPossessions,
  getMatchSquad,
  listMatchParticipation,
} from "@/lib/matches.functions";
import { listPlayers } from "@/lib/players.functions";
import { qk } from "@/lib/query-keys";
import { MatchNotFound } from "@/components/matches/match-not-found";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

export const Route = createFileRoute("/_authenticated/matches/$id/visualization")({
  head: () => ({
    meta: [
      { title: "Match Visualization — SHABANA FC" },
      {
        name: "description",
        content:
          "Football maps engine — pass, shot, defensive and set piece maps for tagged match events.",
      },
      { property: "og:title", content: "Match Visualization — SHABANA FC" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      {
        property: "og:description",
        content:
          "Football maps engine — pass, shot, defensive and set piece maps for tagged match events.",
      },
    ],
  }),
  component: VisualizationPage,
});

function VisualizationPage() {
  const { id } = Route.useParams();
  const matchQ = useQuery({
    queryKey: qk.matches.detail(id),
    queryFn: () => getMatch({ data: { id } }),
  });
  const eventsQ = useQuery({
    queryKey: qk.matches.events(id),
    queryFn: () => listEvents({ data: { matchId: id } }),
  });
  const possQ = useQuery({
    queryKey: qk.matches.possessions(id),
    queryFn: () => listPossessions({ data: { matchId: id } }),
  });
  const rosterQ = useQuery({
    queryKey: qk.players.list({ status: "active" }),
    queryFn: () => listPlayers({ data: { status: "active", page: 1, pageSize: 200 } }),
  });
  // Load the squad so filters can restrict to players who actually played.
  const squadQ = useQuery({
    queryKey: qk.matches.squad(id),
    queryFn: () => getMatchSquad({ data: { matchId: id } }),
  });

  const partQ = useQuery({
    queryKey: [...qk.matches.detail(id), "participation"],
    queryFn: () => listMatchParticipation({ data: { matchId: id } }),
  });

  const minutes = new Map<string, number | null>(
    (partQ.data ?? []).map((r) => [r.player_id, r.minutes_played]),
  );

  if (matchQ.isSuccess && !matchQ.data) return <MatchNotFound />;

  if (!matchQ.data || !eventsQ.data || !rosterQ.data || !possQ.data || !squadQ.data) {
    return <div className="p-6 text-sm text-muted-foreground">Loading visualization…</div>;
  }

  const roster = (rosterQ.data?.rows ?? []) as RosterPlayer[];
  const events = eventsQ.data as unknown as OverlayEvent[];
  const possessions = ((possQ.data as unknown as Array<{ id: string; team: string }>) ?? []).map(
    (p, i) => ({ id: p.id, index: i + 1, team: p.team }),
  );

  const m = matchQ.data as unknown as Record<string, unknown>;

  return (
    <VisualizationWorkspace
      matchId={id}
      events={events}
      minutes={minutes}
      roster={roster}
      possessions={possessions}
      attackDirection={
        (m?.["attack_direction"] ?? null) as Record<string, "left" | "right"> | null
      }
      match={{
        opponent: (m?.["opponent_name"] ?? m?.["opponent"]) as string | null,
        competition: (m?.["competition"] ?? m?.["competition_name"]) as string | null,
        matchDate: (m?.["match_date"] ?? m?.["kickoff_at"]) as string | null,
        venue: m?.["venue"] as string | null,
        homeAway: (m?.["home_away"] ?? m?.["venue_type"]) as string | null,
        goalsFor: (m?.["goals_for"] ?? m?.["score_for"]) as number | null,
        goalsAgainst: (m?.["goals_against"] ?? m?.["score_against"]) as number | null,
        status: m?.["status"] as string | null,
      }}
    />
  );
}

