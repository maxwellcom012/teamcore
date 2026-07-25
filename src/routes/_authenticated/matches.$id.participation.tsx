import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ParticipationEditor,
  type ParticipationDraft,
  type ParticipationRosterPlayer,
  type ParticipationSquadRow,
} from "@/components/matches/participation-editor";
import {
  getMatch,
  getMatchSquad,
  listMatchParticipation,
  saveMatchParticipation,
} from "@/lib/matches.functions";
import { listPlayers } from "@/lib/players.functions";
import { qk } from "@/lib/query-keys";

export const Route = createFileRoute("/_authenticated/matches/$id/participation")({
  component: MatchParticipationPage,
});

function MatchParticipationPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();

  const matchQ = useQuery({
    queryKey: qk.matches.detail(id),
    queryFn: () => getMatch({ data: { id } }),
  });
  const squadQ = useQuery({
    queryKey: qk.matches.squad(id),
    queryFn: () => getMatchSquad({ data: { matchId: id } }),
  });
  const partQ = useQuery({
    queryKey: qk.matches.participation(id),
    queryFn: () => listMatchParticipation({ data: { matchId: id } }),
  });
  const rosterQ = useQuery({
    queryKey: qk.players.list({ status: "active" }),
    queryFn: () => listPlayers({ data: { status: "active", page: 1, pageSize: 200 } }),
  });

  const saveM = useMutation({
    mutationFn: (entries: ParticipationDraft[]) =>
      saveMatchParticipation({
        data: {
          matchId: id,
          entries: entries.map((e) => ({
            player_id: e.player_id,
            squad_player_id: e.squad_player_id,
            position: e.position,
            is_starter: e.is_starter,
            minute_in: e.minute_in,
            minute_out: e.minute_out,
            is_captain: e.is_captain,
            notes: e.notes,
          })),
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.matches.participation(id) });
      toast.success("Participation saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const match = matchQ.data as
    | { duration_minutes: number | null; abandoned: boolean | null }
    | undefined;
  if (!match) return <div className="text-sm text-muted-foreground">Loading…</div>;

  const roster = (rosterQ.data?.rows ?? []) as ParticipationRosterPlayer[];
  const squad = (squadQ.data ?? []) as ParticipationSquadRow[];
  const initial: ParticipationDraft[] = (partQ.data ?? []).map((r) => ({
    player_id: r.player_id,
    squad_player_id: r.squad_player_id,
    position: r.position,
    is_starter: r.is_starter,
    minute_in: r.minute_in,
    minute_out: r.minute_out,
    is_captain: r.is_captain,
    notes: r.notes,
  }));

  return (
    <ParticipationEditor
      matchDuration={match.duration_minutes ?? 90}
      abandoned={Boolean(match.abandoned)}
      roster={roster}
      squad={squad}
      initial={initial}
      saving={saveM.isPending}
      onSave={(entries) => saveM.mutate(entries)}
    />
  );
}
