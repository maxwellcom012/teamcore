// "How do we lose possession?" — linked visual workspace.
//
// Presentation only. Every number comes from the canonical LossRecord array
// built in @/lib/visual-intelligence/loss-records from the Defending page's
// transition rows. Each view receives records filtered by the ONE shared
// selection (skipping its own dimension so siblings stay visible).

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Film, Info } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { MapPitch } from "@/components/matches/maps/map-engine/map-pitch";
import { PITCH_H, PITCH_W, px } from "@/components/team-passing/passing-primitives";
import { DensityHeatmap } from "@/components/analysis/heatmap/density-heatmap";
import { MultiMatchClipProvider, useMultiMatchClip } from "@/components/matches/maps/video/multi-match-clip-provider";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { HeatmapPoint } from "@/lib/player-analysis/core/heatmap";
import { listVideoSources } from "@/lib/match-video.functions";
import type { VideoSourceRow } from "@/lib/matches/video-sync";
import { DEFENSIVE_OUTCOME_LABEL, DEFENSIVE_OUTCOMES, type DefensiveTransitionRow } from "@/lib/team-transitions";
import {
  MINUTE_BUCKET,
  QUICK_REGAIN_MAX_INDEX_DISTANCE,
  explicitLossClipSource,
  countBy,
  UNKNOWN_PERIOD,
  ZONE_COLS,
  ZONE_ROWS,
  buildLossRecords,
  evidenceOf,
  filterRecords,
  followUpFlow,
  halfComparison,
  playerRows,
  reasonNodes,
  regainWindowSummary,
  squarify,
  timeline,
  zoneCounts,
  type LossRecord,
  type LossSelection,
  type NextEventFamily,
} from "@/lib/visual-intelligence/loss-records";
import { SelectionChips, useCrossFilterState, type Chip } from "../cross-filter";

const THIRD_LABEL = { defensive: "Defensive third", middle: "Middle third", attacking: "Final third" } as const;
const PERIOD_LABEL: Record<string, string> = {
  first_half: "1st half",
  second_half: "2nd half",
  extra_time_first: "ET 1",
  extra_time_second: "ET 2",
  penalties: "Shoot-out",
  [UNKNOWN_PERIOD]: "Period not recorded",
};
const NEXT_LABEL: Record<NextEventFamily, string> = {
  own_regain: "Our regain",
  own_defensive: "Our defensive action",
  own_on_ball: "Our on-ball action",
  restart: "Restart",
  opponent_tag: "Opponent situation tagged",
  conceded_goal: "Goal conceded",
  other: "Other recorded event",
  none: "No recorded follow-up",
};
const OUTCOME_TONE: Record<string, string> = {
  ball_recovered: "var(--success)",
  goal_conceded: "var(--destructive)",
  defensive_action_only: "var(--warning)",
  not_tagged: "var(--muted-foreground)",
};
const TREE_TONES = ["var(--chart-1)", "var(--chart-3)", "var(--chart-4)", "var(--chart-2)", "var(--chart-5)"];

const pctOf = (n: number, d: number) => (d > 0 ? `${Math.round((n * 100) / d)}%` : "—");

export interface LossWorkspaceProps {
  rows: readonly DefensiveTransitionRow[];
  nameOf: (playerId: string) => string;
  matchLabel: (matchId: string) => string;
  roster: Map<string, RosterPlayer>;
  /** Raw turnover_lost tag volume, shown separately — never merged. */
  rawTurnoverTags?: number | null;
  matchesInScope: number;
}

export function LossWorkspace(props: LossWorkspaceProps) {
  return (
    <MultiMatchClipProvider roster={props.roster} exactSourceOnly>
      <LossWorkspaceInner {...props} />
    </MultiMatchClipProvider>
  );
}

const EMPTY: LossSelection = {};

