import { MapPitch } from "@/components/matches/maps/map-engine/map-pitch";
import { ShotGlyph, type ShotGlyphOutcome } from "@/components/analysis/shot-glyph";

interface Stat {
  id: string;
  label: string;
  category?: string;
  unit?: string | null;
  raw: number | null;
}
interface Shot {
  x: number | null;
  y: number | null;
  result: string | null;
  xg: number | null;
}

const fmt = (s: Stat) =>
  s.raw == null ? "—" : `${Number(s.raw.toFixed(2))}${s.unit === "%" ? "%" : ""}`;

export function TeamStatsSummary({ statistics }: { statistics: Record<string, Stat> }) {
  const groups = new Map<string, Stat[]>();
  for (const s of Object.values(statistics)) {
    const k = s.category ?? "other";
    groups.set(k, [...(groups.get(k) ?? []), s]);
  }
  if (groups.size === 0)
    return <p className="text-sm text-muted-foreground">No team statistics for this match.</p>;
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {[...groups].map(([k, stats]) => (
        <section key={k} className="rounded-xl border bg-card p-4 text-card-foreground">
          <h4 className="mb-2 text-sm font-semibold capitalize">{k.replace(/_/g, " ")}</h4>
          <dl className="divide-y">
            {stats.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-3 py-1.5 text-sm">
                <dt className="text-muted-foreground">{s.label}</dt>
                <dd className="font-semibold tabular-nums">{fmt(s)}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

const LEGEND: { o: ShotGlyphOutcome; label: string }[] = [
  { o: "goal" as ShotGlyphOutcome, label: "Goal" },
  { o: "on_target" as ShotGlyphOutcome, label: "On target" },
  { o: "blocked" as ShotGlyphOutcome, label: "Blocked" },
  { o: "off_target" as ShotGlyphOutcome, label: "Off target" },
];

export function TeamShotMap({ shots }: { shots: Shot[] }) {
  const goals = shots.filter((s) => s.result === "goal").length;
  const onTarget = shots.filter((s) => s.result === "goal" || s.result === "on_target").length;
  const xg = shots.reduce((a, s) => a + (s.xg ?? 0), 0);
  return (
    <section className="rounded-xl border bg-card p-4 text-card-foreground">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h4 className="text-sm font-semibold">Team shot map</h4>
        <dl className="flex gap-4 text-xs">
          {[
            ["Shots", shots.length],
            ["On target", onTarget],
            ["Goals", goals],
            ["xG", xg.toFixed(2)],
          ].map(([l, v]) => (
            <div key={l} className="text-center">
              <dt className="text-muted-foreground">{l}</dt>
              <dd className="text-base font-bold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      {shots.length === 0 ? (
        <p className="text-sm text-muted-foreground">No team shots recorded for this match.</p>
      ) : (
        <svg viewBox="-3 -3 156 106" className="aspect-[3/2] w-full rounded-lg bg-pitch-surface" aria-label="Team shot map">
          <MapPitch />
          {shots.map((s, i) =>
            s.x != null && s.y != null ? (
              <ShotGlyph key={i} x={s.x * 1.5} y={s.y} radius={1.6} outcome={(s.result ?? "unknown") as ShotGlyphOutcome} />
            ) : null,
          )}
        </svg>
      )}
      <ul className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
        {LEGEND.map((l) => (
          <li key={l.label} className="flex items-center gap-1.5">
            <svg viewBox="-3 -3 6 6" className="size-4" aria-hidden>
              <ShotGlyph x={0} y={0} radius={2} outcome={l.o} />
            </svg>
            {l.label}
          </li>
        ))}
      </ul>
    </section>
  );
}
