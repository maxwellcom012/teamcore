// Attacking-direction control (presentation only).
//
// Records, per period, which way our team attacked on the tagging canvas so
// every map can normalize to "we always attack to the right".
//
// Single source of truth: the analyst sets it in the Tagging Workspace
// (`AttackDirectionToggle`). Results screens only display what was decided
// (`AttackDirectionStatus`) — they never change the analysis.

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, Compass, TriangleAlert } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { setMatchAttackDirection } from "@/lib/matches.functions";
import { qk } from "@/lib/query-keys";
import type {
  AttackDirection,
  AttackDirectionMap,
  PeriodOrientation,
} from "@/components/matches/maps/map-engine/orient-events";
import { siblingPeriod } from "@/components/matches/maps/map-engine/orient-events";

const PERIOD_LABEL: Record<string, string> = {
  first_half: "1st half",
  second_half: "2nd half",
  extra_time_first: "ET1",
  extra_time_second: "ET2",
};

function label(p: string) {
  return PERIOD_LABEL[p] ?? p;
}

/** Editable control — Tagging Workspace only. */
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

  function set(period: string, dir: AttackDirection) {
    const next: AttackDirectionMap = { ...value, [period]: dir };
    // Halves always swap: setting one side fixes the other.
    const sib = siblingPeriod(period);
    if (sib) next[sib] = dir === "right" ? "left" : "right";
    onChange(next);
    if (canEdit) {
      setPendingPeriod(period);
      m.mutate(next);
    }
  }

  if (!periods.length) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card/60 px-2.5 py-1.5">
      <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <Compass className="h-3.5 w-3.5" /> Attacking direction
      </span>
      {periods.map((p) => {
        const stored = value[p];
        const dir = stored ?? resolved.get(p) ?? "right";
        return (
          <div key={p} className="flex items-center gap-1">
            <span className="text-xs text-muted-foreground">{label(p)}</span>
            <div className="flex overflow-hidden rounded-md border">
              {(["left", "right"] as const).map((d) => (
                <Tooltip key={d}>
                  <TooltipTrigger asChild>
                    <Button
                      size="sm"
                      variant={dir === d ? (stored ? "default" : "secondary") : "ghost"}
                      className="h-7 rounded-none px-2"
                      disabled={pendingPeriod === p || !canEdit}
                      onClick={() => set(p, d)}
                      aria-label={`We attacked ${d} in ${label(p)}`}
                    >
                      {d === "left" ? (
                        <ArrowLeft className="h-3.5 w-3.5" />
                      ) : (
                        <ArrowRight className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    We attacked {d} on the video in {label(p)}. The other half is set to the
                    opposite automatically.
                  </TooltipContent>
                </Tooltip>
              ))}
            </div>
            {!stored && (
              <Badge
                variant="outline"
                className="h-5 gap-1 border-amber-500/60 px-1 text-[10px] text-amber-600"
              >
                <TriangleAlert className="h-3 w-3" /> confirm
              </Badge>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Read-only strip — results screens (Visualization, reports). */
export function AttackDirectionStatus({
  matchId,
  periods,
  detail,
  canEdit = false,
}: {
  matchId: string;
  periods: readonly string[];
  detail: ReadonlyMap<string, PeriodOrientation>;
  canEdit?: boolean;
}) {
  if (!periods.length) return null;
  const anyAuto = periods.some((p) => (detail.get(p)?.origin ?? "auto") === "auto");

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card/60 px-2.5 py-1.5">
      <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <Compass className="h-3.5 w-3.5" /> Attacking direction
      </span>
      {periods.map((p) => {
        const d = detail.get(p);
        const dir = d?.direction ?? "right";
        const auto = (d?.origin ?? "auto") === "auto";
        return (
          <Badge
            key={p}
            variant="outline"
            className={`h-6 gap-1 text-[11px] ${
              auto ? "border-amber-500/60 text-amber-600" : ""
            }`}
            title={
              auto
                ? "Auto-detected from the tagged events — not confirmed by the analyst"
                : "Set by the analyst in the Tagging Workspace"
            }
          >
            {label(p)}
            {dir === "right" ? (
              <ArrowRight className="h-3.5 w-3.5" />
            ) : (
              <ArrowLeft className="h-3.5 w-3.5" />
            )}
            <span className="text-muted-foreground">{auto ? "auto" : "set"}</span>
          </Badge>
        );
      })}
      {canEdit && (
        <Button asChild size="sm" variant="ghost" className="h-6 px-2 text-xs">
          <Link to="/matches/$id/tag" params={{ id: matchId }}>
            {anyAuto ? "Confirm in Tagging Workspace" : "Set in Tagging Workspace"}
          </Link>
        </Button>
      )}
    </div>
  );
}