function LossWorkspaceInner({ rows, nameOf, matchLabel, rawTurnoverTags, matchesInScope }: LossWorkspaceProps) {
  const records = useMemo(() => buildLossRecords(rows), [rows]);
  const cf = useCrossFilterState<LossSelection>(EMPTY);
  const s = cf.selection;
  const selected = records.find((r) => r.id === s.eventId && filterRecords([r], s).length > 0) ?? null;
  const setSelected = (record: LossRecord | null) => record ? cf.set({ eventId: record.id }) : cf.clear("eventId");
  const [mapMode, setMapMode] = useState<"zones" | "points" | "density">("zones");

  const filtered = useMemo(() => filterRecords(records, s), [records, s]);
  const ev = useMemo(() => evidenceOf(filtered), [filtered]);
  const forZones = filtered;
  const forReasons = filtered;
  const forPlayers = filtered;
  const forTime = filtered;
  const forOutcome = filtered;

  const chips: Chip[] = [];
  if (s.eventId) chips.push({ key: "event", label: "Selected loss", onClear: () => cf.clear("eventId") });
  if (s.lossAction) chips.push({ key: "action", label: s.lossAction.replace(/_/g, " "), onClear: () => cf.clear("lossAction") });
  if (s.nextFamily) chips.push({ key: "next", label: NEXT_LABEL[s.nextFamily], onClear: () => cf.clear("nextFamily") });
  if (s.zone !== undefined) chips.push({ key: "zone", label: `Zone ${s.zone + 1}`, onClear: () => cf.clear("zone") });
  if (s.third) chips.push({ key: "third", label: THIRD_LABEL[s.third], onClear: () => cf.clear("third") });
  if (s.reasonKey) chips.push({ key: "reason", label: records.find((r) => r.reasonKey === s.reasonKey)?.reasonLabel ?? s.reasonKey, onClear: () => cf.clear("reasonKey") });
  if (s.playerId) chips.push({ key: "player", label: nameOf(s.playerId), onClear: () => cf.clear("playerId") });
  if (s.period) chips.push({ key: "period", label: PERIOD_LABEL[s.period] ?? s.period, onClear: () => cf.clear("period") });
  if (s.minuteFrom !== undefined) chips.push({ key: "minute", label: `Min ${s.minuteFrom}–${(s.minuteTo ?? s.minuteFrom) - 1}`, onClear: () => cf.clear("minuteFrom", "minuteTo") });
  if (s.outcome) chips.push({ key: "outcome", label: DEFENSIVE_OUTCOME_LABEL[s.outcome], onClear: () => cf.clear("outcome") });

  if (records.length === 0) {
    return (
      <Card>
        <CardHeader><CardTitle className="text-base">How do we lose possession?</CardTitle></CardHeader>
        <CardContent className="text-sm text-muted-foreground">No possession in this selection ended with us giving the ball away.</CardContent>
      </Card>
    );
  }

  return (
    <div className="overflow-hidden border-y border-border" aria-label="Possession loss workspace">
      <CardHeader className="gap-3 border-b border-border/60 pb-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="text-lg">How do we lose possession?</CardTitle>
            <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
              Same lost-possession definition as the Defending page and AI Analyst (a possession of ours that ends in a turnover, failed action, offside, foul or conceded corner). Every view below is linked.
            </p>
          </div>
          <Badge variant="outline" className="shrink-0">Derived from tagged events</Badge>
        </div>
        <EvidenceBar ev={ev} total={records.length} rawTurnoverTags={rawTurnoverTags} matchesInScope={matchesInScope} />
        <SelectionChips chips={chips} onReset={() => { cf.reset(); setSelected(null); }} />
      </CardHeader>

      <CardContent className="grid gap-5 pt-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        {/* Spatial */}
        <section aria-labelledby="loss-where" className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 id="loss-where" className="text-sm font-semibold">Where we lose it</h3>
            <ToggleGroup type="single" size="sm" value={mapMode} onValueChange={(v) => v && setMapMode(v as typeof mapMode)} aria-label="Map view">
              <ToggleGroupItem value="zones">18 zones</ToggleGroupItem>
              <ToggleGroupItem value="points">Points</ToggleGroupItem>
              <ToggleGroupItem value="density">Density</ToggleGroupItem>
            </ToggleGroup>
          </div>
          {mapMode === "density" ? (
            <DensityView records={forZones} />
          ) : (
            <LossPitch
              records={forZones}
              highlight={filtered}
              mode={mapMode}
              zone={s.zone}
              onZone={(z) => { cf.clear("third"); cf.toggle("zone", z); }}
              onPoint={setSelected}
              selectedId={selected?.id ?? null}
            />
          )}
          <ThirdsCompare records={forZones} third={s.third} onThird={(t) => { cf.clear("zone"); cf.toggle("third", t); }} />
          <p className="mt-1 text-[11px] text-muted-foreground">
            {ev.unlocated > 0 ? `${ev.unlocated} loss${ev.unlocated === 1 ? "" : "es"} in this selection have no tagged location and are not drawn. ` : ""}
            Zones: 6 bands along the pitch (two per third) × left / central / right channels. We attack →.
          </p>
        </section>

        {/* Technical */}
        <section aria-labelledby="loss-how" className="min-w-0">
          <h3 id="loss-how" className="mb-2 text-sm font-semibold">How we lose it</h3>
          <div className="mb-2 flex flex-wrap gap-1" role="group" aria-label="Loss action types">
            {[...countBy(filtered, (r) => r.lossAction ?? "__unknown")].map(([action, count]) => <Button key={action} size="sm" variant={s.lossAction === action ? "default" : "outline"} onClick={() => cf.toggle("lossAction", action)} aria-pressed={s.lossAction === action}>{action === "__unknown" ? "Action not recorded" : action.replace(/_/g, " ")} · {count}</Button>)}
          </div>
          <ReasonTreemap records={forReasons} active={s.reasonKey} onPick={(k) => cf.toggle("reasonKey", k)} />
        </section>

        {/* Sequence */}
        <section aria-labelledby="loss-next" className="min-w-0 xl:col-span-2">
          <h3 id="loss-next" className="mb-2 text-sm font-semibold">What is recorded next</h3>
          <FollowUp records={forOutcome} onNext={(family) => cf.toggle("nextFamily", family)} activeNext={s.nextFamily} active={s.outcome} onOutcome={(o) => cf.toggle("outcome", o)} />
        </section>

        {/* Temporal */}
        <section aria-labelledby="loss-when" className="min-w-0">
          <h3 id="loss-when" className="mb-2 text-sm font-semibold">When we lose it</h3>
          <Timeline records={forTime} selection={s} onPeriod={(p) => cf.toggle("period", p)} onBucket={(p, b) => {
            if (s.minuteFrom === b && s.period === p) cf.clear("minuteFrom", "minuteTo", "period");
            else cf.set({ period: p, minuteFrom: b, minuteTo: b + MINUTE_BUCKET });
          }} />
        </section>

        {/* Players */}
        <section aria-labelledby="loss-who" className="min-w-0">
          <h3 id="loss-who" className="mb-2 text-sm font-semibold">Who is on the ball</h3>
          <Players records={forPlayers} active={s.playerId} nameOf={nameOf} onPick={(id) => cf.toggle("playerId", id)} />
        </section>

        <section aria-labelledby="loss-list" className="min-w-0 xl:col-span-2">
          <h3 id="loss-list" className="mb-2 text-sm font-semibold">Losses in this selection ({filtered.length})</h3>
          {filtered.length === 0 ? <p className="text-sm text-muted-foreground">No canonical losses match these filters.</p> : null}
          <LossList records={filtered} nameOf={nameOf} matchLabel={matchLabel} onPick={setSelected} />
        </section>
      </CardContent>

      <LossDrawer record={selected} onClose={() => setSelected(null)} nameOf={nameOf} matchLabel={matchLabel} />
    </div>
  );
}

