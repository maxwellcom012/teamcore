// Team Profile → Transition Analysis (Phase 8.7).
//
// Read-only consumer. Match scope comes from the Team Statistics engine;
// sequences come from the shared Sequence Engine. Every number is computed in
// @/lib/team-transitions. No pressing, PPDA, packing, pitch-control or
// opponent-pressure metric exists here, and no duration-based "fast
// transition" verdict is produced — the taxonomy does not support either.

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { listPlayers } from "@/lib/players.functions";
import { qk } from "@/lib/query-keys";
import { getTeamStatisticsDataset } from "@/lib/team-statistics.functions";
import { createTeamStatisticsEngine, type TeamStatisticFilters } from "@/lib/team-statistics";
import { getTeamSequenceDataset } from "@/lib/team-sequences.functions";
import { buildSequenceDataset } from "@/lib/sequences/sequence-dataset";
import { selectScopedMatchIds, type TeamSequenceScope } from "@/lib/team-sequence-analysis";
import {
  analyseTeamTransitions,
  type TransitionEvent,
} from "@/lib/team-transitions";
import { Bars, Empty, Panel, Stat, fmt, pct } from "@/components/team-passing/passing-primitives";

import {
  ATTACK_LEGEND,
  DEFENCE_LEGEND,
  MapLegend,
  TransitionLossMap,
  TransitionProgressionMap,
  TransitionStartMap,
} from "./transition-maps";
import { useTeamFilters, toSequenceScope } from "@/lib/team-filters";
import { analysePossessionLoss } from "@/lib/team-possession-loss";
import { PossessionLossPanel } from "./possession-loss-panel";
import { TeamGlobalFilterBar } from "@/components/team-profile/team-filter-bar";

interface RosterPlayer {
  id: string;
  full_name: string;
  jersey_number?: number | null;
}

const first = <T,>(v: T | T[] | undefined): T | undefined => (Array.isArray(v) ? v[0] : v);


const toBars = (rows: { key: string; label: string; count: number; share: number | null }[]) =>
  rows
    .filter((r) => r.count > 0)
    .map((r) => ({ key: r.key, label: r.label, count: r.count, hint: pct(r.share) }));

