// Manual correction of session times. The live timer remains the primary way
// to measure a session; this dialog exists for the case where someone forgot to
// end the session (clock kept running) or never started it at all.

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Clock3 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { qk } from "@/lib/query-keys";
import { adjustSessionTiming } from "@/lib/attendance-timer.functions";

/** ISO -> value for <input type="datetime-local"> in the viewer's timezone. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function minutesBetween(start: string, end: string): number | null {
  const a = fromLocalInput(start);
  const b = fromLocalInput(end);
  if (!a || !b) return null;
  const diff = (new Date(b).getTime() - new Date(a).getTime()) / 60000;
  return diff > 0 ? Math.round(diff) : null;
}

export function SessionTimeAdjustDialog({
  sessionId,
  startedAt,
  endedAt,
  durationMinutes,
  sessionDate,
  trigger,
}: {
  sessionId: string;
  startedAt: string | null;
  endedAt: string | null;
  durationMinutes: number | null;
  sessionDate: string;
  trigger?: React.ReactNode;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState(() => toLocalInput(startedAt) || `${sessionDate}T17:00`);
  const [end, setEnd] = useState(() => toLocalInput(endedAt));
  const [duration, setDuration] = useState(() => (durationMinutes ? String(durationMinutes) : ""));

  const derived = minutesBetween(start, end);

  const save = useMutation({
    mutationFn: () =>
      adjustSessionTiming({
        data: {
          id: sessionId,
          started_at: fromLocalInput(start),
          ended_at: fromLocalInput(end),
          duration_minutes: duration.trim() ? Number(duration) : null,
        },
      }),
    onSuccess: (t) => {
      toast.success(
        t.duration_minutes
          ? `Session time corrected — ${t.duration_minutes} min recorded`
          : "Session time corrected",
      );
      setOpen(false);
      qc.invalidateQueries({ queryKey: qk.attendance.all });
      qc.invalidateQueries({ queryKey: qk.srpe.all });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button size="sm" variant="outline">
            <Clock3 className="mr-1.5 h-4 w-4" /> Adjust session time
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Adjust session time</DialogTitle>
          <DialogDescription>
            Use this when the session was not ended on time. Set the real start and end times and
            the duration used for sRPE load is recalculated from them.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="adj-start">Real start time</Label>
            <Input
              id="adj-start"
              type="datetime-local"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="adj-end">Real end time</Label>
            <Input
              id="adj-end"
              type="datetime-local"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Leave empty to keep the session open and let the automatic timer finish it.
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="adj-duration">Duration override (minutes)</Label>
            <Input
              id="adj-duration"
              type="number"
              min={1}
              max={720}
              inputMode="numeric"
              placeholder={derived ? `${derived} (from start/end)` : "optional"}
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Optional. Empty means the duration is calculated from the times above
              {derived ? ` (${derived} min).` : "."}
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={save.isPending}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending || !start}>
            Save real time
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
