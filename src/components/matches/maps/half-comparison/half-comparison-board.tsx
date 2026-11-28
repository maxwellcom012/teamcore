// Presentation only: every number comes from compareHalves (canonical engines).
import { useMemo } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  compareHalves,
  HALF_LABEL,
  HALVES,
  type HalfKey,
  type HalfPoint,
  type HalfSummary,
} from "@/lib/half-comparison/engine";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

const fmt = (v: number | null, suffix = "") => (v == null ? "—" : `${v}${suffix}`);

function MiniPitch({ title, defensive, recoveries }: { title: string; defensive: HalfPoint[]; recoveries: HalfPoint[] }) {
  // 0-100 coordinates on a 105x68 pitch; our goal on the left.
  const X = (x: number) => (x / 100) * 105;
  const Y = (y: number) => (y / 100) * 68;
  return (
    <figure className="break-inside-avoid">
      <figcaption className="mb-1 text-xs font-semibold">{title}</figcaption>
      <svg viewBox="-2 -2 109 76" className="w-full rounded-md bg-emerald-900">
        <g fill="none" stroke="rgba(255,255,255,.55)" strokeWidth=".35">
          <rect x="0" y="0" width="105" height="68" />
          <line x1="52.5" y1="0" x2="52.5" y2="68" />
          <circle cx="52.5" cy="34" r="9.15" />
          <rect x="0" y="13.84" width="16.5" height="40.32" />
          <rect x="88.5" y="13.84" width="16.5" height="40.32" />
          <line x1="35" y1="0" x2="35" y2="68" strokeDasharray="1.2 1.2" />
          <line x1="70" y1="0" x2="70" y2="68" strokeDasharray="1.2 1.2" />
        </g>
        {defensive.map((p) => (
          <circle key={`d${p.id}`} cx={X(p.x)} cy={Y(p.y)} r="1.1" fill="#60a5fa" opacity=".85" />
        ))}
        {recoveries.map((p) => (
          <circle key={`r${p.id}`} cx={X(p.x)} cy={Y(p.y)} r="1.3" fill="#facc15" stroke="#111" strokeWidth=".2" />
        ))}
        <text x="1" y="72.5" fontSize="2.6" fill="rgba(255,255,255,.8)">Our goal ←   → Attacking</text>
      </svg>
    </figure>
  );
}

function ThirdBar({ s }: { s: HalfSummary }) {
  const t = s.actionsByThird;
  const total = t.defensive + t.middle + t.attacking;
  const w = (v: number) => (total ? `${(v * 100) / total}%` : "0%");
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs"><span className="font-semibold">{HALF_LABEL[s.half]}</span><span className="text-muted-foreground">{total} located actions</span></div>
      <div className="flex h-5 overflow-hidden rounded text-[10px] font-semibold text-white">
        <div style={{ width: w(t.defensive) }} className="flex items-center justify-center bg-red-600">{t.defensive || ""}</div>
        <div style={{ width: w(t.middle) }} className="flex items-center justify-center bg-amber-500">{t.middle || ""}</div>
        <div style={{ width: w(t.attacking) }} className="flex items-center justify-center bg-emerald-600">{t.attacking || ""}</div>
      </div>
    </div>
  );
}

const ROWS: { label: string; get: (s: HalfSummary) => string; higherIsWorse?: boolean; num?: (s: HalfSummary) => number | null }[] = [
  { label: "Defensive actions", get: (s) => `${s.defensiveActions}` },
  { label: "Actions in our own third", get: (s) => `${s.actionsByThird.defensive} (${fmt(s.deepActionShare, "%")})`, num: (s) => s.deepActionShare, higherIsWorse: true },
  { label: "Actions in middle third", get: (s) => `${s.actionsByThird.middle}` },
  { label: "Actions in final third", get: (s) => `${s.actionsByThird.attacking}` },
  { label: "Recoveries", get: (s) => `${s.recoveries}` },
  { label: "Average regain height", get: (s) => fmt(s.avgRecoveryHeightM, " m"), num: (s) => s.avgRecoveryHeightM },
  { label: "Regains in opponent half", get: (s) => `${s.oppHalfRegains} (${fmt(s.oppHalfRegainShare, "%")})`, num: (s) => s.oppHalfRegains },
  { label: "Clearances", get: (s) => `${s.clearances}`, num: (s) => s.clearances, higherIsWorse: true },
  { label: "Possession losses", get: (s) => `${s.losses}`, num: (s) => s.losses, higherIsWorse: true },
  { label: "Losses in our own third", get: (s) => `${s.lossesInOwnThird}`, num: (s) => s.lossesInOwnThird, higherIsWorse: true },
  { label: "Passes (accuracy)", get: (s) => `${s.passes} (${fmt(s.passAccuracy, "%")})`, num: (s) => s.passes },
  { label: "Our shots / on target", get: (s) => `${s.shots} / ${s.shotsOnTarget}`, num: (s) => s.shots },
  { label: "Our goals / xG", get: (s) => `${s.goals} / ${s.xg.toFixed(2)}`, num: (s) => s.xg },
  { label: "Shots against us / on target", get: (s) => `${s.concededShots} / ${s.concededShotsOnTarget}`, num: (s) => s.concededShots, higherIsWorse: true },
  { label: "Corners conceded", get: (s) => `${s.cornersConceded}`, num: (s) => s.cornersConceded, higherIsWorse: true },
  { label: "Free kicks conceded", get: (s) => `${s.freeKicksConceded}`, num: (s) => s.freeKicksConceded, higherIsWorse: true },
  { label: "Goals conceded", get: (s) => `${s.concededGoals}`, num: (s) => s.concededGoals, higherIsWorse: true },
];

