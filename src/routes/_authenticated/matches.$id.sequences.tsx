import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { SequenceWorkspace } from "@/components/matches/sequences/sequence-workspace";
import {
  getMatch,
  listEvents,
  getMatchSquad,
  listMatchParticipation,
} from "@/lib/matches.functions";
import { listPlayers } from "@/lib/players.functions";
import { qk } from "@/lib/query-keys";
import { MatchNotFound } from "@/components/matches/match-not-found";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

export const Route = createFileRoute("/_authenticated/matches/$id/sequences")({
  head: () => ({
    meta: [
      { title: "Sequence Analysis — SHABANA FC" },
      {
        name: "description",
        content:
          "Own-team possession sequences: build-up and attacking phases, outcomes, confidence and synchronized video clips.",
      },
      { property: "og:title", content: "Sequence Analysis — SHABANA FC" },
      {
        property: "og:description",
        content:
          "Possession-sequence analysis with event maps, honest data quality and video playback.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MatchSequencesPage,
});

function MatchSequencesPage() {
  const { id } = Route.useParams();
  const matchQ = useQuery({
    queryKey: qk.matches.detail(id),
    queryFn: () => getMatch({ data: { id } }),
  });
  const eventsQ = useQuery({
    queryKey: qk.matches.events(id),
    queryFn: () => listEvents({ data: { matchId: id } }),
  });
  const rosterQ = useQuery({
    queryKey: qk.players.list({ status: "active" }),
    queryFn: () => listPlayers({ data: { status: "active", page: 1, pageSize: 200 } }),
  });
  const squadQ = useQuery({
    queryKey: qk.matches.squad(id),
    queryFn: () => getMatchSquad({ data: { matchId: id } }),
  });
  const partQ = useQuery({
    queryKey: [...qk.matches.detail(id), "participation"],
    queryFn: () => listMatchParticipation({ data: { matchId: id } }),
  });

  if (matchQ.isSuccess && !matchQ.data) return <MatchNotFound />;

  if (!matchQ.data || !eventsQ.data || !rosterQ.data || !squadQ.data || !partQ.data) {
    return <div className="p-6 text-sm text-muted-foreground">Loading sequences…</div>;
  }

  const fullRoster = (rosterQ.data?.rows ?? []) as RosterPlayer[];
  const events = eventsQ.data as unknown as OverlayEvent[];

  // Same roster rule as the Visualization Center: squad first, widen by
  // participation so clip overlays and names stay consistent.
  const squadIds = new Set((squadQ.data ?? []).map((p: { player_id: string }) => p.player_id));
  const participationIds = new Set(
    (partQ.data ?? [])
      .filter((p: any) => p.participated !== false)
      .map((p: any) => p.player_id as string),
  );
  const hasSquadInfo = squadIds.size > 0 || participationIds.size > 0;
  const roster = fullRoster.filter(
    (p) => !hasSquadInfo || squadIds.has(p.id) || participationIds.has(p.id),
  );

  const m = matchQ.data as unknown as Record<string, unknown>;
  const opponent = (m["opponent_name"] ?? m["opponent"]) as string | null;
  const matchLabel = opponent ? `vs ${opponent}` : "Match";

  return (
    <div className="h-[calc(100dvh-9rem)] min-h-0">
      <SequenceWorkspace
        matchId={id}
        events={events}
        roster={roster}
        attackDirection={(m["attack_direction"] ?? null) as Record<string, "left" | "right"> | null}
        matchLabel={matchLabel}
      />
    </div>
  );
}
