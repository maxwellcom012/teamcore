// Team Profile → Sequence Analysis (Phase 7.4).
//
// Read-only consumer of the shared Sequence Engine across every match. The
// engine runs in memory at display time; nothing here writes to the database,
// re-tags an event, or re-derives sequence logic.

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { listPlayers } from "@/lib/players.functions";
import { getTeamSequenceDataset } from "@/lib/team-sequences.functions";
import { aggregateTeamSequences } from "@/lib/team-sequences";
import {
  reconstructSequences,
  type MatchSequence,
  type SequenceStartReason,
  type SequenceType,
  type SequenceOutcome,
} from "@/lib/sequences";
import {
  END_REASON_LABEL,
  SEQUENCE_OUTCOME_LABEL,
  SEQUENCE_TYPE_LABEL,
  START_REASON_LABEL,
} from "@/components/matches/sequences/sequence-labels";
import { resolveSequenceOrientation } from "@/components/matches/sequences/sequence-orientation";
import type { AttackDirectionMap } from "@/components/matches/maps/map-engine/orient-events";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";

function pct(v: number | null, suffix = "%"): string {
  return v == null ? "Not enough data" : `${Math.round(v * 100)}${suffix}`;
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-border/60 bg-card/40 p-3">
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums">{value}</div>
      {hint ? <div className="mt-0.5 text-[11px] text-muted-foreground">{hint}</div> : null}
    </div>
  );
}

