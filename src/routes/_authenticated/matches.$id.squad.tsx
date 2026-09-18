import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { SquadPicker, type RosterPlayer, type SquadEntry } from "@/components/matches/squad-picker";
import { getMatch, getMatchSquad, saveMatchSquad, updateMatchDraft } from "@/lib/matches.functions";
import { listPlayers } from "@/lib/players.functions";
import { qk } from "@/lib/query-keys";
import { MatchNotFound } from "@/components/matches/match-not-found";

export const Route = createFileRoute("/_authenticated/matches/$id/squad")({
  component: MatchSquadPage,
});

function MatchSquadPage() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const qc = useQueryClient();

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

  const saveM = useMutation({
    mutationFn: (entries: SquadEntry[]) => saveMatchSquad({ data: { matchId: id, entries } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.matches.squad(id) });
      toast.success("Squad saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const formationM = useMutation({
    mutationFn: (formation: string) => updateMatchDraft({ data: { id, formation_own: formation } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.matches.detail(id) }),
  });

  const match = matchQ.data as { formation_own: string | null } | undefined;
  const roster = (rosterQ.data?.rows ?? []) as RosterPlayer[];
  const initialEntries = (
    (squadQ.data ?? []) as Array<{
      player_id: string;
      role: string;
      shirt_number: number | null;
      position_code: string | null;
      is_captain: boolean;
    }>
  ).map((e) => ({
    player_id: e.player_id,
    role: (e.role as "starter" | "substitute" | "unused_sub") ?? "starter",
    shirt_number: e.shirt_number,
    position_code: e.position_code,
    is_captain: e.is_captain,
  }));

  if (matchQ.isSuccess && !matchQ.data) return <MatchNotFound />;
  if (!match) return <div className="text-sm text-muted-foreground">Loading…</div>;

  return (
    <SquadPicker
      roster={roster}
      initialEntries={initialEntries}
      formationKey={match.formation_own ?? "4-3-3"}
      onFormationChange={(k) => formationM.mutate(k)}
      onSave={(entries) =>
        saveM.mutate(entries, { onSuccess: () => nav({ to: "/matches/$id", params: { id } }) })
      }
      saving={saveM.isPending}
    />
  );
}
