// Coach-facing report: every section = pitch map on the left, the numbers
// that explain it on the right. Works fully offline (computed on the device).

import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { CHANNEL_LABELS, type LiveEventRow, type LiveSequenceRow } from "@/lib/live-analysis/taxonomy";
import {
  THIRD_LABELS,
  WINDOWS,
  buildWindowReport,
  type ReportSection,
  type WindowId,
} from "@/lib/live-analysis/window-report";
import { PitchSurface } from "./pitch-surface";
import type { LiveBookmark } from "@/lib/live-analysis/bookmarks";
import { ShotGlyph } from "@/components/analysis/shot-glyph";

type Tone = "loss" | "danger" | "regain" | "attack";
const DOT: Record<Tone, string> = {
  loss: "bg-destructive",
  danger: "bg-warning",
  regain: "bg-primary",
  attack: "bg-success",
};
const BAR: Record<Tone, string> = DOT;

function Bars({ rows, tone }: { rows: { label: string; n: number }[]; tone: Tone }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div className="space-y-1">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[110px_1fr_24px] items-center gap-2 text-xs">
          <span className="truncate text-muted-foreground print:whitespace-normal print:overflow-visible">{r.label}</span>
          <div className="h-2.5 overflow-hidden rounded-full bg-muted">
            <div className={cn("h-full rounded-full", BAR[tone])} style={{ width: `${(r.n / max) * 100}%` }} />
          </div>
          <span className="text-right font-semibold tabular-nums">{r.n}</span>
        </div>
      ))}
    </div>
  );
}