function Bars({
  rows,
  total,
}: {
  rows: { key: string; label: string; count: number }[];
  total: number;
}) {
  if (rows.length === 0) {
    return <div className="text-sm text-muted-foreground">Nothing tagged yet.</div>;
  }
  const max = Math.max(...rows.map((r) => r.count), 1);
  return (
    <div className="flex flex-col gap-2">
      {rows.map((r) => (
        <div key={r.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
          <div className="min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate text-xs">{r.label}</span>
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {total > 0 ? `${Math.round((r.count / total) * 100)}%` : "—"}
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary/70"
                style={{ width: `${(r.count / max) * 100}%` }}
              />
            </div>
          </div>
          <span className="w-8 text-right text-xs tabular-nums">{r.count}</span>
        </div>
      ))}
    </div>
  );
}

function toRows<T extends string>(
  counts: Record<string, number> | Partial<Record<T, number>>,
  labels: Record<T, string>,
): { key: string; label: string; count: number }[] {
  return Object.entries(counts)
    .map(([key, count]) => ({
      key,
      label: labels[key as T] ?? key,
      count: count ?? 0,
    }))
    .sort((a, b) => b.count - a.count);
}

export function TeamSequencesView() {
  const datasetQ = useQuery({
    queryKey: ["team-sequences-dataset"],
    queryFn: () => getTeamSequenceDataset(),
  });
  const rosterQ = useQuery({
    queryKey: ["players", "list", { status: "active" }],
    queryFn: () => listPlayers({ data: { status: "active", page: 1, pageSize: 200 } }),
  });

  const built = useMemo(() => {
    const dataset = datasetQ.data;
    if (!dataset) return null;

    const byMatch = new Map<string, OverlayEvent[]>();
    for (const raw of dataset.events) {
      const e = raw as unknown as OverlayEvent;
      const id = e.match_id;
      if (!id) continue;
      const list = byMatch.get(id);
      if (list) list.push(e);
      else byMatch.set(id, [e]);
    }

    const labels = new Map<string, { label: string; competition: string | null }>();
    const sequences: MatchSequence[] = [];
    for (const m of dataset.matches) {
      const events = byMatch.get(m.id) ?? [];
      labels.set(m.id, {
        label: m.opponent_name ? `vs ${m.opponent_name}` : "Match",
        competition: m.competition_name ?? null,
      });
      if (events.length === 0) continue;
      const orientation = resolveSequenceOrientation(
        events,
        (m.attack_direction ?? null) as AttackDirectionMap | null,
      );
      sequences.push(
        ...reconstructSequences({
          events: events as unknown as Parameters<typeof reconstructSequences>[0]["events"],
          orientation: orientation.config,
        }).sequences,
      );
    }

    return aggregateTeamSequences(sequences, labels);
  }, [datasetQ.data]);

  const roster = useMemo(
    () => new Map(((rosterQ.data?.rows ?? []) as RosterPlayer[]).map((p) => [p.id, p])),
    [rosterQ.data],
  );

  const nameOf = (id: string) => {
    const p = roster.get(id);
    if (!p) return "Unknown player";
    return p.jersey_number ? `${p.full_name} (${p.jersey_number})` : p.full_name;
  };

  if (datasetQ.isLoading) return <LoadingRows count={6} />;
  if (datasetQ.error) return <ErrorState message="Could not load sequence data." />;
  if (!built) return null;

  if (built.summary.total === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Sequence Analysis</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          No own-team possession sequences were reconstructed from the tagged events. Tag a match
          first — nothing is invented here.
        </CardContent>
      </Card>
    );
  }

  const s = built.summary;
  const startRows = toRows<SequenceStartReason>(built.byStartReason, START_REASON_LABEL);
  const typeRows = toRows<SequenceType>(s.complete.byType, SEQUENCE_TYPE_LABEL);
  const outcomeRows = toRows<SequenceOutcome>(s.byOutcome, SEQUENCE_OUTCOME_LABEL);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Sequence Volume</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          <Stat label="Sequences" value={String(s.total)} hint={`${built.matchesWithSequences} matches`} />
          <Stat label="Complete" value={String(s.complete.total)} hint="Start tagged" />
          <Stat label="Partial possessions" value={String(s.partial.total)} hint="Start not tagged" />
          <Stat
            label="End in a shot"
            value={pct(built.shooting.shotRate)}
            hint={`${built.shooting.sequencesWithShot} sequences`}
          />
          <Stat label="Shots" value={String(built.shooting.shots)} hint={`${built.shooting.shotsOnTarget} on target`} />
          <Stat label="Goals" value={String(built.shooting.goals)} hint={pct(built.shooting.goalPerShotRate, " per shot").replace("Not enough data", "No shots")} />
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>How possession starts</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-3 text-[11px] text-muted-foreground">
              Complete sequences only ({s.complete.total}) — partial possessions have no tagged
              start, so they are never counted here.
            </p>
            <Bars rows={startRows} total={s.complete.total} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Sequence types</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-3 text-[11px] text-muted-foreground">
              Complete sequences only. Unclassified stays unclassified — no forced labelling.
            </p>
            <Bars rows={typeRows} total={s.complete.total} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Sequence outcomes</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-3 text-[11px] text-muted-foreground">
              All sequences ({s.total}), including partial possessions.
            </p>
            <Bars rows={outcomeRows} total={s.total} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Attacking reach</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat
            label="Final-third entry"
            value={pct(built.entries.finalThirdRate)}
            hint={`${built.entries.finalThirdEntries} of ${built.entries.measurableFinalThird} measurable`}
          />
          <Stat
            label="Box entry"
            value={pct(built.entries.boxRate)}
            hint={`${built.entries.boxEntries} of ${built.entries.measurableBox} measurable`}
          />
          <Stat
            label="Avg events / sequence"
            value={built.progression.avgEvents ? built.progression.avgEvents.toFixed(1) : "—"}
            hint={`Complete sequences (${built.progression.completeConsidered})`}
          />
          <Stat
            label="Progressive actions"
            value={String(built.progression.progressiveActions)}
            hint={`Avg passes ${built.progression.avgPasses ? built.progression.avgPasses.toFixed(1) : "—"}`}
          />
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {[
          { title: "Most frequent sequence starters", rows: built.topStarters },
          { title: "Most frequent sequence finishers", rows: built.topFinishers },
        ].map((panel) => (
          <Card key={panel.title}>
            <CardHeader>
              <CardTitle>{panel.title}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {panel.rows.length === 0 ? (
                <div className="text-sm text-muted-foreground">
                  No player was tagged at that point of a sequence.
                </div>
              ) : (
                panel.rows.slice(0, 8).map((r) => (
                  <div key={r.playerId} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate">{nameOf(r.playerId)}</span>
                    <Badge variant="secondary" className="tabular-nums">
                      {r.count}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        ))
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Per match</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-[11px] uppercase text-muted-foreground">
              <tr className="text-left">
                <th className="py-2 pr-3 font-medium">Match</th>
                <th className="py-2 pr-3 text-right font-medium">Sequences</th>
                <th className="py-2 pr-3 text-right font-medium">Complete</th>
                <th className="py-2 pr-3 text-right font-medium">Partial</th>
                <th className="py-2 pr-3 text-right font-medium">FT entry</th>
                <th className="py-2 pr-3 text-right font-medium">Box</th>
                <th className="py-2 pr-3 text-right font-medium">Shots</th>
                <th className="py-2 text-right font-medium">Goals</th>
              </tr>
            </thead>
            <tbody>
              {built.perMatch.map((m) => (
                <tr key={m.matchId} className="border-t border-border/50">
                  <td className="py-2 pr-3">
                    <div className="truncate">{m.label}</div>
                    {m.competition ? (
                      <div className="text-[11px] text-muted-foreground">{m.competition}</div>
                    ) : null}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">{m.total}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{m.complete}</td>
                  <td className="py-2 pr-3 text-right tabular-nums text-muted-foreground">
                    {m.partial}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">{m.finalThirdEntries}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{m.boxEntries}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{m.shots}</td>
                  <td className="py-2 text-right tabular-nums">{m.goals}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Data quality</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2 text-xs">
          <Badge variant="outline">
            {s.withSpatialData} sequences with usable coordinates
          </Badge>
          <Badge variant="outline">{s.withReliableVideo} with reliable video</Badge>
          <Badge variant="outline">{s.ambiguous} ambiguous transitions</Badge>
          <Badge variant="outline">
            {built.withReliableTiming} with reliable timing · {built.withheldTiming} without
          </Badge>
          <span className="w-full pt-1 text-muted-foreground">
            Tempo and fast-attack verdicts stay unavailable while per-event timing is unreliable.
            Partial possessions are counted in volume and outcomes, never in start-based
            comparisons.
          </span>
        </CardContent>
      </Card>
    </div>
  );
}
