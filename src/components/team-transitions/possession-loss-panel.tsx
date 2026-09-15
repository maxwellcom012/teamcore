// Presentation only for @/lib/team-possession-loss. Nothing is computed here.
//
// The wording deliberately avoids "counter-press" and "pressing": only our own
// actions are tagged, so the honest statement is about our loss and our next
// regain, measured in tagged actions rather than seconds.

import { Bars, Empty, Panel, Stat, fmt, pct } from "@/components/team-passing/passing-primitives";
import type { PossessionLossAnalysis } from "@/lib/team-possession-loss";

const THIRD_LABEL: Record<string, string> = {
  defensive: "Our defensive third",
  middle: "Middle third",
  attacking: "Final third",
};

const rateText = (v: number | null) => (v == null ? "Not enough data" : `${Math.round(v * 100)}%`);

export function PossessionLossPanel({ analysis }: { analysis: PossessionLossAnalysis }) {
  if (analysis.losses === 0) {
    return (
      <Panel title="Losing and winning the ball back" source="derived" note={analysis.note}>
        <Empty>No possession in this selection ended with us giving the ball away.</Empty>
      </Panel>
    );
  }

  return (
    <Panel title="Losing and winning the ball back" source="derived" note={analysis.note}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Possessions lost"
          value={fmt(analysis.losses)}
          hint={
            analysis.lossesWithoutLocation > 0
              ? `${analysis.lossesWithoutLocation} without a tagged location`
              : "All have a tagged location"
          }
        />
        <Stat
          label="Ball won back"
          value={rateText(analysis.regainRate.value)}
          hint={`${analysis.regains} of ${analysis.measurable} traceable losses`}
        />
        <Stat
          label="Won back within 5 actions"
          value={rateText(analysis.regainWithinWindowRate.value)}
          hint="Counted in tagged actions, not seconds"
        />
        <Stat
          label="Regain led to a shot"
          value={rateText(analysis.regainToShotRate.value)}
          hint={`${rateText(analysis.regainToFinalThirdRate.value)} reached the final third`}
        />
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <div className="mb-2 text-[11px] uppercase tracking-wide text-muted-foreground">
            Where we lose the ball
          </div>
          <Bars
            rows={Object.entries(analysis.lossByThird).map(([key, count]) => ({
              key,
              label: THIRD_LABEL[key] ?? key,
              count,
            }))}
          />
        </div>
        <div>
          <div className="mb-2 text-[11px] uppercase tracking-wide text-muted-foreground">
            Where we win it back
          </div>
          <Bars
            rows={Object.entries(analysis.regainByThird).map(([key, count]) => ({
              key,
              label: THIRD_LABEL[key] ?? key,
              count,
            }))}
          />
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <div className="mb-2 text-[11px] uppercase tracking-wide text-muted-foreground">
          Loss risk by zone
        </div>
        <table className="w-full min-w-[420px] text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="py-1 pr-3">Zone</th>
              <th className="py-1 pr-3 text-right">Losses</th>
              <th className="py-1 pr-3 text-right">Our actions there</th>
              <th className="py-1 text-right">Losses per 100 actions</th>
            </tr>
          </thead>
          <tbody>
            {analysis.zoneRisk.map((z) => (
              <tr key={z.zone} className="border-t border-border/50">
                <td className="py-1.5 pr-3">{THIRD_LABEL[z.zone] ?? z.zone}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">{z.losses}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">{z.ownActions}</td>
                <td className="py-1.5 text-right tabular-nums">
                  {z.risk.value == null ? "—" : pct(z.risk.value * 100)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
