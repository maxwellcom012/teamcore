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
  eventCount,
  onTeamChange,
  onEndPossession,
}: {
  possessionIndex: number;
  team: "own" | "opponent" | "contested";
  eventCount: number;
  onTeamChange: (t: "own" | "opponent" | "contested") => void;
  onEndPossession: () => void;
}) {
  // Phase 7.7: the analyst never classifies build-up / progression / final third
  // by hand. Possession is only "who has the ball"; every tactical phase is
  // derived from the tagged actions by the Sequence Engine.
  const isOwn = team === "own";
  return (
    <div className="space-y-2 border-t p-3">
      <div className="flex items-center justify-between">
        <div className="text-xs font-semibold uppercase text-muted-foreground">Possession</div>
        <span className="rounded bg-muted px-1.5 py-0.5 text-xs">#{possessionIndex}</span>
      </div>
      <div className="flex items-center gap-2">
        <span
          className="inline-block h-2 w-2 rounded-full"
          style={{ background: isOwn ? "#22c55e" : "#94a3b8" }}
        />
        <span className="text-sm font-medium">
          {isOwn ? "Our possession" : "Opponent in possession"}
        </span>
        <span className="ml-auto text-xs text-muted-foreground">{eventCount} events</span>
      </div>
      <div className="grid grid-cols-1 gap-2">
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
      </div>
      <p className="text-[11px] leading-snug text-muted-foreground">
        {isOwn
          ? "A possession is one continuous spell with the ball. It starts and switches automatically when you tag a recovery, tackle, turnover, set piece or goal. Build-up, progression, final-third and transition are worked out automatically from your tags."
          : "Opponent spells are logged as one block — nothing to classify by hand."}
      </p>
      <Button size="sm" variant="outline" className="w-full" onClick={onEndPossession}>
        End possession & start new
      </Button>
    </div>
  );
}

