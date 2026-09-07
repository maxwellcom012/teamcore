import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { MatchForm, type MatchFormValues } from "@/components/matches/match-form";
import { MatchVideoStep } from "@/components/matches/match-video-step";
import { SquadPicker, type RosterPlayer, type SquadEntry } from "@/components/matches/squad-picker";
import { createMatch, listMatches, saveMatchSquad } from "@/lib/matches.functions";
import { listCompetitions } from "@/lib/competitions.functions";
import { listPlayers } from "@/lib/players.functions";
import { listSeasons } from "@/lib/seasons.functions";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/matches/new")({
  component: NewMatch,
  head: () => ({
    meta: [
      { title: "New match — SHABANA FC" },
      {
        name: "description",
        content:
          "Create a match in three steps: match info, match video for each half, then the starting squad — then open the tagging workspace.",
      },
      { property: "og:title", content: "New match — SHABANA FC" },
      {
        property: "og:description",
        content: "Match info, video and squad in one guided flow before tagging begins.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const STEPS = [
  { key: 1, label: "Match info" },
  { key: 2, label: "Match video" },
  { key: 3, label: "Squad" },
];

function NewMatch() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [step, setStep] = useState(1);
  const [matchId, setMatchId] = useState<string | null>(null);
  const [formation, setFormation] = useState("4-3-3");

  const seasonsQ = useQuery({ queryKey: qk.seasons, queryFn: () => listSeasons() });
  const activeSeason = (seasonsQ.data ?? []).find((s) => s.is_current) ?? (seasonsQ.data ?? [])[0];

  const competitionsQ = useQuery({
    queryKey: qk.competitions.list(activeSeason?.id),
    queryFn: () => listCompetitions({ data: { seasonId: activeSeason!.id } }),
    enabled: Boolean(activeSeason?.id),
  });

  const listQ = useQuery({ queryKey: qk.matches.list({}), queryFn: () => listMatches({ data: {} }) });
  const opponentSuggestions = useMemo(
    () => Array.from(new Set((listQ.data ?? []).map((m) => m.opponent_name).filter(Boolean))).sort(),
    [listQ.data],
  );

  const rosterQ = useQuery({
    queryKey: qk.players.list({ status: "active" }),
    queryFn: () => listPlayers({ data: { status: "active", page: 1, pageSize: 200 } }),
    enabled: step === 3,
  });

  const create = useMutation({
    mutationFn: (v: MatchFormValues) => {
      const kickoff_at = new Date(
        `${v.kickoff_date}T${v.kickoff_time || "18:00"}:00`,
      ).toISOString();
      setFormation(v.formation_own ?? "4-3-3");
      return createMatch({
        data: {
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
          season_id: activeSeason!.id,
        },
      });
    },
    onSuccess: ({ id }) => {
      setMatchId(id);
      setStep(2);
      qc.invalidateQueries({ queryKey: qk.matches.list({}) });
      toast.success("Match created — you can leave and finish it later");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const squadM = useMutation({
    mutationFn: (entries: SquadEntry[]) =>
      saveMatchSquad({ data: { matchId: matchId!, entries } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.matches.squad(matchId!) });
      toast.success("Squad saved");
      navigate({ to: "/matches/$id/tag", params: { id: matchId! } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!activeSeason) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader eyebrow="Match Analysis" title="New match" />
        <div className="rounded-md border p-4 text-sm text-muted-foreground">
          No active season configured.
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Match Analysis"
        title="New match"
        description="Match info, then the video for each half, then the squad — the score and match length come from the workspace."
      />

      <ol className="flex flex-wrap items-center gap-2">
        {STEPS.map((s) => {
          const done = step > s.key;
          const active = step === s.key;
          return (
            <li key={s.key}>
              <button
                type="button"
                disabled={s.key > step || (s.key > 1 && !matchId)}
                onClick={() => setStep(s.key)}
                className={cn(
                  "flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors disabled:opacity-50",
                  active && "border-primary bg-primary text-primary-foreground",
                  done && !active && "border-primary/40 text-foreground",
                )}
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full border text-xs">
                  {done ? <Check className="h-3 w-3" /> : s.key}
                </span>
                {s.label}
              </button>
            </li>
          );
        })}
      </ol>

      {step === 1 && (
        <MatchForm
          submitLabel="Save and continue"
          competitions={competitionsQ.data ?? []}
          opponentSuggestions={opponentSuggestions}
          onSubmit={(v) => create.mutate(v)}
          saving={create.isPending}
        />
      )}

      {step === 2 && matchId && (
        <div className="space-y-4">
          <MatchVideoStep matchId={matchId} />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setStep(3)}>Continue to squad</Button>
            <Button variant="ghost" onClick={() => setStep(3)}>
              Skip for now
            </Button>
            <Button asChild variant="outline">
              <Link to="/matches/$id" params={{ id: matchId }}>
                Finish later
              </Link>
            </Button>
          </div>
        </div>
      )}

      {step === 3 && matchId && (
        <div className="space-y-4">
          <SquadPicker
            roster={(rosterQ.data?.rows ?? []) as RosterPlayer[]}
            initialEntries={[]}
            formationKey={formation}
            onFormationChange={setFormation}
            onSave={(entries) => squadM.mutate(entries)}
            saving={squadM.isPending}
          />
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link to="/matches/$id/tag" params={{ id: matchId }}>
                Open tagging workspace
              </Link>
            </Button>
            <Button asChild variant="ghost">
              <Link to="/matches/$id" params={{ id: matchId }}>
                Finish later
              </Link>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