// -- Evidence -----------------------------------------------------------------

function EvidenceBar({ ev, total, rawTurnoverTags, matchesInScope }: { ev: ReturnType<typeof evidenceOf>; total: number; rawTurnoverTags?: number | null; matchesInScope: number }) {
  const items: { label: string; value: string; hint?: string; warn?: boolean }[] = [
    { label: "Lost possessions", value: String(ev.losses), hint: ev.losses === total ? "whole scope" : `of ${total} in scope` },
    { label: "Matches in scope", value: String(matchesInScope), hint: `${ev.matches} with selected losses` },
    { label: "Located", value: pctOf(ev.located, ev.losses), hint: `${ev.unlocated} without location`, warn: ev.unlocated > 0 },
    { label: "Period recorded", value: pctOf(ev.periodKnown, ev.losses), hint: `${ev.periodUnknown} unknown`, warn: ev.periodUnknown > 0 },
    { label: "Event video references", value: String(ev.videoLinked), hint: `${ev.videoUnlinked} unlinked · sources checked on open`, warn: ev.videoUnlinked > 0 },
    { label: "Same-clock ties", value: String(ev.orderTied), hint: "order there is not certain", warn: ev.orderTied > 0 },
  ];
  return (
    <div className="space-y-2">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {items.map((i) => (
          <div key={i.label} className="rounded-md border border-border/60 bg-muted/30 px-2.5 py-1.5">
            <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">{i.label}</dt>
            <dd className="text-base font-semibold tabular-nums">{i.value}</dd>
            {i.hint ? <dd className={`text-[10px] ${i.warn ? "text-warning-foreground dark:text-warning" : "text-muted-foreground"}`}>{i.hint}</dd> : null}
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        {ev.smallSample ? <span className="font-medium text-warning-foreground dark:text-warning">Small sample ({ev.losses}) — read as indicative only.</span> : null}
        {rawTurnoverTags != null ? <span>Raw “turnover lost” tags: {rawTurnoverTags} — a separate count, not compared with lost possessions.</span> : null}
        <span>Event Order: uncertified legacy sequence/window associations, not verified chronology. Absence of ties is not certification. Timing: recorded clock/video offsets only, independently uncertified.</span>
        {rawTurnoverTags == null ? <span>Raw turnover_lost tag count unavailable in this section; not substituted by canonical losses.</span> : null}
      </div>
    </div>
  );
}

// -- Pitch ---------------------------------------------------------------------

const ZW = PITCH_W / ZONE_COLS;
const ZH = PITCH_H / ZONE_ROWS;

function LossPitch({
  records, highlight, mode, zone, onZone, onPoint, selectedId,
}: {
  records: LossRecord[];
  highlight: LossRecord[];
  mode: "zones" | "points";
  zone?: number;
  onZone: (z: number) => void;
  onPoint: (r: LossRecord) => void;
  selectedId: string | null;
}) {
  const counts = zoneCounts(records);
  const located = counts.reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...counts);
  const hi = new Set(highlight.map((r) => r.id));
  return (
    <svg viewBox={`-2 -6 ${PITCH_W + 4} ${PITCH_H + 8}`} className="w-full rounded-lg bg-[var(--pitch-surface)]" role="group" aria-label="Loss locations by zone">
      <text x={0} y={-2} fontSize={3.2} fill="var(--pitch-ink)" opacity={0.7}>We attack →</text>
      {counts.map((c, z) => {
        const col = z % ZONE_COLS;
        const row = Math.floor(z / ZONE_COLS);
        const active = zone === z;
        return (
          <g key={z}>
            <rect
              x={col * ZW} y={row * ZH} width={ZW} height={ZH}
              fill="var(--destructive)"
              fillOpacity={mode === "zones" ? (c / max) * 0.6 : 0}
              stroke={active ? "var(--primary)" : "var(--pitch-line-soft)"}
              strokeWidth={active ? 0.9 : 0.25}
              className="cursor-pointer focus:outline-none"
              tabIndex={0}
              role="button"
              aria-pressed={active}
              aria-label={`Zone ${z + 1}: ${c} losses`}
              onClick={() => onZone(z)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onZone(z); } }}
            />
            {mode === "zones" && c > 0 ? (
              <g pointerEvents="none">
                <text x={col * ZW + ZW / 2} y={row * ZH + ZH / 2} textAnchor="middle" fontSize={6} fontWeight={700} fill="var(--pitch-ink)">{c}</text>
                <text x={col * ZW + ZW / 2} y={row * ZH + ZH / 2 + 5.5} textAnchor="middle" fontSize={3.2} fill="var(--pitch-ink)" opacity={0.8}>{pctOf(c, located)}</text>
              </g>
            ) : null}
          </g>
        );
      })}
      <g pointerEvents="none"><MapPitch opacity={0.85} /></g>
      {mode === "points"
        ? records.filter((r) => r.point).map((r) => {
            const on = hi.has(r.id);
            const sel = selectedId === r.id;
            return (
              <circle
                key={r.id}
                cx={px(r.point?.y ?? 0)} cy={r.point?.x ?? 0}
                r={sel ? 2.2 : 1.3}
                fill={OUTCOME_TONE[r.outcome]}
                fillOpacity={on ? 0.85 : 0.15}
                stroke={sel ? "var(--primary)" : "var(--pitch-ink)"}
                strokeWidth={sel ? 0.7 : 0.2}
                className="cursor-pointer"
                tabIndex={0}
                role="button"
                aria-label={`${r.reasonLabel}, ${DEFENSIVE_OUTCOME_LABEL[r.outcome]}`}
                onClick={() => onPoint(r)}
                onKeyDown={(e) => { if (e.key === "Enter") onPoint(r); }}
              />
            );
          })
        : null}
    </svg>
  );
}

