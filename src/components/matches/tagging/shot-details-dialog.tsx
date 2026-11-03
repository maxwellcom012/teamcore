import type { GoalPlacement } from "@/lib/matches/goal-placement";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { GOAL_PLACEMENT_CELLS, GOAL_PLACEMENT_MISSES, GOAL_PLACEMENT_LABEL } from "@/lib/matches/goal-placement";
import { BODY_PART_OPTIONS, SET_PIECE_OPTIONS } from "@/lib/matches/shot-context-requirement";
import { outcomeLabel } from "@/lib/matches/outcome-labels";
import type { PendingEvent } from "./tagging-store";
import type { MatchOutcome } from "@/lib/matches/event-schema";

/** Shot details popup — every field must be chosen before it can be confirmed. */
export function shotDetailsComplete(
  pending: PendingEvent,
  opts: { outcomeChoices: number; needsSetPiece: boolean },
): boolean {
  return (
    (opts.outcomeChoices === 0 || !!pending.outcome) &&
    !!pending.goalPlacement &&
    !!pending.bodyPart &&
    (!opts.needsSetPiece || !!pending.setPiece)
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-md border px-3 py-2 text-sm transition",
        active ? "border-primary bg-primary/15 text-primary font-medium" : "bg-muted/40 hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

export function ShotDetailsDialog({
  open,
  pending,
  outcomeChoices,
  needsSetPiece,
  onChange,
  onConfirm,
  onClose,
}: {
  open: boolean;
  pending: PendingEvent;
  outcomeChoices: MatchOutcome[];
  needsSetPiece: boolean;
  onChange: (patch: Partial<PendingEvent>) => void;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const complete = shotDetailsComplete(pending, { outcomeChoices: outcomeChoices.length, needsSetPiece });
  const missing: string[] = [];
  if (outcomeChoices.length > 0 && !pending.outcome) missing.push("result");
  if (!pending.goalPlacement) missing.push("where on goal");
  if (!pending.bodyPart) missing.push("body part");
  if (needsSetPiece && !pending.setPiece) missing.push("where the ball came from");
  const isMiss = (GOAL_PLACEMENT_MISSES as readonly string[]).includes(pending.goalPlacement ?? "");

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{pending.eventType === "goal" ? "Goal details" : "Shot details"}</DialogTitle>
          <DialogDescription>Choose every detail below. The event is saved only after all are set.</DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {outcomeChoices.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">Result *</h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {outcomeChoices.map((o) => (
                  <Chip key={o} active={pending.outcome === o} onClick={() => onChange({ outcome: o })}>
                    {outcomeLabel(pending.eventType, o)}
                  </Chip>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">Where on goal * <span className="font-normal text-muted-foreground">(seen from the shooter)</span></h3>
            <div className="mx-auto w-full max-w-lg">
              <div className="mb-1 flex justify-center">
                <Chip active={pending.goalPlacement === "over"} onClick={() => onChange({ goalPlacement: "over" })}>
                  {GOAL_PLACEMENT_LABEL.over}
                </Chip>
              </div>
              <div className="flex items-stretch gap-2">
                <button
                  type="button"
                  aria-pressed={pending.goalPlacement === "wide_left"}
                  onClick={() => onChange({ goalPlacement: "wide_left" })}
                  className={cn("w-16 rounded-md border text-xs", pending.goalPlacement === "wide_left" ? "border-primary bg-primary/15 text-primary" : "bg-muted/40 hover:bg-muted")}
                >
                  Wide left
                </button>
                <div
                  role="group"
                  aria-label="Goal placement"
                  className="relative flex-1 rounded-t-sm border-x-[6px] border-t-[6px] border-foreground/85 p-1"
                  style={{
                    aspectRatio: "3 / 1.25",
                    backgroundImage:
                      "linear-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, var(--border) 1px, transparent 1px)",
                    backgroundSize: "12px 12px",
                  }}
                >
                  <div className="grid h-full grid-cols-3 grid-rows-3 gap-1">
                    {GOAL_PLACEMENT_CELLS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        title={GOAL_PLACEMENT_LABEL[c]}
                        aria-label={GOAL_PLACEMENT_LABEL[c]}
                        aria-pressed={pending.goalPlacement === c}
                        onClick={() => onChange({ goalPlacement: c })}
                        className={cn(
                          "rounded-sm border border-dashed text-[11px] transition",
                          pending.goalPlacement === c
                            ? "border-solid border-primary bg-primary/40 font-semibold text-foreground"
                            : "border-border/60 bg-background/30 text-muted-foreground hover:bg-primary/15",
                        )}
                      >
                        {GOAL_PLACEMENT_LABEL[c]}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  aria-pressed={pending.goalPlacement === "wide_right"}
                  onClick={() => onChange({ goalPlacement: "wide_right" })}
                  className={cn("w-16 rounded-md border text-xs", pending.goalPlacement === "wide_right" ? "border-primary bg-primary/15 text-primary" : "bg-muted/40 hover:bg-muted")}
                >
                  Wide right
                </button>
              </div>
              <div className="mx-16 h-1 bg-foreground/40" aria-hidden />
              {pending.goalPlacement && (
                <p className="mt-1 text-center text-xs text-muted-foreground">
                  Selected: {GOAL_PLACEMENT_LABEL[pending.goalPlacement as GoalPlacement]}{isMiss ? " (missed the frame)" : ""}
                </p>
              )}
            </div>
          </section>

          <div className="grid gap-5 sm:grid-cols-2">
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">Body part *</h3>
              <div className="flex flex-wrap gap-2">
                {BODY_PART_OPTIONS.map((o) => (
                  <Chip key={o.value} active={pending.bodyPart === o.value} onClick={() => onChange({ bodyPart: o.value })}>
                    {o.label}
                  </Chip>
                ))}
              </div>
            </section>
            {needsSetPiece && (
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">Ball came from *</h3>
                <div className="flex flex-wrap gap-2">
                  {SET_PIECE_OPTIONS.map((o) => (
                    <Chip key={o.value} active={pending.setPiece === o.value} onClick={() => onChange({ setPiece: o.value })}>
                      {o.label}
                    </Chip>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>

        <DialogFooter className="items-center gap-2 sm:justify-between">
          <p className="text-xs text-muted-foreground">{complete ? "All details set." : `Still needed: ${missing.join(", ")}`}</p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>Close</Button>
            <Button onClick={onConfirm} disabled={!complete}>Confirm details</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
