// Bench mode: tap a zone, then one big action button — the event is saved
// immediately. Every button maps onto the existing live taxonomy, so the
// report and full results read it like any other tagged event.
import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { LiveEventType, LiveOutcome, LiveSetupPosition } from "@/lib/live-analysis/taxonomy";

export type QuickZone = { row: 0 | 1 | 2; col: 0 | 1 | 2 };
type Third = 0 | 1 | 2; // col: 0 our third, 1 middle, 2 attacking

const ROW_LABELS = ["Left", "Centre", "Right"];
const COL_LABELS = ["Our third", "Middle", "Attacking third"];
// Keyboard: number row maps to the 3x3 grid as seen on screen.
const KEYS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
];

/** Zone centre in pitch % (x: our goal → their goal, y: left → right). */
export function zoneCentre(z: QuickZone) {
  return { x: z.col * (100 / 3) + 100 / 6, y: z.row * (100 / 3) + 100 / 6 };
}

function blockType(c: Third): LiveEventType {
  return c === 0 ? "low_block" : c === 1 ? "mid_block" : "high_press";
}

type Action = {
  key: string;
  label: string;
  hotkey?: string;
  build: (c: Third) => { type: LiveEventType; outcome: LiveOutcome };
};

const GROUPS: { title: string; tone: string; actions: Action[] }[] = [
  {
    title: "Ball lost",
    tone: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
    actions: [
      { key: "loss_press", label: "Under pressure", hotkey: "Q", build: () => ({ type: "build_up", outcome: "press_broke_build_up" }) },
      { key: "loss_pass", label: "Bad pass / intercepted", hotkey: "W", build: () => ({ type: "build_up", outcome: "opponent_interception" }) },
      { key: "loss_duel", label: "Lost duel / dribble", hotkey: "E", build: () => ({ type: "build_up", outcome: "lost_possession" }) },
      { key: "loss_2nd", label: "Second ball lost", build: () => ({ type: "second_ball", outcome: "second_ball_lost" }) },
    ],
  },
  {
    title: "Opponent threat vs us",
    tone: "bg-warning text-warning-foreground hover:bg-warning/90",
    actions: [
      {
        key: "thr_entry",
        label: "Got through / entry",
        hotkey: "A",
        build: (c) => ({ type: blockType(c), outcome: c === 2 ? "opponent_progression" : "opponent_entry" }),
      },
      { key: "thr_box", label: "Box entry", hotkey: "S", build: () => ({ type: "low_block", outcome: "opponent_box_entry" }) },
      { key: "thr_shot", label: "Shot against", hotkey: "D", build: (c) => ({ type: blockType(c), outcome: "shot" }) },
      { key: "thr_goal", label: "Goal against", build: (c) => ({ type: blockType(c), outcome: "goal" }) },
    ],
  },
  {
    title: "We win it back",
    tone: "bg-primary text-primary-foreground hover:bg-primary/90",
    actions: [
      { key: "reg", label: "Regain", hotkey: "R", build: (c) => ({ type: blockType(c), outcome: "regain" }) },
      { key: "reg_turn", label: "Forced turnover", build: (c) => ({ type: blockType(c), outcome: "forced_turnover" }) },
      { key: "reg_2nd", label: "Second ball won", build: () => ({ type: "second_ball", outcome: "second_ball_won" }) },
    ],
  },
  {
    title: "Our attack",
    tone: "bg-success text-success-foreground hover:bg-success/90",
    actions: [
      { key: "att_ft", label: "Final-third entry", hotkey: "F", build: () => ({ type: "attacking_transition", outcome: "final_third_entry" }) },
      { key: "att_box", label: "Box entry", hotkey: "G", build: () => ({ type: "attacking_transition", outcome: "box_entry" }) },
      { key: "att_chance", label: "Chance", build: () => ({ type: "box_entry", outcome: "chance" }) },
      { key: "att_shot", label: "Shot", hotkey: "H", build: () => ({ type: "box_entry", outcome: "shot" }) },
      { key: "att_goal", label: "Goal", build: () => ({ type: "box_entry", outcome: "goal" }) },
    ],
  },
];