function DensityView({ records }: { records: LossRecord[] }) {
  const points: HeatmapPoint[] = useMemo(
    () => records.flatMap((r) => r.point ? [{ id: r.id, x: r.point.y, y: r.point.x, event: { match_id: r.matchId } as never }] : []),
    [records],
  );
  const matches = new Set(records.map((r) => r.matchId)).size;
  if (points.length < 5) return <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">Too few located losses ({points.length}) for a density view.</div>;
  return <DensityHeatmap points={points} mode="absolute" matchCount={Math.max(1, matches)} />;
}

function ThirdsCompare({ records, third, onThird }: { records: LossRecord[]; third?: keyof typeof THIRD_LABEL; onThird: (t: keyof typeof THIRD_LABEL) => void }) {
  const located = records.filter((r) => r.third);
  const keys = ["defensive", "middle", "attacking"] as const;
  return (
    <div className="mt-2 flex h-9 w-full overflow-hidden rounded-md border border-border/60" role="group" aria-label="Losses by third">
      {keys.map((k) => {
        const n = located.filter((r) => r.third === k).length;
        const w = located.length ? (n * 100) / located.length : 33.3;
        return (
          <Button variant="ghost"
            key={k}
            type="button"
            onClick={() => onThird(k)}
            aria-pressed={third === k}
            style={{ width: `${Math.max(w, 12)}%` }}
            className={`h-full min-w-0 flex-col items-center justify-center rounded-none px-0 text-wrap border-r border-border/60 text-[10px] last:border-r-0 ${third === k ? "bg-primary/25" : "bg-muted/40 hover:bg-muted"}`}
          >
            <span className="font-semibold tabular-nums">{n} · {pctOf(n, located.length)}</span>
            <span className="text-muted-foreground">{THIRD_LABEL[k]}</span>
          </Button>
        );
      })}
    </div>
  );
}