export function TeamTransitionsView() {
  const { filters } = useTeamFilters();

  const datasetQ = useQuery({
    queryKey: ["team-statistics", "dataset"] as const,
    queryFn: () => getTeamStatisticsDataset(),
  });
  const sequenceQ = useQuery({
    queryKey: ["team-sequences-dataset"] as const,
    queryFn: () => getTeamSequenceDataset(),
  });
  const rosterQ = useQuery({
    queryKey: ["players", "list", { status: "all", pageSize: 200 }] as const,
    queryFn: () => listPlayers({ data: { status: "all", page: 1, pageSize: 200 } }),
  });

  const engine = useMemo(
    () => (datasetQ.data ? createTeamStatisticsEngine(datasetQ.data) : null),
    [datasetQ.data],
  );

  const built = useMemo(
    () => (sequenceQ.data ? buildSequenceDataset(sequenceQ.data) : null),
    [sequenceQ.data],
  );

  const scopedMatchIds = useMemo(() => {
    if (!sequenceQ.data) return null;
    return new Set(selectScopedMatchIds(sequenceQ.data.matches, toSequenceScope(filters)));
  }, [sequenceQ.data, filters]);

  const analysis = useMemo(() => {
    if (!built || !sequenceQ.data || !scopedMatchIds) return null;
    const sequences = built.sequences.filter((s) => !!s.match_id && scopedMatchIds.has(s.match_id));
    const events = sequenceQ.data.events.filter(
      (e) => !!e.match_id && scopedMatchIds.has(e.match_id),
    ) as unknown as TransitionEvent[];
    const matchCount = engine ? engine.getContext(filters).totalMatches : scopedMatchIds.size;
    return analyseTeamTransitions(sequences, events, matchCount);
  }, [built, sequenceQ.data, scopedMatchIds, engine, filters]);

  // Loss → regain reuses the SAME scoped sequences and the same persisted
  // events and orientation the Sequence Engine already read.
  const lossAnalysis = useMemo(() => {
    if (!built || !sequenceQ.data || !scopedMatchIds) return null;
    const sequences = built.sequences.filter((s) => !!s.match_id && scopedMatchIds.has(s.match_id));
    const eventsByMatch = new Map<string, typeof sequenceQ.data.events>();
    for (const e of sequenceQ.data.events) {
      if (!e.match_id || !scopedMatchIds.has(e.match_id)) continue;
      const list = eventsByMatch.get(e.match_id);
      if (list) list.push(e);
      else eventsByMatch.set(e.match_id, [e]);
    }
    const orientationByMatch = new Map(
      [...built.orientationByMatch].map(([id, o]) => [id, o.config] as const),
    );
    return analysePossessionLoss({
      sequences,
      eventsByMatch: eventsByMatch as never,
      orientationByMatch,
    });
  }, [built, sequenceQ.data, scopedMatchIds]);

  const matchLabel = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of built?.contexts ?? []) m.set(c.matchId, c.label);
    return m;
  }, [built]);

  const roster = useMemo(
    () => new Map(((rosterQ.data?.rows ?? []) as RosterPlayer[]).map((p) => [p.id, p])),
    [rosterQ.data],
  );
  const nameOf = (id: string) => {
    const p = roster.get(id);
    if (!p) return "Unknown player";
    return p.jersey_number ? `${p.full_name} (${p.jersey_number})` : p.full_name;
  };


  if (datasetQ.isLoading || sequenceQ.isLoading) return <LoadingRows rows={6} />;
  const error = datasetQ.error ?? sequenceQ.error;
  if (error) {
    return (
      <ErrorState
        message={(error as Error).message}
        reset={() => {
          datasetQ.refetch();
          sequenceQ.refetch();
        }}
      />
    );
  }
  if (!analysis) return null;

  const a = analysis;
  const f = a.attacking.funnel;

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      {/* ---------- filters + scope ---------- */}
      <div className="flex flex-col gap-3">
        <TeamGlobalFilterBar />
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">What is included</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1.5 text-[11px] text-muted-foreground">
            <div>
              <span className="font-medium text-foreground">{a.matches}</span> played matches ·{" "}
              <span className="font-medium text-foreground">{f.transitions}</span> attacking
              transitions ·{" "}
              <span className="font-medium text-foreground">{a.defensive.total}</span> defensive
              transitions.
            </div>
            <div>Regains with a tagged location: {a.coverage.withStartLocation}</div>
            {a.coverage.withoutStartLocation > 0 ? (
              <div>
                Without a location, kept off the maps: {a.coverage.withoutStartLocation}
              </div>
            ) : null}
            <div>With a drawable regain-to-end path: {a.coverage.withProgressionPath}</div>
            <div>Reviewable on video: {a.coverage.videoAvailable}</div>
            {a.coverage.unknownStarts > 0 ? (
              <div>
                Possessions whose start was never tagged: {a.coverage.unknownStarts} — counted
                nowhere in the regain comparisons.
              </div>
            ) : null}
            <div>
              Goals against us: {a.coverage.concededGoals} · linked to one of our losses by tagged
              order: {a.coverage.concededLinkedToLoss}
            </div>
            <div className="pt-1">
              Timing is only reported, never classified: {a.coverage.timingReliable} transitions
              have a reliable clock, {a.coverage.timingUnreliable} do not. No fast/slow verdict is
              produced from it, and no pressing or opponent-pressure figure exists in this app.
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ---------- analysis ---------- */}
      <div className="flex min-w-0 flex-col gap-4">
        {/* attacking transition funnel */}
        <Panel
          title="Attacking transition — regain to end product"
          source="derived"
          note="A possession that begins with a tagged regain. Entries are progression, not chances: reaching the final third is not a shot."
        >
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <Stat label="Transitions" value={fmt(f.transitions)} />
            <Stat
              label="Regain → final third"
              value={fmt(f.reachedFinalThird)}
              hint={`${pct(f.toFinalThird)} of ${f.spatiallyMeasurable} measurable`}
            />
            <Stat
              label="Regain → box"
              value={fmt(f.boxEntries)}
              hint={`${pct(f.toBox)} of measurable`}
            />
            <Stat label="Regain → shot" value={fmt(f.withShot)} hint={pct(f.toShot)} />
            <Stat
              label="Shot on target"
              value={fmt(f.withShotOnTarget)}
              hint={pct(f.toShotOnTarget)}
            />
            <Stat label="Regain → goal" value={fmt(f.withGoal)} hint={pct(f.toGoal)} />
          </div>
          {f.spatiallyMeasurable < f.transitions ? (
            <div className="mt-2 text-[11px] text-muted-foreground">
              {f.transitions - f.spatiallyMeasurable} transitions carry no usable coordinates, so
              final-third and box questions cannot be answered for them.
            </div>
          ) : null}
        </Panel>

        {lossAnalysis ? <PossessionLossPanel analysis={lossAnalysis} /> : null}

        {/* maps */}
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel
            title="Transition start map"
            source="tagged"
            note="Where we won the ball back, coloured by how far that possession travelled. Our attack runs to the right."
          >
            <TransitionStartMap
              rows={a.attacking.rows}
              emptyText="No regain in this scope carries a tagged location."
            />
            <MapLegend items={ATTACK_LEGEND} />
          </Panel>

          <Panel
            title="Transition progression map"
            source="derived"
            note="Regain point to the last tagged ball position of the same possession. Nothing between the two points is interpolated."
          >
            <TransitionProgressionMap
              rows={a.attacking.rows}
              emptyText="No transition has both a tagged start and a tagged end."
            />
            <MapLegend items={ATTACK_LEGEND} />
          </Panel>

          <Panel
            title="Regain source"
            source="tagged"
            note="Read straight from the tagged start of the possession."
          >
            <Bars rows={toBars(a.attacking.bySource)} />
          </Panel>

          <Panel
            title="Regain zone"
            source="derived"
            note="Third and lane of the regain, in our attacking orientation. Only located regains count."
          >
            <Bars rows={toBars(a.attacking.byRegainThird)} />
            <div className="mt-3">
              <Bars rows={toBars(a.attacking.byRegainChannel)} />
            </div>
          </Panel>

          <Panel
            title="First action after the regain"
            source="tagged"
            note="The first own on-ball action of the possession. A possession with no tagged on-ball action is shown as not tagged."
          >
            <Bars rows={toBars(a.attacking.byFirstAction)} />
          </Panel>

          <Panel
            title="Transition outcome distribution"
            source="derived"
            note="How each transition finished, using the shared sequence outcome — no outcome is re-defined here."
          >
            <Bars rows={toBars(a.attacking.byOutcome)} />
          </Panel>
        </div>

        {/* players involved */}
        <Panel
          title="Players involved in attacking transitions"
          source="tagged"
          note="Involvement counts a player once per transition they were tagged in. First actions are the regain's first on-ball action."
        >
          {a.attacking.players.length === 0 ? (
            <Empty>No player is tagged in a transition in this scope.</Empty>
          ) : (
            <div className="max-h-[320px] overflow-auto">
              <table className="w-full text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="py-1 text-left">Player</th>
                    <th className="py-1 text-right">Transitions</th>
                    <th className="py-1 text-right">First actions</th>
                    <th className="py-1 text-right">Shots</th>
                    <th className="py-1 text-right">Goals</th>
                  </tr>
                </thead>
                <tbody>
                  {a.attacking.players.map((p) => (
                    <tr key={p.playerId} className="border-t border-border/50">
                      <td className="py-1.5">{nameOf(p.playerId)}</td>
                      <td className="py-1.5 text-right tabular-nums">{p.transitions}</td>
                      <td className="py-1.5 text-right tabular-nums">{p.firstActions}</td>
                      <td className="py-1.5 text-right tabular-nums">{p.shots}</td>
                      <td className="py-1.5 text-right tabular-nums">{p.goals}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        {/* defensive transition */}
        <Panel
          title="Defensive transition — after we lose it"
          source="derived"
          note="Starts from a tagged loss of our possession. Only what was actually tagged next is counted; opponent possession is out of scope."
        >
          <div className="grid gap-2 sm:grid-cols-4">
            <Stat label="Defensive transitions" value={fmt(a.defensive.total)} />
            <Stat
              label="Ball recovered"
              value={fmt(a.defensive.recovered)}
              hint={pct(a.defensive.recoveryRate)}
            />
            <Stat
              label="Goal conceded"
              value={fmt(a.defensive.conceded)}
              hint="Linked by tagged order only"
            />
            <Stat
              label="Nothing tagged after"
              value={fmt(
                a.defensive.byOutcome.find((r) => r.key === "not_tagged")?.count ?? 0,
              )}
            />
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <div>
              <div className="mb-2 text-xs font-medium">Where we lost it</div>
              <TransitionLossMap
                rows={a.defensive.rows}
                emptyText="No loss in this scope carries a tagged location."
              />
              <MapLegend items={DEFENCE_LEGEND} />
            </div>
            <div className="flex flex-col gap-4">
              <div>
                <div className="mb-2 text-xs font-medium">Transition outcome</div>
                <Bars rows={toBars(a.defensive.byOutcome)} />
              </div>
              <div>
                <div className="mb-2 text-xs font-medium">How the ball was lost</div>
                <Bars rows={toBars(a.defensive.byLossReason)} />
              </div>
              <div>
                <div className="mb-2 text-xs font-medium">Loss third</div>
                <Bars rows={toBars(a.defensive.byLossThird)} />
              </div>
            </div>
          </div>
          <div className="mt-3 text-[11px] text-muted-foreground">
            A conceded goal is attached to a loss only when the tagged order places it before our
            next on-ball action. Cause, scorer and route are never inferred, and immediate
            defensive work is counted only where those actions were tagged.
          </div>
        </Panel>

        {/* trend */}
        <Panel
          title="Match by match"
          source="derived"
          note="Same definitions in every row, so matches can be compared directly."
        >
          {a.trends.length === 0 ? (
            <Empty>No match in this scope carries a transition.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="py-1 text-left">Match</th>
                    <th className="py-1 text-right">Att. transitions</th>
                    <th className="py-1 text-right">Final third</th>
                    <th className="py-1 text-right">Box</th>
                    <th className="py-1 text-right">Shots</th>
                    <th className="py-1 text-right">Goals</th>
                    <th className="py-1 text-right">Def. transitions</th>
                    <th className="py-1 text-right">Recovered</th>
                    <th className="py-1 text-right">Conceded</th>
                  </tr>
                </thead>
                <tbody>
                  {a.trends.map((t) => (
                    <tr key={t.matchId} className="border-t border-border/50">
                      <td className="py-1.5">{matchLabel.get(t.matchId) ?? "Match"}</td>
                      <td className="py-1.5 text-right tabular-nums">{t.attackingTransitions}</td>
                      <td className="py-1.5 text-right tabular-nums">{t.reachedFinalThird}</td>
                      <td className="py-1.5 text-right tabular-nums">{t.boxEntries}</td>
                      <td className="py-1.5 text-right tabular-nums">{t.shots}</td>
                      <td className="py-1.5 text-right tabular-nums">{t.goals}</td>
                      <td className="py-1.5 text-right tabular-nums">{t.defensiveTransitions}</td>
                      <td className="py-1.5 text-right tabular-nums">{t.recovered}</td>
                      <td className="py-1.5 text-right tabular-nums">{t.conceded}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="mt-2">
            <Badge variant="outline">Own team only</Badge>
          </div>
        </Panel>
      </div>
    </div>
  );
}