function tone(row: (typeof ROWS)[number], a: HalfSummary, b: HalfSummary): string {
  if (!row.num) return "";
  const x = row.num(a), y = row.num(b);
  if (x == null || y == null || x === y) return "";
  const worse = row.higherIsWorse ? y > x : y < x;
  return worse ? "text-red-600 font-semibold" : "text-emerald-600 font-semibold";
}

export function HalfComparisonBoard({ events, title }: { events: readonly OverlayEvent[]; title?: string }) {
  const r = useMemo(() => compareHalves(events), [events]);
  const a = r.halves.first_half, b = r.halves.second_half;
  const maxActions = Math.max(1, ...r.windows.map((w) => w.defensiveActions));

  if (!a.events && !b.events) {
    return <div className="rounded-xl border p-6 text-sm text-muted-foreground">No 1st or 2nd half events are tagged for this match yet.</div>;
  }

  return (
    <div className="tactical-report-print flex flex-col gap-4">
      <div className="report-cover flex flex-wrap items-center gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-bold">Half vs Half — defensive drop-off</h2>
          <p className="text-xs text-muted-foreground">{title ? `${title} · ` : ""}Our team attacks right in both halves. Counts use tagged events only.</p>
        </div>
        <Button size="sm" variant="outline" className="ml-auto print:hidden" onClick={() => window.print()}>
          <Printer className="mr-1 h-4 w-4" /> Print / PDF
        </Button>
      </div>

      {r.findings.length > 0 && (
        <section className="break-inside-avoid rounded-xl border bg-card p-3">
          <h3 className="mb-2 text-sm font-semibold">What changed after half time</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm">{r.findings.map((f) => <li key={f}>{f}</li>)}</ul>
        </section>
      )}

      <section className="break-inside-avoid rounded-xl border bg-card p-3">
        <h3 className="mb-2 text-sm font-semibold">Where we defended</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {HALVES.map((h: HalfKey) => (
            <MiniPitch key={h} title={HALF_LABEL[h]} defensive={r.halves[h].defensivePoints} recoveries={r.halves[h].recoveryPoints} />
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground"><span className="text-blue-500">●</span> Defensive actions (tackles, interceptions, clearances, blocks, duels) · <span className="text-yellow-500">●</span> Recoveries</p>
        <div className="mt-3 flex flex-col gap-2">
          <ThirdBar s={a} /><ThirdBar s={b} />
          <p className="text-xs text-muted-foreground"><span className="text-red-600">■</span> Our third · <span className="text-amber-500">■</span> Middle third · <span className="text-emerald-600">■</span> Final third</p>
        </div>
      </section>

      <section className="break-inside-avoid overflow-x-auto rounded-xl border bg-card p-3">
        <h3 className="mb-2 text-sm font-semibold">Numbers side by side</h3>
        <table className="w-full text-sm">
          <thead><tr className="border-b text-xs text-muted-foreground"><th className="py-1 text-left">Metric</th><th className="text-right">1st half</th><th className="text-right">2nd half</th></tr></thead>
          <tbody>
            {ROWS.filter((row) => row.label !== "Shots against us / on target" || a.concededShots + b.concededShots > 0).map((row) => (
              <tr key={row.label} className="border-b last:border-0">
                <td className="py-1">{row.label}</td>
                <td className="text-right tabular-nums">{row.get(a)}</td>
                <td className={`text-right tabular-nums ${tone(row, a, b)}`}>{row.get(b)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-muted-foreground">2nd-half colour: red = worse than the 1st half, green = better.</p>
      </section>

      <section className="break-inside-avoid rounded-xl border bg-card p-3">
        <h3 className="mb-2 text-sm font-semibold">15-minute windows — when the block dropped</h3>
        {!r.timingReliable && (
          <p className="text-xs text-muted-foreground">Many events in this match were tagged without a match minute, so 15-minute windows cannot be shown honestly.</p>
        )}
        <div className="flex flex-col gap-1.5">
          {r.windows.map((w) => (
            <div key={w.from} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-2 text-xs">
              <span className="tabular-nums">{w.label}</span>
              <div className="h-4 rounded bg-muted">
                <div className="h-4 rounded bg-red-500/80" style={{ width: `${(w.defensiveActions * 100) / maxActions}%` }} />
              </div>
              <span className="tabular-nums text-muted-foreground">
                {w.defensiveActions} actions · {fmt(w.deepActionShare, "%")} own third · {w.concededGoals} goals vs
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
