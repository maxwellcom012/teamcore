import { Play, Pause, SkipForward } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PERIOD_OPTIONS, formatClock } from "@/lib/matches/clock";
import type { TaggingStore } from "./tagging-store";

export function MatchClock({ store }: { store: TaggingStore }) {
  const { state, elapsedMs, startClock, pauseClock, setPeriod, jumpTo } = store;
  const label = formatClock(elapsedMs, state.clock.period);

  return (
    <div className="flex items-center gap-2">
      <div className="rounded-md border bg-background px-3 py-1.5 font-mono text-xl font-bold tabular-nums">
        {label}
      </div>
      <Button size="icon" variant={state.clock.running ? "secondary" : "default"} onClick={() => (state.clock.running ? pauseClock() : startClock())} title="Space: play/pause">
        {state.clock.running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
      </Button>
      <Select value={state.clock.period} onValueChange={(v) => setPeriod(v as never)}>
        <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
        <SelectContent>
          {PERIOD_OPTIONS.map((p) => <SelectItem key={p.key} value={p.key}>{p.label}</SelectItem>)}
        </SelectContent>
      </Select>
      <Button size="icon" variant="ghost" onClick={() => {
        const raw = window.prompt("Jump to minute (e.g. 34 or 34:15)");
        if (!raw) return;
        const [mm, ss] = raw.split(":");
        const m = Number(mm); const s = Number(ss ?? 0);
        if (Number.isFinite(m)) jumpTo(state.clock.period, m, Number.isFinite(s) ? s : 0);
      }} title="Jump to minute">
        <SkipForward className="h-4 w-4" />
      </Button>
    </div>
  );
}
