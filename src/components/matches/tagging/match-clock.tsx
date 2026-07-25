import { useState } from "react";
import { Play, Pause, SkipForward } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PERIOD_OPTIONS, formatClock } from "@/lib/matches/clock";
import type { TaggingStore } from "./tagging-store";

export function MatchClock({ store }: { store: TaggingStore }) {
  const { state, elapsedMs, startClock, pauseClock, setPeriod, jumpTo } = store;
  const label = formatClock(elapsedMs, state.clock.period);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpValue, setJumpValue] = useState("");

  function applyJump() {
    const raw = jumpValue.trim();
    if (!raw) return;
    const [mm, ss] = raw.split(":");
    const m = Number(mm);
    const s = Number(ss ?? 0);
    if (!Number.isFinite(m)) return;
    jumpTo(state.clock.period, m, Number.isFinite(s) ? s : 0);
    setJumpOpen(false);
    setJumpValue("");
  }

  return (
    <div className="flex items-center gap-2">
      <div className="rounded-md border bg-background px-3 py-1.5 font-mono text-xl font-bold tabular-nums">
        {label}
      </div>
      <Button
        size="icon"
        variant={state.clock.running ? "secondary" : "default"}
        onClick={() => (state.clock.running ? pauseClock() : startClock())}
        title="Space: play/pause"
      >
        {state.clock.running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
      </Button>
      <Select value={state.clock.period} onValueChange={(v) => setPeriod(v as never)}>
        <SelectTrigger className="w-32">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PERIOD_OPTIONS.map((p) => (
            <SelectItem key={p.key} value={p.key}>
              {p.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Popover open={jumpOpen} onOpenChange={setJumpOpen}>
        <PopoverTrigger asChild>
          <Button size="icon" variant="ghost" title="Jump to minute">
            <SkipForward className="h-4 w-4" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-56 p-3">
          <div className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
            Jump to minute
          </div>
          <Input
            autoFocus
            placeholder="e.g. 64:30"
            value={jumpValue}
            onChange={(e) => setJumpValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") applyJump();
            }}
            className="h-8"
          />
          <div className="mt-2 flex justify-end gap-1">
            <Button size="sm" variant="ghost" onClick={() => setJumpOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={applyJump}>
              Jump
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
