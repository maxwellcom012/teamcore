import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FORMATIONS } from "@/components/matches/tagging/formations";
import { LivePitch } from "@/components/matches/live/live-pitch";
import type { LiveSetupPosition } from "@/lib/matches/live-analysis.shared";
import type { RosterPlayer } from "@/components/matches/squad-picker";

const APPROACHES = [
  "Possession",
  "Direct",
  "Counter-attacking",
  "High pressing",
  "Mid block",
  "Low block",
];

/** Pre-match setup: formation, playing style, and our XI placed on the pitch. */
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
  saving: boolean;
  onSave: (v: {
    formation: string;
    tacticalApproach: string;
    playingStyle: string;
    positions: LiveSetupPosition[];
  }) => void;
}) {
  const [formationKey, setFormationKey] = useState(initial?.formation ?? "4-3-3");
  const [approach, setApproach] = useState(initial?.tactical_approach ?? "Possession");
  const [style, setStyle] = useState(initialStyle ?? "");
  const [assign, setAssign] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const p of initial?.positions ?? []) if (p.player_id) map[p.code] = p.player_id;
    return map;
  });
  const [moved, setMoved] = useState<Record<string, { x: number; y: number }>>(() => {
    const map: Record<string, { x: number; y: number }> = {};
    for (const p of initial?.positions ?? []) map[p.code] = { x: p.x, y: p.y };
    return map;
  });
  const [dragCode, setDragCode] = useState<string | null>(null);

  const formation = useMemo(
    () => FORMATIONS.find((f) => f.key === formationKey) ?? FORMATIONS[0]!,
    [formationKey],
  );

  const positions: LiveSetupPosition[] = useMemo(
    () =>
      formation.slots.map((s) => ({
        code: s.code,
        label: s.label,
        x: moved[s.code]?.x ?? s.x,
        y: moved[s.code]?.y ?? s.y,
        player_id: assign[s.code] ?? null,
      })),
    [formation, moved, assign],
  );

  const nameOf = (id: string | null) =>
    id ? (roster.find((r) => r.id === id)?.full_name ?? "—") : "—";

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Our shape</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-xs text-muted-foreground">
            {dragCode
              ? `Click the pitch to place ${dragCode}.`
              : "Tap a position marker, then click the pitch to move it. We attack to the right."}
          </p>
          <LivePitch
            positions={positions}
            events={[]}
            onPlayerClick={() => undefined}
            onPick={(p) => {
              if (!dragCode) return;
              setMoved((m) => ({ ...m, [dragCode]: { x: p.x, y: p.y } }));
              setDragCode(null);
            }}
          />
          <div className="flex flex-wrap gap-1.5">
            {positions.map((p) => (
              <Button
                key={p.code}
                size="sm"
                variant={dragCode === p.code ? "default" : "outline"}
                className="h-7 px-2 text-xs"
                onClick={() => setDragCode(dragCode === p.code ? null : p.code)}
              >
                {p.code}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Setup</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label className="text-xs">Formation</Label>
            <Select value={formationKey} onValueChange={setFormationKey}>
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
          <div className="space-y-1.5">
            <Label className="text-xs">Tactical approach</Label>
            <Select value={approach} onValueChange={setApproach}>
              <SelectTrigger className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {APPROACHES.map((a) => (
                  <SelectItem key={a} value={a}>
                    {a}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Playing style note</Label>
            <Input
              className="h-9"
              value={style}
              placeholder="e.g. build from GK, press after loss"
              onChange={(e) => setStyle(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Starting XI</Label>
            <div className="max-h-72 space-y-1 overflow-y-auto pr-1">
              {positions.map((p) => (
                <div key={p.code} className="flex items-center gap-2">
                  <span className="w-10 shrink-0 text-[11px] font-semibold text-muted-foreground">
                    {p.code}
                  </span>
                  <Select
                    value={assign[p.code] ?? "none"}
                    onValueChange={(v) =>
                      setAssign((a) => {
                        const next = { ...a };
                        if (v === "none") delete next[p.code];
                        else next[p.code] = v;
                        return next;
                      })
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder={nameOf(null)} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">—</SelectItem>
                      {roster.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.jersey_number != null ? `${r.jersey_number} · ` : ""}
                          {r.full_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>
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
            {saving ? "Saving…" : "Save setup & continue"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