export function QuickBenchPad({
  enabled,
  xi,
  playerName,
  onSave,
  onBookmark,
}: {
  enabled: boolean;
  xi: LiveSetupPosition[];
  playerName: (id: string | null) => string;
  onSave: (v: { type: LiveEventType; outcome: LiveOutcome; zone: QuickZone; playerId: string | null }) => void;
  onBookmark: () => void;
}) {
  const [zone, setZone] = useState<QuickZone | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);

  function fire(a: Action) {
    if (!enabled || !zone) return;
    const { type, outcome } = a.build(zone.col);
    onSave({ type, outcome, zone, playerId });
    setPlayerId(null);
    setZone(null);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toUpperCase();
      if (k === "B") {
        e.preventDefault();
        onBookmark();
        return;
      }
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++)
          if (KEYS[r]![c] === k) {
            setZone({ row: r as 0 | 1 | 2, col: c as 0 | 1 | 2 });
            return;
          }
      if (k === "ESCAPE") setZone(null);
      for (const g of GROUPS)
        for (const a of g.actions)
          if (a.hotkey === k) {
            e.preventDefault();
            fire(a);
            return;
          }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <Card>
        <CardContent className="space-y-3 py-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">1 · Tap the zone <span className="text-xs font-normal text-muted-foreground">(keys 1–9)</span></p>
            <Button size="lg" variant="outline" className="h-12 gap-2 border-warning text-warning" onClick={onBookmark}>
              <Star className="h-5 w-5" /> Key moment (B)
            </Button>
          </div>
          <div className="relative overflow-hidden rounded-lg border bg-gradient-to-r from-emerald-900 via-emerald-800 to-emerald-900">
            <div className="grid grid-cols-3 grid-rows-3">
              {[0, 1, 2].map((r) =>
                [0, 1, 2].map((c) => {
                  const on = zone?.row === r && zone?.col === c;
                  return (
                    <button
                      key={`${r}${c}`}
                      type="button"
                      disabled={!enabled}
                      onClick={() => setZone({ row: r as 0 | 1 | 2, col: c as 0 | 1 | 2 })}
                      className={cn(
                        "flex h-20 flex-col items-center justify-center border border-primary-foreground/20 text-primary-foreground/80 transition sm:h-24",
                        on ? "bg-primary/70 text-primary-foreground ring-2 ring-inset ring-primary-foreground" : "hover:bg-primary-foreground/10",
                        !enabled && "opacity-40",
                      )}
                    >
                      <span className="text-lg font-bold">{KEYS[r]![c]}</span>
                      <span className="text-[10px] uppercase">{ROW_LABELS[r]} · {COL_LABELS[c]}</span>
                    </button>
                  );
                }),
              )}
            </div>
            <span className="pointer-events-none absolute bottom-1 right-2 text-[10px] font-semibold uppercase text-primary-foreground/60">We attack →</span>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Quick mode saves the centre of the zone you tap, not an exact spot. Use Detailed mode for exact locations and passing sequences.
          </p>
          <div>
            <p className="mb-1 text-xs font-semibold">Player (optional — tap before the action)</p>
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
              {xi.map((p) => (
                <Button
                  key={p.code}
                  size="sm"
                  variant={playerId === p.player_id ? "default" : "secondary"}
                  className="h-11 flex-col gap-0 px-1 text-[10px] leading-tight"
                  onClick={() => setPlayerId((cur) => (cur === p.player_id ? null : p.player_id))}
                >
                  <span className="font-bold">{p.label}</span>
                  <span className="max-w-full truncate font-normal">{playerName(p.player_id).split(" ")[0]}</span>
                </Button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 py-3">
          <p className="text-sm font-semibold">
            2 · Tap what happened{" "}
            <span className="text-xs font-normal text-muted-foreground">— saves instantly</span>
          </p>
          {!enabled && <p className="rounded-md bg-muted p-2 text-xs">Start a half to tag — the clock is authoritative.</p>}
          {enabled && !zone && <p className="rounded-md bg-muted p-2 text-xs">Pick a zone first.</p>}
          {GROUPS.map((g) => (
            <div key={g.title}>
              <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{g.title}</p>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {g.actions.map((a) => (
                  <Button
                    key={a.key}
                    disabled={!enabled || !zone}
                    className={cn("h-14 whitespace-normal text-sm font-semibold leading-tight", g.tone)}
                    onClick={() => fire(a)}
                  >
                    {a.label}
                    {a.hotkey && <span className="ml-1 text-[10px] opacity-70">({a.hotkey})</span>}
                  </Button>
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