function MapSection({
  title,
  question,
  tone,
  s,
  nameOf,
  causeTitle,
  playerTitle,
}: {
  title: string;
  question: string;
  tone: Tone;
  s: ReportSection;
  nameOf: (id: string | null) => string;
  causeTitle: string;
  playerTitle?: string;
}) {
  return (
    <Card className="break-inside-avoid">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between gap-2 text-base">
          <span className="flex items-center gap-2">
            <span className={cn("h-3 w-3 rounded-full", DOT[tone])} />
            {title}
          </span>
          <span className="font-display text-3xl tabular-nums">{s.total}</span>
        </CardTitle>
        <p className="text-xs text-muted-foreground">{question}</p>
      </CardHeader>
      <CardContent className="grid gap-4 pb-4 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <PitchSurface>
          {/* thirds */}
          <div className="pointer-events-none absolute inset-y-0 left-1/3 border-l border-dashed border-[var(--pitch-line)]" />
          <div className="pointer-events-none absolute inset-y-0 left-2/3 border-l border-dashed border-[var(--pitch-line)]" />
          {s.points.map((p) => (
            <span
              key={p.key}
              title={`${p.minute}' · ${p.label}${p.playerId ? ` · ${nameOf(p.playerId)}` : ""}`}
              className={cn(
                "absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background shadow",
                DOT[tone],
              )}
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
            >
              {p.outcome === "goal" && <svg className="absolute -inset-1 h-5 w-5" viewBox="-5 -5 10 10" aria-hidden="true"><ShotGlyph x={0} y={0} radius={3} outcome="goal" /></svg>}
            </span>
          ))}
          {s.total === 0 && (
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-md bg-background/80 px-3 py-1 text-sm font-semibold text-foreground">
              Nothing tagged in this window
            </span>
          )}
        </PitchSurface>
        <div className="space-y-3">
          <div>
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">By third</p>
            <Bars tone={tone} rows={s.byThird.map((r) => ({ label: THIRD_LABELS[r.key], n: r.n }))} />
          </div>
          <div>
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">By lane</p>
            <Bars tone={tone} rows={s.byChannel.map((r) => ({ label: CHANNEL_LABELS[r.key], n: r.n }))} />
          </div>
          {s.byCause.length > 0 && (
            <div>
              <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{causeTitle}</p>
              <Bars tone={tone} rows={s.byCause.slice(0, 4).map((r) => ({ label: r.key, n: r.n }))} />
            </div>
          )}
          {playerTitle && s.byPlayer.length > 0 && (
            <div>
              <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{playerTitle}</p>
              <Bars tone={tone} rows={s.byPlayer.slice(0, 4).map((r) => ({ label: nameOf(r.key), n: r.n }))} />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function LiveWindowReport({
  events,
  sequences,
  playerName,
  opponent,
  defaultWindow = "last10",
  bookmarks = [],
}: {
  bookmarks?: LiveBookmark[];
  events: LiveEventRow[];
  sequences: LiveSequenceRow[];
  playerName: (id: string | null) => string;
  opponent?: string;
  defaultWindow?: WindowId;
}) {
  const [win, setWin] = useState<WindowId>(defaultWindow);
  const ref = useRef<HTMLDivElement>(null);
  const r = useMemo(() => buildWindowReport(events, sequences, win, playerName), [events, sequences, win, playerName]);
  const maxT = Math.max(1, ...r.timeline.flatMap((t) => [t.losses, t.danger, t.regains, t.attack]));

  function present() {
    const el = ref.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.();
  }

  return (
    <div ref={ref} className="live-coach-report space-y-3 overflow-auto bg-background p-1 print:p-0">
      <div className="flex flex-wrap gap-1.5 print:hidden">
        {WINDOWS.map((w) => (
          <Button
            key={w.id}
            size="sm"
            variant={win === w.id ? "default" : "outline"}
            className={cn("h-10 min-w-16 px-3", (w.id === "first_half" || w.id === "second_half" || w.id === "full_match") && "font-bold")}
            onClick={() => setWin(w.id)}
          >
            {w.label}
          </Button>
        ))}
        <span className="flex-1" />
        <Button size="sm" variant="secondary" className="h-10" onClick={present}>
          Present full screen
        </Button>
        <Button size="sm" variant="secondary" className="h-10" onClick={() => window.print()}>
          Print / PDF
        </Button>
      </div>

      <Card>
        <CardContent className="grid gap-3 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              Coach report{opponent ? ` · vs ${opponent}` : ""}
            </p>
            <p className="font-display text-2xl">{r.window.label} <span className="text-base text-muted-foreground">({r.rangeLabel})</span></p>
          </div>
          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              { l: "Ball lost", v: r.losses.total, c: "text-destructive" },
              { l: "Threat vs us", v: r.danger.total, c: "text-warning" },
              { l: "Regains", v: r.regains.total, c: "text-primary" },
              { l: "Shots / Goals", v: `${r.shotsFor}/${r.goalsFor}`, c: "text-success" },
            ].map((k) => (
              <div key={k.l} className="rounded-md border px-3 py-2">
                <p className={cn("font-display text-2xl tabular-nums", k.c)}>{k.v}</p>
                <p className="text-[10px] uppercase text-muted-foreground">{k.l}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">What happened — key points</CardTitle>
        </CardHeader>
        <CardContent className="pb-4">
          {r.takeaways.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tagged actions in this window yet.</p>
          ) : (
            <ul className="space-y-1.5">
              {r.takeaways.map((t, i) => (
                <li key={i} className="flex gap-2 text-sm">
                  <span
                    className={cn(
                      "mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full",
                      t.tone === "bad" ? "bg-destructive" : t.tone === "good" ? "bg-success" : "bg-muted-foreground",
                    )}
                  />
                  {t.text}
                </li>
              ))}
            </ul>
          )}
          {(r.shotsAgainst > 0 || r.goalsAgainst > 0) && (
            <p className="mt-2 text-xs text-muted-foreground">
              Shots against: {r.shotsAgainst} · Goals against: {r.goalsAgainst}
            </p>
          )}
        </CardContent>
      </Card>

      {(() => {
        const inWin = bookmarks.filter((b) => {
          const w = r.window;
          if (w.id === "full_match") return true;
          if (w.id === "last10") {
            const m = r.rangeLabel.match(/^(\d+)'/);
            return m ? b.minute >= Number(m[1]) : false;
          }
          if (w.period && b.period !== w.period) return false;
          return w.from === undefined || (b.minute >= w.from && b.minute < (w.to ?? Infinity));
        });
        if (inWin.length === 0) return null;
        return (
          <Card className="break-inside-avoid border-warning/50">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">★ Key moments to show the players</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2 pb-4">
              {inWin.map((b) => (
                <span key={b.id} className="rounded-md border px-3 py-1.5 text-sm">
                  <strong className="tabular-nums">{b.minute}&apos;{String(b.second).padStart(2, "0")}</strong>
                  {b.note ? ` — ${b.note}` : ""}
                </span>
              ))}
            </CardContent>
          </Card>
        );
      })()}

      <div className="grid gap-3 2xl:grid-cols-2">
        <MapSection title="Where we lose the ball" question="Every tagged loss — location, why, and who." tone="loss" s={r.losses} nameOf={playerName} causeTitle="How we lost it" playerTitle="Players involved" />
        <MapSection title="Where the opponent hurts us" question="Opponent entries, chances and shots against us, by lane." tone="danger" s={r.danger} nameOf={playerName} causeTitle="What they achieved" />
        <MapSection title="Where we win the ball back" question="Regains, forced turnovers and second balls won." tone="regain" s={r.regains} nameOf={playerName} causeTitle="How we won it" playerTitle="Players involved" />
        <MapSection title="Where we create danger" question="Final-third entries, box entries, chances, shots and goals." tone="attack" s={r.attack} nameOf={playerName} causeTitle="Outcome" playerTitle="Players involved" />
      </div>

      <Card className="break-inside-avoid">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Match flow — every 10 minutes</CardTitle>
        </CardHeader>
        <CardContent className="pb-4">
          <div className="flex items-end gap-3 overflow-x-auto pb-1">
            {r.timeline.map((t) => (
              <div key={t.label} className="flex min-w-16 flex-1 flex-col items-center gap-1">
                <div className="flex h-32 items-end gap-0.5">
                  {(
                    [
                      ["loss", t.losses],
                      ["danger", t.danger],
                      ["regain", t.regains],
                      ["attack", t.attack],
                    ] as [Tone, number][]
                  ).map(([tone, n]) => (
                    <div key={tone} className="flex w-3 flex-col items-center justify-end">
                      <span className="text-[9px] tabular-nums">{n || ""}</span>
                      <div className={cn("w-3 rounded-t", BAR[tone])} style={{ height: `${(n / maxT) * 110}px` }} />
                    </div>
                  ))}
                </div>
                <span className="text-[10px] text-muted-foreground">{t.label}</span>
              </div>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
            {(
              [
                ["loss", "Ball lost"],
                ["danger", "Threat vs us"],
                ["regain", "Regains"],
                ["attack", "Our danger"],
              ] as [Tone, string][]
            ).map(([tone, l]) => (
              <span key={tone} className="flex items-center gap-1">
                <span className={cn("h-2.5 w-2.5 rounded-full", DOT[tone])} />
                {l}
              </span>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
