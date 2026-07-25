import {
  POSSESSION_PHASES,
  POSSESSION_PHASE_MAP,
  type PossessionPhase,
} from "@/lib/matches/event-schema";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function PossessionPanel({
  possessionIndex,
  team,
  phase,
  eventCount,
  onTeamChange,
  onPhaseChange,
  onEndPossession,
}: {
  possessionIndex: number;
  team: "own" | "opponent" | "contested";
  phase: PossessionPhase;
  eventCount: number;
  onTeamChange: (t: "own" | "opponent" | "contested") => void;
  onPhaseChange: (p: PossessionPhase) => void;
  onEndPossession: () => void;
}) {
  const color = POSSESSION_PHASE_MAP[phase]?.color ?? "#999";
  return (
    <div className="space-y-2 border-t p-3">
      <div className="flex items-center justify-between">
        <div className="text-xs font-semibold uppercase text-muted-foreground">Possession</div>
        <span className="rounded bg-muted px-1.5 py-0.5 text-xs">#{possessionIndex}</span>
      </div>
      <div className="flex items-center gap-2">
        <span className="inline-block h-2 w-2 rounded-full" style={{ background: color }} />
        <span className="text-sm font-medium">{POSSESSION_PHASE_MAP[phase]?.label ?? phase}</span>
        <span className="ml-auto text-xs text-muted-foreground">{eventCount} events</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Select value={team} onValueChange={(v) => onTeamChange(v as never)}>
          <SelectTrigger className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="own">Own</SelectItem>
            <SelectItem value="opponent">Opponent</SelectItem>
            <SelectItem value="contested">Contested</SelectItem>
          </SelectContent>
        </Select>
        <Select value={phase} onValueChange={(v) => onPhaseChange(v as PossessionPhase)}>
          <SelectTrigger className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {POSSESSION_PHASES.map((p) => (
              <SelectItem key={p.key} value={p.key}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button size="sm" variant="outline" className="w-full" onClick={onEndPossession}>
        End possession & start new
      </Button>
    </div>
  );
}
