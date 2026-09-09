// Team Profile → Sequence & Build-up Analysis (Phase 8.4).
//
// Read-only. The sequences come from the shared Sequence Engine through
// `buildSequenceDataset` (one reconstruction path, no page-level logic), and
// every number comes from `analyseTeamSequences` / `aggregateSequences`.

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { listPlayers } from "@/lib/players.functions";
import { listSeasons } from "@/lib/seasons.functions";
import { qk } from "@/lib/query-keys";
import { getTeamSequenceDataset } from "@/lib/team-sequences.functions";
import { buildSequenceDataset } from "@/lib/sequences/sequence-dataset";
import type {
  SequenceFilter,
  SequenceOutcome,
  SequenceType,
  ZoneKey,
} from "@/lib/sequences";
import type { PitchThird } from "@/lib/pitch-orientation";
import {
  analyseTeamSequences,
  selectScopedMatchIds,
  START_ZONE_KEYS,
  ZONE_LABEL,
  type TeamSequenceScope,
} from "@/lib/team-sequence-analysis";
import {
  END_REASON_LABEL,
  SEQUENCE_OUTCOME_LABEL,
  SEQUENCE_TYPE_LABEL,
  START_REASON_LABEL,
} from "@/components/matches/sequences/sequence-labels";
import { Bars, Empty, Panel, Stat, fmt, pct } from "@/components/team-passing/passing-primitives";
import type { RosterPlayer } from "@/components/matches/squad-picker";

import { EntryChannelMap, SequenceProgressionMap, SequenceStartMap } from "./sequence-maps";

const ALL = "all";

const TYPE_KEYS: SequenceType[] = [
  "build_up",
  "gk_build_up",
  "restart_build_up",
  "midfield_progression",
  "final_third_attack",
  "direct_attack",
  "transition_to_attack",
  "regain_to_attack",
  "long_possession",
  "unclassified",
];

const OUTCOME_KEYS: SequenceOutcome[] = [
  "goal",
  "shot_on_target",
  "shot",
  "box_entry",
  "final_third_entry",
  "progression",
  "retained",
  "stopped",
  "turnover",
  "unsuccessful_final_action",
  "offside",
  "foul",
];

