import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader } from "@/components/common/page-header";
import { MatchForm, type MatchFormValues } from "@/components/matches/match-form";
import { getMatch, updateMatchDraft } from "@/lib/matches.functions";
import { listCompetitions } from "@/lib/competitions.functions";
import { qk } from "@/lib/query-keys";

export const Route = createFileRoute("/_authenticated/matches/$id/edit")({
  component: EditMatch,
  head: () => ({ meta: [{ title: "Edit match — SHABANA FC" }] }),
});

function EditMatch() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const matchQ = useQuery({
    queryKey: qk.matches.detail(id),
    queryFn: () => getMatch({ data: { id } }),
  });

  const row = matchQ.data as
    | {
        opponent_name: string;
        competition_type: string;
        competition_name: string | null;
        competition_id: string | null;
        round_label: string | null;
        kickoff_at: string;
        venue_type: string;
        venue_name: string | null;
        formation_own: string | null;
        notes: string | null;
        season_id: string;
      }
    | undefined;

  const competitionsQ = useQuery({
    queryKey: qk.competitions.list(row?.season_id, true),
    queryFn: () => listCompetitions({ data: { seasonId: row!.season_id, includeArchived: true } }),
    enabled: Boolean(row?.season_id),
  });

  const m = useMutation({
    mutationFn: (v: MatchFormValues) => {
      const kickoff_at = new Date(
        `${v.kickoff_date}T${v.kickoff_time || "18:00"}:00`,
      ).toISOString();
      return updateMatchDraft({
        data: {
          id,
          opponent_name: v.opponent_name,
          competition_id: v.competition_id,
          competition_type: v.competition_type,
          competition_name: v.competition_name,
          round_label: v.round_label,
          kickoff_at,
          venue_type: v.venue_type,
          venue_name: v.venue_name,
          formation_own: v.formation_own,
          notes: v.notes,
        },
      });
    },
    onSuccess: () => {
      toast.success("Match updated");
      qc.invalidateQueries({ queryKey: qk.matches.detail(id) });
      qc.invalidateQueries({ queryKey: qk.matches.list({}) });
      navigate({ to: "/matches/$id", params: { id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const initial: Partial<MatchFormValues> | undefined = row
    ? (() => {
        const d = new Date(row.kickoff_at);
        const pad = (n: number) => String(n).padStart(2, "0");
        return {
          opponent_name: row.opponent_name,
          competition_id: row.competition_id ?? null,
          competition_type: row.competition_type,
          competition_name: row.competition_name ?? "",
          round_label: row.round_label ?? "",
          kickoff_date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
          kickoff_time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
          venue_type: row.venue_type,
          venue_name: row.venue_name ?? "",
          formation_own: row.formation_own ?? "4-3-3",
          notes: row.notes ?? "",
        };
      })()
    : undefined;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Match Analysis"
        title="Edit match"
        description="Update match details."
      />
      {matchQ.isLoading ? (
        <div className="rounded-md border p-4 text-sm text-muted-foreground">Loading…</div>
      ) : row && initial ? (
        <MatchForm
          initial={initial}
          competitions={competitionsQ.data ?? []}
          submitLabel="Save changes"
          onSubmit={(v) => m.mutate(v)}
          saving={m.isPending}
        />
      ) : (
        <div className="rounded-md border p-4 text-sm text-muted-foreground">
          Match not found.
        </div>
      )}
    </div>
  );
}
