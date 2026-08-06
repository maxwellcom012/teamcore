import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader } from "@/components/common/page-header";
import { MatchForm, type MatchFormValues } from "@/components/matches/match-form";
import { createMatch } from "@/lib/matches.functions";
import { listSeasons } from "@/lib/seasons.functions";
import { qk } from "@/lib/query-keys";

export const Route = createFileRoute("/_authenticated/matches/new")({
  component: NewMatch,
  head: () => ({ meta: [{ title: "New match — SHABANA FC" }] }),
});

function NewMatch() {
  const navigate = useNavigate();
  const seasonsQ = useQuery({ queryKey: qk.seasons, queryFn: () => listSeasons() });
  const activeSeason = (seasonsQ.data ?? []).find((s) => s.is_current) ?? (seasonsQ.data ?? [])[0];

  const m = useMutation({
    mutationFn: (v: MatchFormValues) => {
      const kickoff_at = new Date(
        `${v.kickoff_date}T${v.kickoff_time || "18:00"}:00`,
      ).toISOString();
      return createMatch({
        data: {
          opponent_name: v.opponent_name,
          competition_type: v.competition_type,
          competition_name: v.competition_name,
          kickoff_at,
          venue_type: v.venue_type,
          venue_name: v.venue_name,
          formation_own: v.formation_own,
          notes: v.notes,
          season_id: activeSeason!.id,
          duration_minutes: v.duration_minutes,
          score_own: v.score_own,
          score_opponent: v.score_opponent,
          abandoned: v.abandoned,
        },
      });
    },
    onSuccess: ({ id }) => {
      toast.success("Match created");
      navigate({ to: "/matches/$id", params: { id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Match Analysis"
        title="New match"
        description="Create a new match draft."
      />
      {activeSeason ? (
        <MatchForm submitLabel="Save draft" onSubmit={(v) => m.mutate(v)} saving={m.isPending} />
      ) : (
        <div className="rounded-md border p-4 text-sm text-muted-foreground">
          No active season configured.
        </div>
      )}
    </div>
  );
}
