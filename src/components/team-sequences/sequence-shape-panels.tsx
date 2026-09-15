// Presentation only. Every number here is already computed by the shared
// Sequence Engine aggregate or by @/lib/team-style — nothing is derived in the
// component, and an unmeasurable value is shown as such, never as 0.

import { Badge } from "@/components/ui/badge";
import { Bars, Empty, Panel, Stat, fmt, pct } from "@/components/team-passing/passing-primitives";
import type { FinalThirdEntryQuality, SequenceAggregate } from "@/lib/sequences";
import type { StyleAxis, TeamStyleFingerprint } from "@/lib/team-style";

const CHANNEL_LABEL: Record<string, string> = {
  all: "All entries",
  left: "Left",
  central: "Central",
  right: "Right",
  unknown: "Channel not tagged",
};

const rateText = (v: number | null) => (v == null ? "Not enough data" : `${Math.round(v * 100)}%`);

/** How the team shapes its possessions: length, ground gained, straightness. */
export function SequenceShapePanel({ aggregate }: { aggregate: SequenceAggregate }) {
  const d = aggregate.distributions;
  return (
    <Panel
      title="Possession shape"
      source="derived"
      note="How long our possessions are and how much ground they cover. Ground gained is a share of pitch length, not metres. Straightness is forward progress divided by the whole ball path."
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat
          label="Ground gained / possession"
          value={
            d.avgProgressionDistance.value == null
              ? "—"
              : `${fmt(d.avgProgressionDistance.value, 1)}%`
          }
          hint={`${d.avgProgressionDistance.measurable} possessions with coordinates`}
        />
        <Stat
          label="Straightness"
          value={d.avgVerticality.value == null ? "—" : pct(d.avgVerticality.value * 100)}
          hint="1 = straight up the pitch"
        />
        <Stat
          label="Reached the final third"
          value={rateText(d.sequencesReachingFinalThird.value)}
          hint={`${d.sequencesReachingFinalThird.count} of ${d.sequencesReachingFinalThird.measurable}`}
        />
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <div className="mb-2 text-[11px] uppercase tracking-wide text-muted-foreground">
            Passes per possession
          </div>
          <Bars rows={d.passesPerSequence.map((b) => ({ key: b.key, label: b.label, count: b.count }))} />
        </div>
        <div>
          <div className="mb-2 text-[11px] uppercase tracking-wide text-muted-foreground">
            Actions used to reach the final third
          </div>
          <Bars
            rows={d.actionsToFinalThird.map((b) => ({ key: b.key, label: b.label, count: b.count }))}
          />
        </div>
      </div>
    </Panel>
  );
}

