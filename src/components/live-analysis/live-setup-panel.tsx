import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PitchSurface } from "@/components/live-analysis/pitch-surface";
import { FORMATIONS, getFormation } from "@/components/matches/tagging/formations";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import type { LiveSetupPosition } from "@/lib/live-analysis/taxonomy";
import { cn } from "@/lib/utils";

/** Display order for position groups in the player selector. */
const POSITION_ORDER = [
  "GK",
  "RB",
  "RWB",
  "CB",
  "LB",
  "LWB",
  "CDM",
  "CM",
  "CAM",
  "RM",
  "LM",
  "RW",
  "LW",
  "SS",
  "CF",
  "ST",
];

function groupRoster(roster: RosterPlayer[]) {
  const groups = new Map<string, RosterPlayer[]>();
  for (const p of roster) {
    const key = p.primary_position ?? "Unassigned";
    const list = groups.get(key) ?? [];
    list.push(p);
    groups.set(key, list);
  }
  return [...groups.entries()]
    .sort((a, b) => {
      const ai = POSITION_ORDER.indexOf(a[0]);
      const bi = POSITION_ORDER.indexOf(b[0]);
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    })
    .map(([position, players]) => ({
      position,
      players: players
        .slice()
        .sort((a, b) => (a.jersey_number ?? 999) - (b.jersey_number ?? 999)),
    }));
}

export function LiveSetupPanel({
  roster,
  initial,
  initialStyle,
  saving,
  onSave,
}: {
  roster: RosterPlayer[];
  initial: {
    formation: string | null;
    tactical_approach: string | null;
    positions: LiveSetupPosition[];
  } | null;
  initialStyle: string | null;
  saving?: boolean;
  onSave: (v: {
    formation: string;
    tacticalApproach: string;
    playingStyle: string;
    positions: LiveSetupPosition[];
  }) => void;
}) {
  const [formationKey, setFormationKey] = useState(initial?.formation ?? "4-3-3");
  const [approach, setApproach] = useState(initial?.tactical_approach ?? "");
  const [style, setStyle] = useState(initialStyle ?? "");
  const [positions, setPositions] = useState<LiveSetupPosition[]>(() => {
    if (initial?.positions?.length) return initial.positions;
    return getFormation(initial?.formation ?? "4-3-3").slots.map((s) => ({
      player_id: null,
      code: s.code,
      label: s.label,
      x: s.x,
      y: s.y,
    }));
  });
  const [pickFor, setPickFor] = useState<LiveSetupPosition | null>(null);

  const groups = useMemo(() => groupRoster(roster), [roster]);
  const assignedIds = useMemo(
    () => new Set(positions.map((p) => p.player_id).filter(Boolean) as string[]),
    [positions],
  );
  const nameOf = (id: string | null) =>
    id ? (roster.find((r) => r.id === id)?.full_name ?? "—") : null;
  const numberOf = (id: string | null) =>
    id ? (roster.find((r) => r.id === id)?.jersey_number ?? null) : null;

  function applyFormation(key: string) {
    setFormationKey(key);
    const slots = getFormation(key).slots;
    setPositions((prev) =>
      slots.map((s) => ({
        player_id: prev.find((p) => p.code === s.code)?.player_id ?? null,
        code: s.code,
        label: s.label,
        x: s.x,
        y: s.y,
      })),
    );
  }

  function assign(code: string, playerId: string | null) {
    setPositions((prev) =>
      prev.map((p) =>
        p.code === code
          ? { ...p, player_id: playerId }
          : p.player_id === playerId && playerId
            ? { ...p, player_id: null }
            : p,
      ),
    );
    setPickFor(null);
  }

  const filled = positions.filter((p) => p.player_id).length;

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">
            Tactical setup — {filled}/11 players assigned
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <PitchSurface showChannels={false}>
            {positions.map((p) => (
              <button
                key={p.code}
                type="button"
                onClick={() => setPickFor(p)}
                className={cn(
                  "absolute flex w-16 -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5 rounded-md border px-1 py-1 text-[10px] font-semibold shadow",
                  p.player_id
                    ? "border-white bg-white text-emerald-900"
                    : "border-dashed border-white/70 bg-emerald-950/70 text-white",
                )}
                style={{ left: `${p.x}%`, top: `${p.y}%` }}
              >
                <span className="uppercase">{p.label}</span>
                <span className="max-w-full truncate font-normal">
                  {p.player_id
                    ? `${numberOf(p.player_id) ? `${numberOf(p.player_id)} · ` : ""}${nameOf(p.player_id)?.split(" ")[0]}`
                    : "select"}
                </span>
              </button>
            ))}
          </PitchSurface>
          <p className="text-xs text-muted-foreground">
            This is the tactical formation surface. Event locations are tagged separately on the
            event pitch.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Session plan</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1">
            <Label className="text-xs">Formation</Label>
            <Select value={formationKey} onValueChange={applyFormation}>
              <SelectTrigger className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FORMATIONS.map((f) => (
                  <SelectItem key={f.key} value={f.key}>
                    {f.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Playing style</Label>
            <Input
              className="h-9"
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              placeholder="e.g. possession, direct, counter"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Tactical approach</Label>
            <Input
              className="h-9"
              value={approach}
              onChange={(e) => setApproach(e.target.value)}
              placeholder="e.g. high press, build from GK"
            />
          </div>
          <Button
            className="w-full"
            disabled={saving}
            onClick={() =>
              onSave({
                formation: formationKey,
                tacticalApproach: approach,
                playingStyle: style,
                positions,
              })
            }
          >
            {saving ? "Saving…" : "Save setup & start tagging"}
          </Button>
          <div className="space-y-1 pt-1">
            {positions.map((p) => (
              <div key={p.code} className="flex items-center justify-between text-xs">
                <span className="font-semibold uppercase text-muted-foreground">{p.label}</span>
                <button
                  type="button"
                  className="truncate underline-offset-2 hover:underline"
                  onClick={() => setPickFor(p)}
                >
                  {nameOf(p.player_id) ?? "Select player"}
                </button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Dialog open={pickFor !== null} onOpenChange={(o) => !o && setPickFor(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Select player for {pickFor?.label}</DialogTitle>
            <DialogDescription>Players are grouped by their position.</DialogDescription>
          </DialogHeader>
          <ScrollArea className="max-h-[60vh] pr-3">
            <div className="space-y-3">
              {groups.map((g) => (
                <div key={g.position} className="space-y-1">
                  <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    {g.position}
                  </p>
                  {g.players.map((p) => {
                    const taken = assignedIds.has(p.id) && p.id !== pickFor?.player_id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={taken}
                        onClick={() => pickFor && assign(pickFor.code, p.id)}
                        className={cn(
                          "flex w-full items-center justify-between rounded-md border px-2 py-1.5 text-sm",
                          taken ? "opacity-40" : "hover:bg-accent",
                          p.id === pickFor?.player_id && "border-primary",
                        )}
                      >
                        <span className="truncate">{p.full_name}</span>
                        <span className="flex items-center gap-2">
                          {p.jersey_number != null && (
                            <Badge variant="secondary" className="tabular-nums">
                              {p.jersey_number}
                            </Badge>
                          )}
                          {taken && <span className="text-xs text-muted-foreground">in XI</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </ScrollArea>
          {pickFor?.player_id && (
            <Button variant="outline" onClick={() => pickFor && assign(pickFor.code, null)}>
              Clear this position
            </Button>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
