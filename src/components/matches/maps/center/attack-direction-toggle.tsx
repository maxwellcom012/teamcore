// Attacking-direction control (presentation only).
//
// Records, per period, which way our team attacked on the tagging canvas so
// every map can normalize to "we always attack to the right". Changing it
// re-orients maps, analysis and the PDF report instantly — no re-tagging.

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, Compass } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { setMatchAttackDirection } from "@/lib/matches.functions";
import { qk } from "@/lib/query-keys";
import type {
  AttackDirection,
  AttackDirectionMap,
} from "@/components/matches/maps/map-engine/orient-events";

const PERIOD_LABEL: Record<string, string> = {
  first_half: "1st half",
  second_half: "2nd half",
  extra_time_first: "ET1",
  extra_time_second: "ET2",
};

export function AttackDirectionToggle({
  matchId,
  periods,
  value,
  resolved,
  onChange,
  canEdit = true,
}: {
  matchId: string;
  /** Periods to expose, in order. */
  periods: readonly string[];
  /** Stored settings (may be empty — then `resolved` shows the detected value). */
  value: AttackDirectionMap;
  /** Detected/effective direction per period. */
  resolved: ReadonlyMap<string, AttackDirection>;
  onChange: (next: AttackDirectionMap) => void;
  canEdit?: boolean;
}) {
  const qc = useQueryClient();
  const save = useServerFn(setMatchAttackDirection);
  const [pendingPeriod, setPendingPeriod] = useState<string | null>(null);

  const m = useMutation({
    mutationFn: (next: AttackDirectionMap) =>
      save({
        data: { id: matchId, attack_direction: next as Record<string, AttackDirection> },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.matches.detail(matchId) });
      toast.success("Attacking direction saved");
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Could not save"),
    onSettled: () => setPendingPeriod(null),
  });

  function flip(period: string) {
    const current = value[period] ?? resolved.get(period) ?? "right";
    const next: AttackDirectionMap = {
      ...value,
      [period]: current === "right" ? "left" : "right",
    };
    onChange(next);
    if (canEdit) {
      setPendingPeriod(period);
      m.mutate(next);
    }
  }

  if (!periods.length) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-xl border bg-card/60 px-2.5 py-1.5">
      <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <Compass className="h-3.5 w-3.5" /> Attacking direction
      </span>
      {periods.map((p) => {
        const dir = value[p] ?? resolved.get(p) ?? "right";
        const stored = !!value[p];
        return (
          <Tooltip key={p}>
            <TooltipTrigger asChild>
              <Button
                size="sm"
                variant={stored ? "secondary" : "outline"}
                className="h-7 gap-1 px-2 text-xs"
                disabled={pendingPeriod === p}
                onClick={() => flip(p)}
              >
                {PERIOD_LABEL[p] ?? p}
                {dir === "right" ? (
                  <ArrowRight className="h-3.5 w-3.5" />
                ) : (
                  <ArrowLeft className="h-3.5 w-3.5" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {stored ? "Set by analyst" : "Auto-detected"} — we attacked {dir} on the video.
              {canEdit ? " Click to flip." : ""}
            </TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}
