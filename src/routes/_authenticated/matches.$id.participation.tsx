import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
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
  listEvents,
  listMatchParticipation,
  saveMatchParticipation,
} from "@/lib/matches.functions";
import { listVideoSources } from "@/lib/match-video.functions";
import { listPlayers } from "@/lib/players.functions";
import { deriveMatchLength } from "@/lib/matches/match-length";
import {
  deriveParticipation,
  type DerivedEventRow,
  type DerivedSquadRow,
} from "@/lib/matches/derived-participation";
import { qk } from "@/lib/query-keys";
import { MatchNotFound } from "@/components/matches/match-not-found";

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
  const eventsQ = useQuery({
    queryKey: qk.matches.events(id),
    queryFn: () => listEvents({ data: { matchId: id } }),
  });
  const videoQ = useQuery({
    queryKey: qk.matches.videoSources(id),
    queryFn: () => listVideoSources({ data: { matchId: id } }),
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

  const events = (eventsQ.data ?? []) as DerivedEventRow[];
  const videoSources = (videoQ.data ?? []) as Array<{ period: string; duration_ms: number | null }>;

  const length = useMemo(
    () =>
      deriveMatchLength({
        videoDurationsMs: videoSources
          .filter((s) => s.period === "first_half" || s.period === "second_half")
          .map((s) => s.duration_ms),
        lastTaggedMinute: events.reduce((max, e) => Math.max(max, e.minute ?? 0), 0),
        fallbackMinutes: match?.duration_minutes ?? null,
      }),
    [videoSources, events, match?.duration_minutes],
  );

  const squad = (squadQ.data ?? []) as ParticipationSquadRow[];
  const derived = useMemo(
    () => deriveParticipation(squad as DerivedSquadRow[], events, length.minutes),
    [squad, events, length.minutes],
  );

  if (matchQ.isSuccess && !matchQ.data) return <MatchNotFound />;
  if (!match) return <div className="text-sm text-muted-foreground">Loading…</div>;

  const roster = (rosterQ.data?.rows ?? []) as ParticipationRosterPlayer[];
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
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Minutes are measured from the workspace — who started, substitutions on and off, and red
        cards — against a match length of {length.minutes} minutes ({length.label.toLowerCase()}).
        Rows you change by hand are marked “Manual”.
      </p>
      <ParticipationEditor
        matchDuration={length.minutes}
        lengthLabel={length.label}
        derived={derived}
        abandoned={Boolean(match.abandoned)}
        roster={roster}
        squad={squad}
        initial={initial}
        saving={saveM.isPending}
        onSave={(entries) => saveM.mutate(entries)}
      />
    </div>
  );
}