// -- Treemap -------------------------------------------------------------------

function ReasonTreemap({ records, active, onPick }: { records: LossRecord[]; active?: string; onPick: (key: string) => void }) {
  const nodes = reasonNodes(records);
  const W = 100, H = 70;
  const rects = squarify(nodes.map((n) => ({ key: n.key, value: n.count })), W, H);
  const groups = [...new Set(nodes.map((n) => n.group))];
  const tone = (g: string) => TREE_TONES[groups.indexOf(g) % TREE_TONES.length];
  const byKey = new Map(nodes.map((n) => [n.key, n]));
  if (nodes.length === 0) return <div className="text-sm text-muted-foreground">No losses in this selection.</div>;
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-lg" role="group" aria-label="Loss reasons">
        {rects.map((r) => {
          const n = byKey.get(r.key);
          if (!n) return null;
          const on = !active || active === r.key;
          return (
            <g key={r.key} className="cursor-pointer" onClick={() => onPick(r.key)} role="button" tabIndex={0} aria-pressed={active === r.key} aria-label={`${n.label}: ${n.count}`} onKeyDown={(e) => { if (e.key === "Enter") onPick(r.key); }}>
              <rect x={r.x + 0.3} y={r.y + 0.3} width={Math.max(0, r.w - 0.6)} height={Math.max(0, r.h - 0.6)} rx={1} fill={tone(n.group)} fillOpacity={on ? 0.9 : 0.25} stroke={active === r.key ? "var(--foreground)" : "none"} strokeWidth={0.5} />
              {r.w > 14 && r.h > 8 ? (
                <>
                  <text x={r.x + 1.6} y={r.y + 4.4} fontSize={2.9} fontWeight={600} fill="var(--primary-foreground)">{n.label.length > r.w / 1.6 ? `${n.label.slice(0, Math.floor(r.w / 1.7))}…` : n.label}</text>
                  <text x={r.x + 1.6} y={r.y + 8.6} fontSize={3.6} fontWeight={700} fill="var(--primary-foreground)">{n.count}</text>
                </>
              ) : null}
            </g>
          );
        })}
      </svg>
      <ol className="mt-2 space-y-0.5 text-xs">
        {nodes.map((n) => (
          <li key={n.key}>
            <Button variant="ghost" type="button" onClick={() => onPick(n.key)} className={`flex w-full items-center gap-2 rounded px-1 py-0.5 text-left ${active === n.key ? "bg-primary/15" : "hover:bg-muted"}`}>
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: tone(n.group) }} />
              <span className="flex-1 truncate">{n.label}</span>
              <span className="tabular-nums text-muted-foreground">{n.count} · {pctOf(n.count, records.length)}</span>
            </Button>
          </li>
        ))}
      </ol>
    </div>
  );
}

// -- Follow-up flow ----------------------------------------------------------

