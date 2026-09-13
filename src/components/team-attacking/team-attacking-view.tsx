// Team Profile → Attacking Analysis (Phase 8.5).
//
// Read-only consumer. Match scope and orientation come from the Team Statistics
// engine; sequences come from the shared Sequence Engine through
// `buildSequenceDataset`. Every number is computed in @/lib/team-attacking.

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
  analyseAttackingSequences,
  analyseTeamAttacking,
  type AttackEvent,
} from "@/lib/team-attacking";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import { Bars, Empty, Panel, Stat, fmt, pct } from "@/components/team-passing/passing-primitives";

import { ShotChannelMap, ShotMapLegend, ShotZoneMap, TeamShotMap } from "./attacking-maps";
import { useTeamFilters, toSequenceScope } from "@/lib/team-filters";
import { TeamGlobalFilterBar } from "@/components/team-profile/team-filter-bar";

const first = <T,>(v: T | T[] | undefined): T | undefined =>
  Array.isArray(v) ? v[0] : v;


export function TeamAttackingView() {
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

  const scoped = useMemo(() => {
    if (!engine) return null;
    const ctx = engine.getContext(filters);
    return {
      analysis: analyseTeamAttacking(ctx.events as unknown as AttackEvent[], ctx.totalMatches),
      matches: ctx.matches,
    };
  }, [engine, filters]);
  const analysis = scoped?.analysis ?? null;

  // Real match identity for the match-by-match table: opponent + date, never
  // "Match 1". Falls back to the date alone when the opponent is not recorded.
  const matchLabel = useMemo(() => {
    const map = new Map<string, { name: string; date: string; score: string | null }>();
    for (const m of scoped?.matches ?? []) {
      const date = m.kickoff_at
        ? new Date(m.kickoff_at).toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          })
        : "";
      map.set(m.id, {
        name: m.opponent_name?.trim() ? `vs ${m.opponent_name.trim()}` : "Unnamed opponent",
        date,
        score:
          m.score_own != null && m.score_opponent != null
            ? `${m.score_own}–${m.score_opponent}`
            : null,
      });
    }
    return map;
  }, [scoped]);


  const built = useMemo(
    () => (sequenceQ.data ? buildSequenceDataset(sequenceQ.data) : null),
    [sequenceQ.data],
  );

  const sequenceReport = useMemo(() => {
    if (!built || !sequenceQ.data) return null;
    const ids = new Set(
      selectScopedMatchIds(sequenceQ.data.matches, toSequenceScope(filters)),
    );
    return analyseAttackingSequences(
      built.sequences.filter((s) => !!s.match_id && ids.has(s.match_id)),
    );
  }, [built, sequenceQ.data, filters]);

  const roster = useMemo(
    () => new Map(((rosterQ.data?.rows ?? []) as RosterPlayer[]).map((p) => [p.id, p])),
    [rosterQ.data],
  );
  const nameOf = (id: string) => {
    const p = roster.get(id);
    if (!p) return "Unknown player";
    return p.jersey_number ? `${p.full_name} (${p.jersey_number})` : p.full_name;
  };


  if (datasetQ.isLoading) return <LoadingRows rows={6} />;
  if (datasetQ.error) {
    return (
      <ErrorState message={(datasetQ.error as Error).message} reset={() => datasetQ.refetch()} />
    );
  }
  if (!analysis) return null;

  const a = analysis;
  const sr = sequenceReport;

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
              <span className="font-medium text-foreground">{a.shots.attempts}</span> shot attempts
              (a scored shot counts once).
            </div>
            <div>Shots with a tagged location: {a.shots.withLocation}</div>
            {a.shots.withoutLocation > 0 ? (
              <div>Without a location, kept out of the maps: {a.shots.withoutLocation}</div>
            ) : null}
            <div>Shots the xG model could value: {a.xg.valued}</div>
            {a.xg.unvalued > 0 ? <div>Not valued: {a.xg.unvalued}</div> : null}
            <div className="pt-1">
              A final-third or box entry is progression, not a chance — whether a shot followed is
              shown separately.
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ---------- analysis ---------- */}
      <div className="flex min-w-0 flex-col gap-4">
        {/* volume */}
        <Panel
          title="Volume"
          source="tagged"
          note="How much we did. Counts only, no quality judgement."
        >
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
            <Stat label="Shots" value={fmt(a.shots.attempts)} />
            <Stat label="On target" value={fmt(a.shots.onTarget)} />
            <Stat label="Blocked" value={fmt(a.shots.blocked)} />
            <Stat label="Goals" value={fmt(a.shots.goals)} />
            <Stat
              label="Touches in the box"
              value={fmt(a.boxTouches)}
              hint="Ball actions whose touch point is inside the area"
            />
          </div>
        </Panel>

        {/* efficiency + conversion */}
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel
            title="Efficiency (xG)"
            source="derived"
            note="Chance quality from location, angle and distance. One value per shot."
          >
            <div className="grid gap-2 sm:grid-cols-2">
              <Stat label="Total xG" value={fmt(a.xg.total, 2)} />
              <Stat label="xG per shot" value={fmt(a.xg.perShot, 3)} />
              <Stat
                label="Goals − xG"
                value={a.xg.goalsMinusXg == null ? "—" : fmt(a.xg.goalsMinusXg, 2)}
                hint="Positive = we scored more than the chances suggested"
              />
              <Stat
                label="Valued from location only"
                value={pct(a.xg.locationOnlyShare)}
                hint="No body part or assist context tagged"
              />
            </div>
            <div className="mt-3">
              <Bars
                rows={a.xg.buckets.map((b) => ({ key: b.key, label: b.label, count: b.count }))}
              />
            </div>
          </Panel>

          <Panel
            title="Conversion"
            source="derived"
            note="How often one step produced the next. Rates only where the denominator exists."
          >
            <div className="grid gap-2 sm:grid-cols-2">
              <Stat label="Shots on target" value={pct(a.onTargetShare)} />
              <Stat label="Shot to goal" value={pct(a.shotConversion)} />
              <Stat
                label="Sequence to shot"
                value={pct(sr?.sequenceToShot ?? null)}
                hint={sr ? `${sr.shotProducing} of ${sr.sequences} sequences` : undefined}
              />
              <Stat
                label="Sequence to goal"
                value={pct(sr?.sequenceToGoal ?? null)}
                hint={sr ? `${sr.goalProducing} goal-producing sequences` : undefined}
              />
              <Stat
                label="Final-third entry to shot"
                value={pct(sr?.finalThirdToShot ?? null)}
                hint={
                  sr
                    ? `${sr.shotsAfterFinalThirdEntry} of ${sr.finalThirdEntries} entries`
                    : undefined
                }
              />
              <Stat
                label="Box entry to shot"
                value={pct(sr?.boxEntryToShot ?? null)}
                hint={sr ? `${sr.shotsAfterBoxEntry} of ${sr.boxEntries} entries` : undefined}
              />
            </div>
          </Panel>
        </div>

        {/* maps */}
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel title="Shot map" source="tagged" note="One dot per shot, at its tagged location.">
            <TeamShotMap points={a.shotPoints} />
            <ShotMapLegend />
          </Panel>
          <Panel
            title="Shot origin zones"
            source="derived"
            note="Shading is shot volume; the small line shows goals and xG."
          >
            <ShotZoneMap zones={a.shotZones} />
          </Panel>
          <Panel
            title="Attacking channels"
            source="derived"
            note="Which lane our shots come from, facing the opposition goal."
          >
            <ShotChannelMap channels={a.shotChannels} />
          </Panel>
          <Panel
            title="Progression into the danger areas"
            source="derived"
            note="Sequence Engine output. Entries are progression, never chances."
          >
            {sr ? (
              <div className="grid gap-2 sm:grid-cols-2">
                <Stat label="Sequences" value={fmt(sr.sequences)} />
                <Stat
                  label="Measurable for entries"
                  value={fmt(sr.measurableEntries)}
                  hint="Sequences where reach could be judged"
                />
                <Stat label="Final-third entries" value={fmt(sr.finalThirdEntries)} />
                <Stat label="Box entries" value={fmt(sr.boxEntries)} />
                <Stat label="Shot-producing sequences" value={fmt(sr.shotProducing)} />
                <Stat label="Shots on target from sequences" value={fmt(sr.shotOnTargetProducing)} />
              </div>
            ) : sequenceQ.isLoading ? (
              <LoadingRows rows={3} />
            ) : (
              <Empty>Sequence data is not available for the selected matches.</Empty>
            )}
          </Panel>
        </div>

        {/* carries and creation */}
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel
            title="Dribbles and carries"
            source="tagged"
            note="Progressive carries need both a start and an end point."
          >
            <div className="grid gap-2 sm:grid-cols-2">
              <Stat label="Attempts" value={fmt(a.carries.totals.attempts)} />
              <Stat label="Completed" value={fmt(a.carries.totals.successful)} />
              <Stat label="Progressive carries" value={fmt(a.carries.progressive)} />
              <Stat
                label="Without both ends"
                value={fmt(a.carries.unmeasurable)}
                hint="Cannot be judged as progressive"
              />
            </div>
          </Panel>

          <Panel
            title="Chance creation actions"
            source="tagged"
            note="Only what was tagged as such. No assist is inferred."
          >
            <div className="flex flex-col gap-3">
              {a.creation.map((row) => (
                <div key={row.type} className="rounded-lg border border-border/60 p-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-medium">{row.label}</span>
                    <Badge variant="outline">{fmt(row.totals.attempts)} attempts</Badge>
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    {`Completed ${fmt(row.totals.successful)} · from the final third ${fmt(
                      row.fromFinalThird,
                    )}`}
                    {row.totals.undecided > 0
                      ? ` · result not tagged ${fmt(row.totals.undecided)}`
                      : ""}
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>

        {/* contributors */}
        <Panel
          title="Players in shot-producing sequences"
          source="tagged"
          note="Involvement, not credit: being in the sequence is not an assist."
        >
          {sr && sr.contributors.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="py-1 text-left">Player</th>
                    <th className="py-1 text-right">Sequences</th>
                    <th className="py-1 text-right">Shots</th>
                    <th className="py-1 text-right">Goals</th>
                  </tr>
                </thead>
                <tbody>
                  {sr.contributors.map((c) => (
                    <tr key={c.playerId} className="border-t border-border/50">
                      <td className="py-1.5">{nameOf(c.playerId)}</td>
                      <td className="py-1.5 text-right tabular-nums">{c.sequences}</td>
                      <td className="py-1.5 text-right tabular-nums">{c.shots}</td>
                      <td className="py-1.5 text-right tabular-nums">{c.goals}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No sequence in the selected matches produced a shot.</Empty>
          )}
        </Panel>

        {/* trends */}
        <Panel
          title="Match by match"
          source="derived"
          note="Volume, efficiency and finishing per match."
        >
          {a.trends.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="py-1 text-left">Match</th>
                    <th className="py-1 text-right">Shots</th>
                    <th className="py-1 text-right">Goals</th>
                    <th className="py-1 text-right">xG</th>
                    <th className="py-1 text-right">Box touches</th>
                  </tr>
                </thead>
                <tbody>
                  {a.trends.map((t) => {
                    const m = matchLabel.get(t.matchId);
                    return (
                      <tr key={t.matchId} className="border-t border-border/50">
                        <td className="py-1.5">
                          <span className="font-medium text-foreground">
                            {m?.name ?? "Unknown match"}
                          </span>
                          {m?.score ? (
                            <span className="ml-1.5 tabular-nums text-muted-foreground">
                              {m.score}
                            </span>
                          ) : null}
                          {m?.date ? (
                            <span className="block text-[11px] text-muted-foreground">
                              {m.date}
                            </span>
                          ) : null}
                        </td>
                        <td className="py-1.5 text-right tabular-nums">{t.shots}</td>
                        <td className="py-1.5 text-right tabular-nums">{t.goals}</td>
                        <td className="py-1.5 text-right tabular-nums">{fmt(t.xg, 2)}</td>
                        <td className="py-1.5 text-right tabular-nums">{t.boxTouches}</td>
                      </tr>
                    );
                  })}

                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No attacking action is tagged in the selected matches.</Empty>
          )}
        </Panel>
      </div>
    </div>
  );
}