function rate(value: number | null): string {
  return value == null ? "Not enough data" : `${Math.round(value * 100)}%`;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

function countRows<T extends string>(
  counts: Partial<Record<T, number>> | Record<string, number>,
  labels: Record<string, string>,
): { key: string; label: string; count: number }[] {
  return Object.entries(counts)
    .map(([key, count]) => ({ key, label: labels[key] ?? key, count: (count as number) ?? 0 }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count);
}

export function TeamSequenceAnalysisView() {
  const [scope, setScope] = useState<TeamSequenceScope>({});
  const [type, setType] = useState<string>(ALL);
  const [startZone, setStartZone] = useState<string>(ALL);
  const [outcome, setOutcome] = useState<string>(ALL);
  const [playerId, setPlayerId] = useState<string>(ALL);

  const datasetQ = useQuery({
    queryKey: ["team-sequences-dataset"],
    queryFn: () => getTeamSequenceDataset(),
  });
  const seasonsQ = useQuery({ queryKey: qk.seasons, queryFn: () => listSeasons() });
  const rosterQ = useQuery({
    queryKey: ["players", "list", { status: "all", pageSize: 200 }] as const,
    queryFn: () => listPlayers({ data: { status: "all", page: 1, pageSize: 200 } }),
  });

  const built = useMemo(() => {
    if (!datasetQ.data) return null;
    return buildSequenceDataset(datasetQ.data);
  }, [datasetQ.data]);

  const filter: SequenceFilter = useMemo(() => {
    const f: SequenceFilter = {};
    if (type !== ALL) f.types = [type as SequenceType];
    if (startZone !== ALL && startZone !== "unknown") f.startThirds = [startZone as PitchThird];
    if (outcome !== ALL) f.outcomes = [outcome as SequenceOutcome];
    if (playerId !== ALL) f.playerIds = [playerId];
    return f;
  }, [type, startZone, outcome, playerId]);

  const analysis = useMemo(() => {
    if (!built || !datasetQ.data) return null;
    return analyseTeamSequences({
      sequences: built.sequences,
      contexts: built.contexts,
      matches: datasetQ.data.matches,
      scope,
      filter,
    });
  }, [built, datasetQ.data, scope, filter]);

  const matchOptions = useMemo(() => {
    if (!datasetQ.data) return [] as { id: string; label: string }[];
    const ids = new Set(selectScopedMatchIds(datasetQ.data.matches, { ...scope, matchId: undefined }));
    return datasetQ.data.matches
      .filter((m) => ids.has(m.id))
      .map((m) => ({
        id: m.id,
        label: `${m.opponent_name ? `vs ${m.opponent_name}` : "Match"}${
          m.kickoff_at ? ` · ${m.kickoff_at.slice(0, 10)}` : ""
        }`,
      }));
  }, [datasetQ.data, scope]);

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
  const agg = a.aggregate;
  const s = agg.summary;

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      {/* ---------- filters ---------- */}
      <div className="flex flex-col gap-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Filters</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Field label="Season">
              <Select
                value={scope.seasonId ?? ALL}
                onValueChange={(v) =>
                  setScope((p) => {
                    const next = { ...p };
                    if (v === ALL) delete next.seasonId;
                    else next.seasonId = v;
                    return next;
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All seasons</SelectItem>
                  {(seasonsQ.data ?? []).map((x) => (
                    <SelectItem key={x.id} value={x.id}>
                      {x.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Competition">
              <Select
                value={scope.competitionTypes?.[0] ?? ALL}
                onValueChange={(v) =>
                  setScope((p) => {
                    const next = { ...p };
                    if (v === ALL) delete next.competitionTypes;
                    else next.competitionTypes = [v];
                    return next;
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All competitions</SelectItem>
                  <SelectItem value="league">League</SelectItem>
                  <SelectItem value="cup">Cup</SelectItem>
                  <SelectItem value="tournament">Tournament</SelectItem>
                  <SelectItem value="friendly">Friendly</SelectItem>
                  <SelectItem value="training_match">Training match</SelectItem>
                </SelectContent>
              </Select>
            </Field>

            <Field label="Venue">
              <Select
                value={scope.venue ?? ALL}
                onValueChange={(v) =>
                  setScope((p) => {
                    const next = { ...p };
                    if (v === ALL) delete next.venue;
                    else next.venue = v as "home" | "away";
                    return next;
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Home &amp; away</SelectItem>
                  <SelectItem value="home">Home</SelectItem>
                  <SelectItem value="away">Away</SelectItem>
                </SelectContent>
              </Select>
            </Field>

            <div className="grid grid-cols-2 gap-2">
              <Field label="From">
                <input
                  type="date"
                  value={scope.dateFrom ?? ""}
                  onChange={(e) =>
                    setScope((p) => {
                      const next = { ...p };
                      if (e.target.value) next.dateFrom = e.target.value;
                      else delete next.dateFrom;
                      return next;
                    })
                  }
                  className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                />
              </Field>
              <Field label="To">
                <input
                  type="date"
                  value={scope.dateTo ?? ""}
                  onChange={(e) =>
                    setScope((p) => {
                      const next = { ...p };
                      if (e.target.value) next.dateTo = e.target.value;
                      else delete next.dateTo;
                      return next;
                    })
                  }
                  className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                />
              </Field>
            </div>

            <Field label="Match">
              <Select
                value={scope.matchId ?? ALL}
                onValueChange={(v) =>
                  setScope((p) => {
                    const next = { ...p };
                    if (v === ALL) delete next.matchId;
                    else next.matchId = v;
                    return next;
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All matches</SelectItem>
                  {matchOptions.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Sequence type">
              <Select value={type} onValueChange={setType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All types</SelectItem>
                  {TYPE_KEYS.map((t) => (
                    <SelectItem key={t} value={t}>
                      {SEQUENCE_TYPE_LABEL[t]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Start zone">
              <Select value={startZone} onValueChange={setStartZone}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Any start zone</SelectItem>
                  {START_ZONE_KEYS.filter((z) => z !== "unknown").map((z) => (
                    <SelectItem key={z} value={z}>
                      {ZONE_LABEL[z as ZoneKey]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Outcome">
              <Select value={outcome} onValueChange={setOutcome}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Any outcome</SelectItem>
                  {OUTCOME_KEYS.map((o) => (
                    <SelectItem key={o} value={o}>
                      {SEQUENCE_OUTCOME_LABEL[o]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Player involved">
              <Select value={playerId} onValueChange={setPlayerId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Any player</SelectItem>
                  {[...roster.values()].map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {nameOf(p.id)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setScope({});
                setType(ALL);
                setStartZone(ALL);
                setOutcome(ALL);
                setPlayerId(ALL);
              }}
            >
              Reset
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">What is included</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1 text-[11px] text-muted-foreground">
            <div>
              <span className="font-medium text-foreground">{s.total}</span> sequences from{" "}
              <span className="font-medium text-foreground">{a.matches}</span> played matches.
            </div>
            <div>{s.complete.total} with a tagged start · {s.partial.total} partial possessions</div>
            <div>{s.withSpatialData} with usable coordinates</div>
            <div>{s.withReliableVideo} reviewable on video</div>
            <div>{agg.timing.sequencesWithReliableTiming} with reliable timing</div>
            <div className="pt-1">
              Our team only. Partial possessions count in volume and outcomes, never in start-based
              comparisons.
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ---------- analysis ---------- */}
      <div className="flex min-w-0 flex-col gap-4">
        {s.total === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>Sequence &amp; Build-up Analysis</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              No own-team possession sequences match this selection. Nothing here is invented — tag
              a match, or widen the filters.
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <Stat
                label="Sequences"
                value={fmt(agg.volume.totalSequences)}
                hint={`${fmt(agg.volume.sequencesPerMatch.value, 1)} per match`}
              />
              <Stat label="Complete" value={fmt(agg.volume.completeSequences)} hint="Start tagged" />
              <Stat
                label="Partial"
                value={fmt(agg.volume.partialSequences)}
                hint="Start not tagged"
              />
              <Stat
                label="Avg actions"
                value={fmt(agg.volume.avgEventsPerSequence.value, 1)}
                hint={`${fmt(agg.volume.avgPassesPerSequence.value, 1)} passes`}
              />
              <Stat
                label="End in a shot"
                value={rate(agg.attack.sequenceToShotRate.value)}
                hint={`${agg.attack.sequenceToShotRate.count} sequences`}
              />
              <Stat
                label="End in a goal"
                value={rate(agg.attack.sequenceToGoalRate.value)}
                hint={`${agg.attack.sequenceToGoalRate.count} sequences`}
              />
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <Panel
                title="Sequence volume by match"
                source="derived"
                note="One bar per match in the current selection."
              >
                <Bars
                  rows={agg.trends.perMatch.map((m) => ({
                    key: m.matchId,
                    label: m.label,
                    count: m.total,
                    hint: `${m.shots} shots · ${m.goals} goals`,
                  }))}
                />
              </Panel>

              <Panel
                title="Sequence outcomes"
                source="derived"
                note="Mutually exclusive: a sequence appears exactly once, at its highest outcome."
              >
                <Bars rows={countRows(s.byOutcome, SEQUENCE_OUTCOME_LABEL)} />
              </Panel>

              <Panel
                title="How possession starts"
                source="tagged"
                note={`Complete sequences only (${s.complete.total}).`}
              >
                <Bars rows={countRows(agg.byStartReason, START_REASON_LABEL)} />
              </Panel>

              <Panel title="Sequence types" source="derived">
                <Bars rows={countRows(agg.byType, SEQUENCE_TYPE_LABEL)} />
              </Panel>
            </div>

            <Panel
              title="Sequences by start zone"
              source="derived"
              note="Where the first tagged action of the possession happened, and what followed."
            >
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-[11px] uppercase text-muted-foreground">
                    <tr className="text-left">
                      <th className="py-2 pr-3 font-medium">Start zone</th>
                      <th className="py-2 pr-3 text-right font-medium">Sequences</th>
                      <th className="py-2 pr-3 text-right font-medium">FT entries</th>
                      <th className="py-2 pr-3 text-right font-medium">Box entries</th>
                      <th className="py-2 pr-3 text-right font-medium">Shots</th>
                      <th className="py-2 pr-3 text-right font-medium">Goals</th>
                      <th className="py-2 text-right font-medium">Shot rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {a.startZoneRows.map((r) => (
                      <tr key={r.zone} className="border-t border-border/50">
                        <td className="py-2 pr-3">{r.label}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{r.sequences}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{r.finalThirdEntries}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{r.boxEntries}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{r.shots}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{r.goals}</td>
                        <td className="py-2 text-right tabular-nums">{rate(r.shotRate.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>

            <Panel
              title="Attack types"
              source="derived"
              note="Every group is an engine classification — no page-level definition."
            >
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-[11px] uppercase text-muted-foreground">
                    <tr className="text-left">
                      <th className="py-2 pr-3 font-medium">Group</th>
                      <th className="py-2 pr-3 text-right font-medium">Sequences</th>
                      <th className="py-2 pr-3 text-right font-medium">Share</th>
                      <th className="py-2 pr-3 text-right font-medium">FT entry</th>
                      <th className="py-2 pr-3 text-right font-medium">Box entry</th>
                      <th className="py-2 pr-3 text-right font-medium">Shot</th>
                      <th className="py-2 text-right font-medium">Goal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {a.groups.map((g) => (
                      <tr key={g.key} className="border-t border-border/50">
                        <td className="py-2 pr-3">
                          <div>{g.label}</div>
                          <div className="text-[11px] text-muted-foreground">{g.definition}</div>
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">{g.profile.sequences}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {rate(g.profile.share.value)}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {rate(g.profile.finalThirdEntryRate.value)}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {rate(g.profile.boxEntryRate.value)}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {rate(g.profile.shotRate.value)}
                        </td>
                        <td className="py-2 text-right tabular-nums">
                          {rate(g.profile.goalRate.value)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-[11px] text-muted-foreground">
                Fast attacks:{" "}
                {a.fastAttacks.gated
                  ? "unavailable — per-event timing quality is not sufficient for a tempo verdict."
                  : `${a.fastAttacks.count} of ${a.fastAttacks.measurable} sequences with usable timing.`}
              </p>
            </Panel>

            <div className="grid gap-4 xl:grid-cols-2">
              <Panel
                title="Build-up Start Map"
                source="tagged"
                note="First tagged action of each possession. Highlighted dots ended in a shot."
              >
                <SequenceStartMap
                  points={agg.spatial.startPoints}
                  highlight={(p) =>
                    p.outcome === "goal" || p.outcome === "shot" || p.outcome === "shot_on_target"
                  }
                />
              </Panel>

              <Panel
                title="Progression Map"
                source="derived"
                note="Start → end of each build-up possession. Highlighted arrows reached the final third."
              >
                <SequenceProgressionMap paths={agg.spatial.buildUpPaths} />
              </Panel>

              <Panel
                title="Final-third Entry Map"
                source="derived"
                note="The engine records the entry channel, not an exact entry point, so the channel band is shaded."
              >
                <EntryChannelMap counts={a.finalThirdChannels} area="final_third" />
              </Panel>

              <Panel
                title="Box Entry Map"
                source="derived"
                note="Channel of the box entry, as recorded by the engine."
              >
                <EntryChannelMap counts={a.boxEntryChannels} area="box" />
              </Panel>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <Panel
                title="Build-up success patterns"
                source="derived"
                note="A build-up counts as successful when it reached the final third."
              >
                {a.buildUp.measurable === 0 ? (
                  <Empty>No build-up possession could be measured in this selection.</Empty>
                ) : (
                  <>
                    <div className="mb-3 grid grid-cols-3 gap-3">
                      <Stat label="Measured" value={fmt(a.buildUp.measurable)} />
                      <Stat label="Successful" value={fmt(a.buildUp.successes)} />
                      <Stat label="Success rate" value={rate(a.buildUp.successRate.value)} />
                    </div>
                    <Bars rows={countRows(a.buildUp.successOutcomes, SEQUENCE_OUTCOME_LABEL)} />
                  </>
                )}
              </Panel>

              <Panel
                title="Build-up failure patterns"
                source="derived"
                note="Why build-ups that never reached the final third stopped."
              >
                {a.buildUp.failures === 0 ? (
                  <Empty>No measured build-up failed in this selection.</Empty>
                ) : (
                  <Bars rows={countRows(a.buildUp.failureReasons, END_REASON_LABEL)} />
                )}
              </Panel>

              <Panel title="Progression reach" source="derived">
                <div className="grid grid-cols-2 gap-3">
                  <Stat
                    label="Final-third entries"
                    value={rate(agg.progression.finalThirdEntries.value)}
                    hint={`${agg.progression.finalThirdEntries.count} of ${agg.progression.finalThirdEntries.measurable} measurable`}
                  />
                  <Stat
                    label="Box entries"
                    value={rate(agg.progression.boxEntries.value)}
                    hint={`${agg.progression.boxEntries.count} of ${agg.progression.boxEntries.measurable} measurable`}
                  />
                  <Stat
                    label="Left our own third"
                    value={rate(agg.progression.middleThirdProgression.value)}
                    hint={`${agg.progression.middleThirdProgression.count} of ${agg.progression.middleThirdProgression.measurable} defensive starts`}
                  />
                  <Stat
                    label="With a progressive action"
                    value={rate(agg.progression.progressiveSequences.value)}
                    hint={`${agg.progression.progressiveSequences.count} sequences`}
                  />
                </div>
              </Panel>

              <Panel title="Shot and goal conversion" source="derived">
                <div className="grid grid-cols-2 gap-3">
                  <Stat
                    label="Sequence → shot"
                    value={rate(agg.attack.sequenceToShotRate.value)}
                    hint={`${agg.outcomeGroups.shotsAny} sequences ended in a shot`}
                  />
                  <Stat
                    label="Sequence → goal"
                    value={rate(agg.attack.sequenceToGoalRate.value)}
                    hint={`${agg.outcomeGroups.goals} goals`}
                  />
                  <Stat
                    label="Shots on target"
                    value={fmt(s.byOutcome["shot_on_target"] ?? 0)}
                    hint="Sequences whose best outcome was a shot on target"
                  />
                  <Stat
                    label="Reviewable on video"
                    value={rate(agg.videoReviewable.value)}
                    hint={`${agg.videoReviewable.count} sequences`}
                  />
                </div>
              </Panel>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              {[
                { title: "Most frequent sequence starters", rows: agg.players.starters },
                { title: "Most frequent sequence finishers", rows: agg.players.finishers },
              ].map((panel) => (
                <Panel key={panel.title} title={panel.title} source="tagged">
                  {panel.rows.length === 0 ? (
                    <Empty>No player was tagged at that point of a sequence.</Empty>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {panel.rows.slice(0, 10).map((r) => (
                        <div
                          key={r.playerId}
                          className="flex items-center justify-between gap-2 text-sm"
                        >
                          <span className="truncate">{nameOf(r.playerId)}</span>
                          <Badge variant="secondary" className="tabular-nums">
                            {r.count}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </Panel>
              ))}
            </div>

            <Panel
              title="Cross-match trends"
              source="derived"
              note="Each match, plus recent form, venue and competition slices."
            >
              <div className="mb-4 flex flex-wrap gap-2 text-[11px]">
                {[agg.trends.recent, agg.trends.season, ...agg.trends.byVenue, ...agg.trends.byCompetition]
                  .filter((x): x is NonNullable<typeof x> => !!x)
                  .map((sl) => (
                    <Badge key={`${sl.key}-${sl.label}`} variant="outline">
                      {sl.label}: {sl.sequences} seq · shot {rate(sl.shotRate.value)}
                    </Badge>
                  ))}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-[11px] uppercase text-muted-foreground">
                    <tr className="text-left">
                      <th className="py-2 pr-3 font-medium">Match</th>
                      <th className="py-2 pr-3 text-right font-medium">Sequences</th>
                      <th className="py-2 pr-3 text-right font-medium">Complete</th>
                      <th className="py-2 pr-3 text-right font-medium">Partial</th>
                      <th className="py-2 pr-3 text-right font-medium">FT</th>
                      <th className="py-2 pr-3 text-right font-medium">Box</th>
                      <th className="py-2 pr-3 text-right font-medium">Shots</th>
                      <th className="py-2 text-right font-medium">Goals</th>
                    </tr>
                  </thead>
                  <tbody>
                    {agg.trends.perMatch.map((m) => (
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
              </div>
            </Panel>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <Badge variant="secondary">Tagged data</Badge> as recorded ·
              <Badge variant="outline">Derived</Badge> computed at read time by the shared Sequence
              Engine · {agg.spatial.sequencesMissingSpatialData} sequences have at least one
              untagged coordinate · tempo and duration stay unavailable while per-event timing is
              unreliable.
            </div>
          </>
        )}
      </div>
    </div>
  );
}