function FollowUp({ records, active, onOutcome, onNext, activeNext }: { records: LossRecord[]; active?: string; activeNext?: NextEventFamily; onNext: (family: NextEventFamily) => void; onOutcome: (o: (typeof DEFENSIVE_OUTCOMES)[number]) => void }) {
  const flow = followUpFlow(records);
  const total = records.length;
  const nextTotals = new Map<string, number>();
  for (const l of flow.left) nextTotals.set(l.to, (nextTotals.get(l.to) ?? 0) + l.count);
  const nexts = [...nextTotals].sort((a, b) => b[1] - a[1]);
  const outcomes = DEFENSIVE_OUTCOMES.map((o) => ({ key: o, count: records.filter((r) => r.outcome === o).length }));
  const rw = regainWindowSummary(records);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="space-y-3">
        <div>
          <div className="mb-1 text-[11px] uppercase tracking-wide text-muted-foreground">Next tagged event association · order-sensitive</div>
          <div className="space-y-1">
            {nexts.map(([k, n]) => (
              <Button variant={activeNext === k ? "secondary" : "ghost"} onClick={() => onNext(k as NextEventFamily)} aria-pressed={activeNext === k} key={k} className="flex h-auto w-full items-center gap-2 px-0 text-xs">
                <span className="w-32 shrink-0 whitespace-normal text-left sm:w-44">{NEXT_LABEL[k as NextEventFamily] ?? k}</span>
                <div className="h-3 flex-1 rounded-sm bg-muted"><div className="h-3 rounded-sm bg-chart-4" style={{ width: `${(n * 100) / Math.max(1, total)}%` }} /></div>
                <span className="w-16 text-right tabular-nums text-muted-foreground">{n} · {pctOf(n, total)}</span>
              </Button>
            ))}
          </div>
        </div>
        <div>
          <div className="mb-1 text-[11px] uppercase tracking-wide text-muted-foreground">Canonical tagged-window outcome · order-sensitive</div>
          <div className="flex h-10 w-full overflow-hidden rounded-md border border-border/60" role="group" aria-label="Outcome after the loss">
            {outcomes.filter((o) => o.count > 0).map((o) => (
              <Button variant="ghost" key={o.key} type="button" onClick={() => onOutcome(o.key)} aria-pressed={active === o.key}
                style={{ width: `${(o.count * 100) / Math.max(1, total)}%`, background: OUTCOME_TONE[o.key], opacity: !active || active === o.key ? 1 : 0.35 }}
                className="min-w-[2.5rem] border-r border-background/40 px-1 text-[10px] font-semibold text-background last:border-r-0"
                title={`${DEFENSIVE_OUTCOME_LABEL[o.key]}: ${o.count}`}
              >
                {o.count}
              </Button>
            ))}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
            {outcomes.map((o) => (
              <span key={o.key} className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: OUTCOME_TONE[o.key] }} />{DEFENSIVE_OUTCOME_LABEL[o.key]} {o.count}</span>
            ))}
          </div>
        </div>
      </div>
      <div className="rounded-lg border border-dashed border-warning/60 bg-warning/5 p-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          Regain window <Badge variant="outline" className="h-5 text-[10px]">{rw.withheld ? "Withheld · uncertified order" : "Certified windows only"}</Badge>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 text-center">
          <div><div className="text-xl font-bold tabular-nums">{rw.withheld && !rw.within5 && !rw.beyond5 ? "—" : rw.within5}</div><div className="text-[10px] text-muted-foreground">confirmed distance ≤{QUICK_REGAIN_MAX_INDEX_DISTANCE}</div></div>
          <div><div className="text-xl font-bold tabular-nums">{rw.withheld && !rw.within5 && !rw.beyond5 ? "—" : rw.beyond5}</div><div className="text-[10px] text-muted-foreground">later in the window</div></div>
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">
          Counted as recorded event positions (regain − loss ≤ {QUICK_REGAIN_MAX_INDEX_DISTANCE}, at most 4 events between), never seconds. {rw.withheld} tagged regains withheld: exact valid sequence/window order is not certified. No clock or recording-order fallback is used. Only tagged regains count — nothing is assumed when no regain was tagged.
        </p>
      </div>
    </div>
  );
}

// -- Timeline -----------------------------------------------------------------

function Timeline({ records, selection, onPeriod, onBucket }: {
  records: LossRecord[];
  selection: LossSelection;
  onPeriod: (p: string) => void;
  onBucket: (p: string, bucket: number) => void;
}) {
  const t = timeline(records);
  const half = halfComparison(records);
  const periods = [...t.periods.keys()].sort((a, b) => Object.keys(PERIOD_LABEL).indexOf(a) - Object.keys(PERIOD_LABEL).indexOf(b));
  const max = Math.max(1, ...[...t.periods.values()].flatMap((m) => [...m.values()]));
  return (
    <div className="space-y-3">
      {periods.length === 0 ? <div className="text-sm text-muted-foreground">No recorded minutes in this selection.</div> : null}
      {periods.map((p) => {
        const m = t.periods.get(p);
        if (!m) return null;
        const buckets = [...m.keys()];
        const lo = Math.min(...buckets), hi = Math.max(...buckets);
        const cols: number[] = [];
        for (let b = lo; b <= hi; b += MINUTE_BUCKET) cols.push(b);
        return (
          <div key={p}>
            <Button variant="ghost" type="button" onClick={() => onPeriod(p)} aria-pressed={selection.period === p} className={`mb-1 rounded px-1.5 text-[11px] font-medium ${selection.period === p ? "bg-primary/20" : "text-muted-foreground hover:bg-muted"}`}>
              {PERIOD_LABEL[p] ?? p} · {[...m.values()].reduce((a, b) => a + b, 0)}
            </Button>
            <div className="flex h-16 items-end gap-0.5" role="group" aria-label={`Losses by minute, ${PERIOD_LABEL[p] ?? p}`}>
              {cols.map((b) => {
                const n = m.get(b) ?? 0;
                const on = selection.minuteFrom === b && selection.period === p;
                return (
                  <Button variant="ghost" key={b} type="button" onClick={() => onBucket(p, b)} aria-pressed={on} aria-label={`Minute ${b}–${b + MINUTE_BUCKET - 1}: ${n}`} title={`${b}'–${b + MINUTE_BUCKET - 1}': ${n}`}
                    className={`min-w-0 flex-1 rounded-none rounded-t-sm p-0 ${on ? "bg-primary" : "bg-chart-5/70 hover:bg-chart-5"}`} style={{ height: `${Math.max(n ? 6 : 1, (n * 100) / max)}%` }} />
                );
              })}
            </div>
            <div className="flex justify-between text-[10px] text-muted-foreground"><span>{lo}'</span><span>{hi + MINUTE_BUCKET - 1}'</span></div>
          </div>
        );
      })}
      <div className="rounded-md bg-muted/40 p-2 text-[11px]">
        {half.available ? (
          <span>Recorded halves: <b>{half.first}</b> in the 1st half vs <b>{half.second}</b> in the 2nd half{half.unknown ? ` · ${half.unknown} with no recorded period (not assigned to a half)` : ""}.</span>
        ) : (
          <span className="text-muted-foreground">Half comparison withheld — both halves need recorded period data in this selection{half.unknown ? ` (${half.unknown} losses have no recorded period)` : ""}.</span>
        )}
        {t.unknownMinute ? <span className="ml-1 text-muted-foreground">{t.unknownMinute} without a recorded minute.</span> : null}
        {t.outOfRange ? <span className="ml-1 font-medium text-warning-foreground dark:text-warning">{t.outOfRange} recorded with a minute above 130 — kept off the chart as a tagging-clock issue, not corrected.</span> : null}
        <span className="ml-1 text-muted-foreground">Minutes are as recorded; the half is never inferred from the minute.</span>
      </div>
    </div>
  );
}