/** What actually happened after we got into the final third. */
export function FinalThirdQualityPanel({ rows }: { rows: readonly FinalThirdEntryQuality[] }) {
  const total = rows[0];
  if (!total || total.entries === 0) {
    return (
      <Panel title="Final-third entries" source="derived">
        <Empty>No final-third entry has been tagged in this selection yet.</Empty>
      </Panel>
    );
  }
  return (
    <Panel
      title="Final-third entries"
      source="derived"
      note="Population is possessions that entered the final third. Rates are shares of those entries."
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="py-1 pr-3">Channel</th>
              <th className="py-1 pr-3 text-right">Entries</th>
              <th className="py-1 pr-3 text-right">Into the box</th>
              <th className="py-1 pr-3 text-right">Shot</th>
              <th className="py-1 pr-3 text-right">Goal</th>
              <th className="py-1 text-right">Lost before the box</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.channel} className="border-t border-border/50">
                <td className="py-1.5 pr-3">
                  {CHANNEL_LABEL[r.channel] ?? r.channel}
                  {r.channel === "all" ? (
                    <Badge variant="secondary" className="ml-2">
                      Total
                    </Badge>
                  ) : null}
                </td>
                <td className="py-1.5 pr-3 text-right tabular-nums">{r.entries}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">
                  {r.reachedBox} · {rateText(r.boxRate.value)}
                </td>
                <td className="py-1.5 pr-3 text-right tabular-nums">
                  {r.shots} · {rateText(r.shotRate.value)}
                </td>
                <td className="py-1.5 pr-3 text-right tabular-nums">
                  {r.goals} · {rateText(r.goalRate.value)}
                </td>
                <td className="py-1.5 text-right tabular-nums">
                  {r.lostBeforeBox} · {rateText(r.lossRate.value)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function AxisRow({ axis }: { axis: StyleAxis }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium">{axis.label}</span>
        <span className="text-[11px] tabular-nums text-muted-foreground">
          {axis.available ? `${Math.round(axis.value!)} / 100` : "Not enough data"}
        </span>
      </div>
      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-muted">
        {axis.available ? (
          <div
            className="h-full rounded-full bg-primary/70"
            style={{ width: `${axis.value}%` }}
          />
        ) : null}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
        <span>{axis.lowLabel}</span>
        <span>{axis.highLabel}</span>
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">
        {axis.available
          ? `${axis.definition} ${axis.rawLabel}: ${fmt(axis.raw, 2)} · ${axis.sample} possessions.`
          : axis.unavailableReason}
      </p>
    </div>
  );
}

const VERDICT_LABEL: Record<string, string> = {
  repeatable: "Repeatable",
  variable: "Varies",
  erratic: "Erratic",
  unavailable: "Not enough matches",
};

/** Quantitative style fingerprint plus match-to-match repeatability. */
export function TeamStylePanel({ fingerprint }: { fingerprint: TeamStyleFingerprint }) {
  return (
    <Panel title="Team style fingerprint" source="derived" note={fingerprint.note}>
      {!fingerprint.available ? (
        <Empty>Not enough tagged possessions to describe a style yet.</Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {fingerprint.axes.map((axis) => (
            <AxisRow key={axis.key} axis={axis} />
          ))}
        </div>
      )}

      <div className="mt-5">
        <div className="mb-2 text-[11px] uppercase tracking-wide text-muted-foreground">
          Match-to-match consistency
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {fingerprint.consistency.map((m) => (
            <div
              key={m.key}
              className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-card/40 p-3"
            >
              <div className="min-w-0">
                <div className="truncate text-xs">{m.label}</div>
                <div className="text-[11px] text-muted-foreground">
                  {m.mean == null
                    ? `${m.matches} match${m.matches === 1 ? "" : "es"}`
                    : `Average ${fmt(m.mean, 2)} across ${m.matches} matches`}
                </div>
              </div>
              <Badge variant={m.verdict === "repeatable" ? "secondary" : "outline"}>
                {VERDICT_LABEL[m.verdict]}
              </Badge>
            </div>
          ))}
        </div>
      </div>
    </Panel>
  );
}

/** How much of the team's possession play each player is part of. */
export function SequenceInvolvementPanel({
  aggregate,
  nameOf,
  limit = 12,
}: {
  aggregate: SequenceAggregate;
  nameOf: (id: string) => string;
  limit?: number;
}) {
  const total = aggregate.summary.total;
  const rows = aggregate.players.involvement.slice(0, limit);
  if (rows.length === 0 || total === 0) {
    return (
      <Panel title="Player involvement" source="derived">
        <Empty>No player has been tagged inside a possession in this selection.</Empty>
      </Panel>
    );
  }
  return (
    <Panel
      title="Player involvement"
      source="derived"
      note="Share of our possessions the player appears in. A player is counted once per possession, however many actions they had."
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[460px] text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="py-1 pr-3">Player</th>
              <th className="py-1 pr-3 text-right">Possessions</th>
              <th className="py-1 pr-3 text-right">Share</th>
              <th className="py-1 pr-3 text-right">With progression</th>
              <th className="py-1 text-right">Ending in a shot</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.playerId} className="border-t border-border/50">
                <td className="py-1.5 pr-3">{nameOf(r.playerId)}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">{r.sequences}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">
                  {pct((r.sequences / total) * 100)}
                </td>
                <td className="py-1.5 pr-3 text-right tabular-nums">{r.progressiveSequences}</td>
                <td className="py-1.5 text-right tabular-nums">{r.shotProducingSequences}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