// -- Players ------------------------------------------------------------------

function Players({ records, active, nameOf, onPick }: { records: LossRecord[]; active?: string; nameOf: (id: string) => string; onPick: (id: string) => void }) {
  const { rows, untagged } = playerRows(records);
  const max = Math.max(1, ...rows.map((r) => r.losses));
  if (rows.length === 0) return <div className="text-sm text-muted-foreground">No player tagged on these losses.</div>;
  return (
    <div>
      <ul className="max-h-72 space-y-1 overflow-y-auto pr-1">
        {rows.map((r) => (
          <li key={r.playerId}>
            <Button variant="ghost" type="button" onClick={() => onPick(r.playerId)} aria-pressed={active === r.playerId} className={`grid w-full grid-cols-[minmax(0,9rem)_1fr_2rem] items-center gap-2 rounded px-1 py-0.5 text-left text-xs ${active === r.playerId ? "bg-primary/15" : "hover:bg-muted"}`}>
              <span className="truncate">{nameOf(r.playerId)}</span>
              <span className="flex h-3 overflow-hidden rounded-sm bg-muted" style={{ width: `${(r.losses * 100) / max}%` }}>
                <span className="bg-chart-2" style={{ width: `${(r.thirds.defensive * 100) / r.losses}%` }} />
                <span className="bg-chart-4" style={{ width: `${(r.thirds.middle * 100) / r.losses}%` }} />
                <span className="bg-chart-1" style={{ width: `${(r.thirds.attacking * 100) / r.losses}%` }} />
              </span>
              <span className="text-right tabular-nums">{r.losses}</span>
            </Button>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap gap-3 text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-chart-2" />Defensive third</span>
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-chart-4" />Middle</span>
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-chart-1" />Final third</span>
        {untagged ? <span>{untagged} without a tagged player</span> : null}
      </div>
      <p className="mt-1 text-[10px] text-muted-foreground">Counts are on-ball involvement, not fault, and grow with minutes played.</p>
    </div>
  );
}

// -- List + drawer ---------------------------------------------------------

function clock(r: LossRecord) {
  if (r.minute == null) return "—";
  return `${r.minute}'${r.second != null ? String(r.second).padStart(2, "0") : ""}`;
}

function LossList({ records, nameOf, matchLabel, onPick }: { records: LossRecord[]; nameOf: (id: string) => string; matchLabel: (id: string) => string; onPick: (r: LossRecord) => void }) {
  const [limit, setLimit] = useState(25);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-xs">
        <thead className="text-left text-[10px] uppercase tracking-wide text-muted-foreground">
          <tr><th className="py-1 pr-2">Match</th><th className="pr-2">Period</th><th className="pr-2">Time</th><th className="pr-2">Player</th><th className="pr-2">Reason</th><th className="pr-2">Outcome</th><th>Video</th></tr>
        </thead>
        <tbody>
          {records.slice(0, limit).map((r) => (
            <tr key={r.id} className="cursor-pointer border-t border-border/50 hover:bg-muted/50" onClick={() => onPick(r)}>
              <td className="max-w-[12rem] truncate py-1 pr-2">{r.matchId ? matchLabel(r.matchId) : "—"}</td>
              <td className="pr-2">{PERIOD_LABEL[r.period ?? UNKNOWN_PERIOD] ?? r.period}</td>
              <td className="pr-2 tabular-nums">{clock(r)}</td>
              <td className="max-w-[10rem] truncate pr-2">{r.playerId ? nameOf(r.playerId) : "—"}</td>
              <td className="pr-2">{r.reasonLabel}</td>
              <td className="pr-2">{DEFENSIVE_OUTCOME_LABEL[r.outcome]}</td>
              <td>{r.videoTiming ? <Film className="h-3.5 w-3.5 text-muted-foreground" aria-label="Video timing recorded" /> : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {records.length > limit ? <Button variant="ghost" size="sm" className="mt-1" onClick={() => setLimit((l) => l + 50)}>Show more ({records.length - limit} left)</Button> : null}
    </div>
  );
}

function LossDrawer({ record, onClose, nameOf, matchLabel }: { record: LossRecord | null; onClose: () => void; nameOf: (id: string) => string; matchLabel: (id: string) => string }) {
  const clip = useMultiMatchClip();
  const fetchSources = useServerFn(listVideoSources);
  const matchId = record?.matchId ?? null;
  const needSources = !!record?.videoLinked && !!matchId;
  const sourcesQ = useQuery({
    queryKey: ["match-video-sources", matchId] as const,
    queryFn: async () => {
      if (!matchId) return [];
      return fetchSources({ data: { matchId } }) as unknown as Promise<VideoSourceRow[]>;
    },
    enabled: needSources,
    staleTime: 60_000,
  });
  const overlay: OverlayEvent | null = record && record.lossEventId && record.minute != null && record.second != null && record.lossAction ? {
    id: record.lossEventId,
    event_type: record.lossAction,
    outcome: "unsuccessful",
    minute: record.minute,
    second: record.second,
    period: record.period ?? undefined,
    side: "own",
    player_id: record.playerId,
    related_player_id: null,
    possession_id: null,
    video_source_id: record.videoSourceId,
    video_start_ms: record.videoStartMs,
  } : null;
  const source = record && sourcesQ.data ? explicitLossClipSource(record, sourcesQ.data) : null;
  const persistent = !!source && source.kind !== "local_file";

  let videoState: string;
  if (!record?.videoLinked) videoState = "An explicit event video source ID and valid video offset are required; clip unavailable.";
  else if (sourcesQ.isLoading) videoState = "Checking the match's registered video…";
  else if (sourcesQ.error) videoState = "The match's video sources could not be read, so no clip is offered.";
  else if (!overlay) videoState = "Recorded action and clock fields are incomplete; clip withheld without inventing values.";
  else if (!source) videoState = "Video timing exists, but no registered video source matches this event.";
  else if (!persistent) videoState = "Only a device-local file is linked to this event; it is not an accepted video source.";
  else videoState = `Registered ${source.kind === "server" ? "uploaded" : "linked"} video${source.label ? ` · ${source.label}` : ""}.`;

  return (
    <Sheet open={!!record} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        {record ? (
          <>
            <SheetHeader>
              <SheetTitle>{record.reasonLabel}</SheetTitle>
              <SheetDescription>{record.matchId ? matchLabel(record.matchId) : "Match not recorded"}</SheetDescription>
            </SheetHeader>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <Detail label="Player" value={record.playerId ? nameOf(record.playerId) : "Not tagged"} />
              <Detail label="Period" value={PERIOD_LABEL[record.period ?? UNKNOWN_PERIOD] ?? record.period ?? ""} />
              <Detail label="Recorded time" value={clock(record)} />
              <Detail label="Location" value={record.third ? `${THIRD_LABEL[record.third]} · ${record.channel ?? ""}${record.zone != null ? ` · zone ${record.zone + 1}` : ""}` : "Not tagged"} />
              <Detail label="Loss event ID" value={record.lossEventId ?? "Unavailable"} />
              <Detail label="Next event ID" value={record.nextEventId ?? "No recorded follow-up"} />
              <Detail label="Regain event ID" value={record.regainEventId ?? "Unavailable"} />
              <Detail label="Timing evidence" value="Recorded values only; timing certification unavailable" />
              <Detail label="Next recorded event" value={NEXT_LABEL[record.nextFamily]} />
              <Detail label="Outcome" value={DEFENSIVE_OUTCOME_LABEL[record.outcome]} />
              <Detail label="Regain distance" value={record.regainIndexDistance != null ? `${record.regainIndexDistance} events · certified window` : record.regainWindow === "withheld" ? "Withheld — window order uncertified" : "No recorded regain"} />
              <Detail label="Order evidence" value={record.orderTied ? "Uncertified legacy order; same-clock ties flagged" : "Uncertified legacy order; no tie flag is not proof"} />
            </dl>
            <div className="mt-5 rounded-lg border border-border/60 p-3">
              <div className="flex items-start gap-2 text-xs text-muted-foreground"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />{videoState}</div>
              <Button className="mt-3 w-full" disabled={!persistent || !overlay || !clip || !record.matchId} onClick={() => overlay && record.matchId && clip?.openClip(record.matchId, overlay)}>
                <Film className="mr-1.5 h-4 w-4" /> Play clip
              </Button>
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
