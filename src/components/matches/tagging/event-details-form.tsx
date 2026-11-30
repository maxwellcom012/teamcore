import type { GoalPlacement } from "@/lib/matches/goal-placement";
import { GOAL_PLACEMENT_CELLS, GOAL_PLACEMENT_MISSES, GOAL_PLACEMENT_LABEL } from "@/lib/matches/goal-placement";
import { outcomeLabel } from "@/lib/matches/outcome-labels";
import { useEffect, useMemo, useState } from "react";
import { ShotDetailsDialog, shotDetailsComplete } from "./shot-details-dialog";
import { Check, ChevronDown, UserCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EVENT_DEF_MAP, EVENT_DEFS, type MatchOutcome } from "@/lib/matches/event-schema";
import {
  CONCESSION_CAUSES,
  EMPTY_CONCEDED_META,
  type ConcededGoalMeta,
  type ConcessionCause,
} from "@/lib/matches/conceded-goal";
import { CHANNELS, channelOfY } from "@/components/matches/maps/map-engine/channels";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import type { PendingEvent } from "./tagging-store";
import type { SquadRow } from "@/lib/matches.functions";
import { cn } from "@/lib/utils";
import { ReceiverPickerDialog } from "./receiver-picker-dialog";
import { getFormation } from "./formations";
import { suggestReceiver } from "@/lib/matches/receiver-suggestion";
import {
  BODY_PART_OPTIONS,
  SET_PIECE_OPTIONS,
  bodyPartRequired,
  setPieceRequired,
} from "@/lib/matches/shot-context-requirement";
import { canSaveTag, validateTagging, type TaggingIssue } from "@/lib/matches/tagging-validation";
import { isSetPieceDelivery, receiverRequired } from "@/lib/matches/receiver-requirement";
import { directionWarning } from "@/lib/matches/tagging-direction";
import { Rewind, FastForward, Gauge } from "lucide-react";
import { VideoMomentMarker } from "./video-moment-marker";
import { GoalPlacementPicker } from "./goal-placement-picker";
import { isKeeperSave, taggingEventDef } from "@/lib/matches/save-geometry";


interface Step {
  key: string;
  label: string;
  done: boolean;
  required: boolean;
}

export function EventDetailsForm({
  pending,
  squad,
  roster,
  formationKey,
  onChange,
  onSave,
  onCancel,
  saving,
  videoAttached,
  previousVideoEndMs,
  sequenceMode,
  onMarkVideoStart,
  onMarkVideoEnd,
  attackingLeft,
  onNudgeVideo,
  playbackRate,
  onPlaybackRate,
}: {
  pending: PendingEvent;
  squad: SquadRow[];
  roster: RosterPlayer[];
  formationKey: string;
  onChange: (patch: Partial<PendingEvent>) => void;
  onSave: () => void;
  onCancel: () => void;
  saving?: boolean;
  /** True while a video drives the tagging clock. */
  videoAttached?: boolean;
  /** End moment of the previously saved action in this half. */
  previousVideoEndMs?: number | null;
  /** Passing-family actions require a receiver while continuing a guided sequence. */
  sequenceMode?: boolean;
  onMarkVideoStart?: () => void;
  onMarkVideoEnd?: () => void;
  /** True when our team attacks toward x=0 in the half on the clock. */
  attackingLeft?: boolean;
  /** Relative video jump from inside the form (keeps the analyst's hands here). */
  onNudgeVideo?: (deltaMs: number) => void;
  /** Playback speed control, when a video drives the clock. */
  playbackRate?: number;
  onPlaybackRate?: (rate: number) => void;
}) {

  const def = taggingEventDef(pending.eventType, pending.saveShotOriginConfirmed);
  const rosterMap = useMemo(() => new Map(roster.map((r) => [r.id, r])), [roster]);
  const [receiverOpen, setReceiverOpen] = useState(false);
  const [shotOpen, setShotOpen] = useState(false);
  useEffect(() => {
    setShotOpen(bodyPartRequired(pending.eventType));
  }, [pending.eventType]);

  if (!def) return null;

  const isConceded = pending.eventType === "conceded_goal";
  const isSave = isKeeperSave(pending.eventType);
  const meta: ConcededGoalMeta = pending.conceded ?? EMPTY_CONCEDED_META;
  const derivedChannel = pending.yStart != null ? channelOfY(pending.yStart).key : null;
  const channelValue = meta.channel ?? derivedChannel ?? "";
  const patchMeta = (patch: Partial<ConcededGoalMeta>) =>
    onChange({ conceded: { ...meta, ...patch } });

  // Configuration-driven requirements. Outcomes are only mandatory when the
  // event is configured that way — nothing forces successful/unsuccessful.
  const outcomeChoices = def.outcomes.length > 1 ? def.outcomes : [];
  const needsOutcome = !!def.outcomeRequired && outcomeChoices.length > 0;
  const needsNotes = !!def.needsNotes;
  const needsReceiver = receiverRequired(pending.eventType, sequenceMode, pending.outcome ?? null);
  // Name the role honestly: whoever plays a restart is its taker, not a passer.
  const actorLabel = isSetPieceDelivery(pending.eventType)
    ? "Taker"
    : needsReceiver
      ? "Passer"
      : "Player";
  const needsBodyPart = bodyPartRequired(pending.eventType);
  const needsSetPiece = setPieceRequired(pending.eventType);
  const noteValue = pending.note ?? "";

  // Phase 7.7 — the arrival point of the drag proposes the receiver, so a pass
  // is one gesture plus one confirmation tap. Nothing is written silently.
  const suggestion = needsReceiver
    ? suggestReceiver(
        { x: pending.xEnd, y: pending.yEnd },
        getFormation(formationKey)
          .slots.map((slot) => {
            const st = squad.find((x) => x.role === "starter" && x.position_code === slot.code);
            return st ? { playerId: st.player_id, x: slot.x, y: slot.y } : null;
          })
          .filter((c): c is { playerId: string; x: number; y: number } => c != null),
        { excludePlayerId: pending.playerId },
      )
    : null;

  const issues: TaggingIssue[] = validateTagging(
    {
      playerId: pending.playerId,
      xStart: pending.xStart,
      xEnd: pending.xEnd,
      relatedPlayerId: pending.relatedPlayerId,
      outcome: pending.outcome ?? null,
      bodyPart: pending.bodyPart ?? null,
      setPiece: pending.setPiece ?? null,
      note: noteValue,
      videoAttached,
      videoStartMs: pending.videoStartMs ?? null,
      videoEndMs: pending.videoEndMs ?? null,
      previousVideoEndMs: previousVideoEndMs ?? null,

    },
    {
      needsPlayer: def.needsPlayer,
      needsStart: def.needsStart,
      needsEnd: def.needsEnd,
      needsReceiver,
      needsBodyPart,
      needsSetPiece,
      needsNotes,
      outcomeRequired: needsOutcome,
      outcomeChoices: outcomeChoices.length,
    },
  );
  const shotComplete =
    !needsBodyPart ||
    shotDetailsComplete(pending, { outcomeChoices: outcomeChoices.length, needsSetPiece });
  const canSave = canSaveTag(issues) && shotComplete;
  const dirWarning = directionWarning({
    eventType: pending.eventType,
    xStart: pending.xStart,
    xEnd: pending.xEnd,
    attackingLeft,
  });
  const shownIssues: TaggingIssue[] = dirWarning
    ? [...issues, { field: "end", level: "warning", message: dirWarning }]
    : issues;
  const warnings = shownIssues.filter((i) => i.level === "warning");

  const steps: Step[] = [];
  if (def.needsPlayer)
    steps.push({ key: "player", label: "Player", done: !!pending.playerId, required: true });
  if (def.needsStart)
    steps.push({
      key: "start",
      label: isSave && pending.saveShotOriginConfirmed ? "Shot origin" : isConceded ? "Origin" : "Start",
      done: pending.xStart != null,
      required: true,
    });
  if (def.needsEnd)
    steps.push({
      key: "end",
      label: isSave ? "Save location" : isConceded ? "Shot" : "End",
      done: pending.xEnd != null,
      required: true,
    });
  if (needsReceiver)
    steps.push({
      key: "receiver",
      label: "Receiver",
      done: !!pending.relatedPlayerId,
      required: true,
    });
  if (needsOutcome)
    steps.push({ key: "outcome", label: "Result", done: !!pending.outcome, required: true });
  if (needsBodyPart)
    steps.push({
      key: "bodyPart",
      label: "Body part",
      done: !!pending.bodyPart,
      required: true,
    });
  if (needsSetPiece)
    steps.push({
      key: "setPiece",
      label: "From",
      done: !!pending.setPiece,
      required: true,
    });
  if (needsNotes)
    steps.push({
      key: "notes",
      label: "Notes",
      done: noteValue.trim().length > 0,
      required: true,
    });
  if (isConceded) steps.push({ key: "cause", label: "Cause", done: true, required: true });
  if (videoAttached)
    // Timing is captured automatically from the video, so this is information,
    // never a step the analyst can forget.
    steps.push({ key: "video", label: "Video", done: true, required: false });
  steps.push({ key: "save", label: "Save", done: false, required: true });


  const playerPending = pending.playerId ? rosterMap.get(pending.playerId) : null;
  const receiverPlayer = pending.relatedPlayerId ? rosterMap.get(pending.relatedPlayerId) : null;

  const playerSelect = (
    label: string,
    value: string | null,
    onPick: (id: string | null) => void,
  ) => (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] uppercase text-muted-foreground">{label}</span>
      <select
        value={value ?? ""}
        onChange={(e) => onPick(e.target.value || null)}
        className="h-8 rounded-md border bg-background px-2 text-xs"
      >
        <option value="">—</option>
        {roster.map((r) => (
          <option key={r.id} value={r.id}>
            {r.jersey_number != null ? `${r.jersey_number} · ` : ""}
            {r.full_name}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col border-t">
      {/* The workspace gives editing its full rail height; never trap it in an inner scroller. */}
      <div
        className={cn("min-h-0 flex-1 p-3", isConceded || isSave ? "overflow-y-auto" : "overflow-hidden")}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold uppercase text-muted-foreground">Event details</div>
          <select
            aria-label="Event type"
            value={pending.eventType}
            onChange={(e) =>
              onChange({
                eventType: e.target.value as never,
                outcome: defaultOutcome(e.target.value) as never,
                saveShotOriginConfirmed: false,
              })
            }
            className={cn("h-7 max-w-[60%] rounded-md border px-2 text-xs", def.colorClass)}
          >
            {EVENT_DEFS.map((d) => (
              <option key={d.type} value={d.type} className="bg-background text-foreground">
                {d.label}
              </option>
            ))}
          </select>
        </div>

        {/* Compact horizontal progress */}
        <div className="mt-2 flex items-center gap-1">
          {steps.map((st, i) => (
            <div key={st.key} className="flex flex-1 items-center gap-1">
              <div
                className={cn(
                  "flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[9px] font-bold",
                  st.done
                    ? "bg-emerald-500 text-white"
                    : "border border-dashed border-muted-foreground/40 text-muted-foreground",
                )}
                title={st.label}
              >
                {st.done ? <Check className="h-3 w-3" /> : i + 1}
              </div>
              <span
                className={cn(
                  "truncate text-[10px]",
                  st.done ? "text-muted-foreground line-through" : "text-foreground/80",
                )}
              >
                {st.label}
              </span>
            </div>
          ))}
        </div>

        {/* Passer inline (only when relevant) */}
        {playerPending && (
          <div className="mt-2 flex items-center gap-2 rounded-md border bg-muted/40 px-2 py-1">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border bg-background text-[11px] font-bold tabular-nums">
              {playerPending.jersey_number ?? "?"}
            </span>
            <span className="min-w-0 flex-1 truncate text-xs font-medium">
              {playerPending.full_name}
            </span>
            <span className="text-[9px] uppercase text-muted-foreground">{actorLabel}</span>
          </div>
        )}

        {videoAttached && (
          <VideoMomentMarker
            startMs={pending.videoStartMs ?? null}
            endMs={pending.videoEndMs ?? null}
            previousEndMs={previousVideoEndMs ?? null}
            onMarkStart={() => onMarkVideoStart?.()}
            onMarkEnd={() => onMarkVideoEnd?.()}
            errors={{
              start: issues.find((i) => i.field === "video")?.message,
              end: issues.find((i) => i.field === "videoEnd")?.message,
            }}
          />
        )}

        {videoAttached && onNudgeVideo && (
          <div className="mt-1 flex items-center gap-1">
            <Button size="sm" variant="outline" className="h-7 flex-1 gap-1 px-2 text-[11px]"
              onClick={() => onNudgeVideo(-3000)}>
              <Rewind className="h-3 w-3" /> 3s
            </Button>
            <Button size="sm" variant="outline" className="h-7 flex-1 gap-1 px-2 text-[11px]"
              onClick={() => onNudgeVideo(3000)}>
              <FastForward className="h-3 w-3" /> 3s
            </Button>
            {onPlaybackRate && (
              <Button
                size="sm"
                variant={playbackRate != null && playbackRate < 1 ? "default" : "outline"}
                className="h-7 flex-1 gap-1 px-2 text-[11px]"
                onClick={() => onPlaybackRate(playbackRate != null && playbackRate < 1 ? 1 : 0.5)}
              >
                <Gauge className="h-3 w-3" /> {playbackRate != null && playbackRate < 1 ? "0.5x" : "Slow"}
              </Button>
            )}
          </div>
        )}



        {outcomeChoices.length > 0 && !needsBodyPart && (
          <div className="mt-3 space-y-1">
            <label className="text-xs font-medium">
              Result{needsOutcome ? " *" : " (optional)"}
            </label>
            <div className="flex gap-1">
              {outcomeChoices.map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => onChange({ outcome: o })}
                  className={cn(
                    "flex-1 rounded-md border px-2 py-1 text-xs transition",
                    pending.outcome === o
                      ? o === "successful"
                        ? "border-emerald-500/40 bg-emerald-500/20"
                        : o === "unsuccessful"
                          ? "border-red-500/40 bg-red-500/20"
                          : "border-blue-500/40 bg-blue-500/20"
                      : "bg-muted hover:bg-muted/70",
                  )}
                >
                  {outcomeLabel(pending.eventType, o)}
                </button>
              ))}
            </div>
          </div>
        )}

        {needsBodyPart && (
          <div className="mt-3 space-y-1 rounded-md border border-primary/30 bg-primary/5 p-2">
            <div className="text-xs">
              {shotComplete ? (
                <span>
                  {pending.outcome ? outcomeLabel(pending.eventType, pending.outcome) + " · " : ""}
                  {pending.goalPlacement ? GOAL_PLACEMENT_LABEL[pending.goalPlacement as GoalPlacement] : ""}
                  {" · "}{BODY_PART_OPTIONS.find((o) => o.value === pending.bodyPart)?.label}
                  {pending.setPiece ? " · " + (SET_PIECE_OPTIONS.find((o) => o.value === pending.setPiece)?.label ?? "") : ""}
                </span>
              ) : (
                <span className="text-amber-500">Shot details are not complete yet.</span>
              )}
            </div>
            <Button size="sm" variant="outline" className="w-full" onClick={() => setShotOpen(true)}>
              {shotComplete ? "Edit shot details" : "Open shot details"}
            </Button>
          </div>
        )}
        <ShotDetailsDialog
          open={needsBodyPart && shotOpen}
          pending={pending}
          outcomeChoices={outcomeChoices}
          needsSetPiece={needsSetPiece}
          onChange={onChange}
          onConfirm={() => setShotOpen(false)}
          onClose={() => setShotOpen(false)}
        />

        {!needsBodyPart && needsSetPiece && (
          <div className="grid gap-2 sm:grid-cols-2">
            {needsBodyPart && (
              <div className="space-y-1">
                <label className="text-xs font-medium">Body part *</label>
                <div className="flex flex-wrap gap-1.5">
                  {BODY_PART_OPTIONS.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      onClick={() => onChange({ bodyPart: o.value })}
                      className={`rounded-md border px-2 py-1 text-xs ${
                        pending.bodyPart === o.value
                          ? "border-primary bg-primary/15 text-primary"
                          : "hover:bg-muted"
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {needsSetPiece && (
              <div className="space-y-1">
                <label className="text-xs font-medium">Ball came from *</label>
                <div className="flex flex-wrap gap-1.5">
                  {SET_PIECE_OPTIONS.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      onClick={() => onChange({ setPiece: o.value })}
                      className={`rounded-md border px-2 py-1 text-xs ${
                        pending.setPiece === o.value
                          ? "border-primary bg-primary/15 text-primary"
                          : "hover:bg-muted"
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {needsReceiver && (
          <div className="mt-3 space-y-1">
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium">Receiver *</label>
              <span className="text-[10px] text-muted-foreground">
                Type the shirt number to pick instantly
              </span>
            </div>
            {suggestion && suggestion.candidates.length > 0 && (
              <div className="space-y-1 rounded-md border border-primary/30 bg-primary/5 p-1.5">
                <div className="text-[10px] uppercase text-muted-foreground">
                  {suggestion.confidence === "confident"
                    ? "Nearest to where the ball arrived — tap to confirm"
                    : "Two players are close by — tap the right one"}
                </div>
                <div className="flex flex-wrap gap-1" data-testid="receiver-suggestions">
                  {suggestion.candidates.map((c) => {
                    const p = rosterMap.get(c.playerId);
                    if (!p) return null;
                    return (
                      <button
                        key={c.playerId}
                        type="button"
                        onClick={() => onChange({ relatedPlayerId: c.playerId })}
                        className={cn(
                          "rounded border px-2 py-1 text-xs",
                          pending.relatedPlayerId === c.playerId
                            ? "border-primary bg-primary text-primary-foreground"
                            : "bg-background hover:bg-muted",
                        )}
                      >
                        #{p.jersey_number ?? "-"} {p.full_name.split(" ").slice(-1)[0]}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => setReceiverOpen(true)}
              className={cn(
                "flex h-11 w-full items-center gap-2 rounded-md border px-2 text-left text-xs transition",
                receiverPlayer
                  ? "bg-primary/10 hover:bg-primary/15"
                  : "bg-background hover:bg-muted/50",
              )}
            >
              {receiverPlayer ? (
                <>
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-background text-xs font-bold tabular-nums">
                    {receiverPlayer.jersey_number ?? "?"}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col leading-tight">
                    <span className="truncate text-sm font-medium">{receiverPlayer.full_name}</span>
                    <span className="truncate text-[10px] uppercase text-muted-foreground">
                      {receiverPlayer.primary_position ?? "—"} · Tap to change
                    </span>
                  </span>
                </>
              ) : (
                <>
                  <UserCircle2 className="h-5 w-5 text-muted-foreground" />
                  <span className="flex-1 text-muted-foreground">
                    Pick another teammate
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </>
              )}
            </button>
            <ReceiverPickerDialog
              open={receiverOpen}
              onOpenChange={setReceiverOpen}
              squad={squad}
              roster={roster}
              formationKey={formationKey}
              excludePlayerId={pending.playerId}
              selectedId={pending.relatedPlayerId}
              onSelect={(id) => onChange({ relatedPlayerId: id })}
            />
          </div>
        )}

        {isConceded && (
          <div className="mt-3 space-y-3">
            <div className="rounded-md border border-red-500/30 bg-red-500/5 px-2 py-1.5 text-[11px] text-muted-foreground">
              Tagged from our side: mark where the danger started, where the finish came from, and
              why it happened. Players below are context only — they do not affect their own stats.
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">How it started *</label>
              <div className="grid grid-cols-2 gap-1">
                {CONCESSION_CAUSES.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    title={c.description}
                    onClick={() => patchMeta({ cause: c.key as ConcessionCause })}
                    className={cn(
                      "rounded-md border px-2 py-1 text-left text-[11px] transition",
                      meta.cause === c.key ? "border-transparent" : "bg-muted hover:bg-muted/70",
                    )}
                    style={
                      meta.cause === c.key
                        ? { backgroundColor: `${c.color}33`, borderColor: `${c.color}88` }
                        : undefined
                    }
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium">Where it broke down</span>
              <select
                value={channelValue}
                onChange={(e) => patchMeta({ channel: e.target.value || null })}
                className="h-8 rounded-md border bg-background px-2 text-xs"
              >
                <option value="">— (pick origin on pitch)</option>
                {CHANNELS.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                    {derivedChannel === c.key ? " (from origin)" : ""}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-1 gap-2">
              {playerSelect("Lost the ball", meta.lostById, (id) => patchMeta({ lostById: id }))}
              {playerSelect("Last defender", meta.lastDefenderId, (id) =>
                patchMeta({ lastDefenderId: id }),
              )}
              {playerSelect("Goalkeeper", meta.goalkeeperId, (id) =>
                patchMeta({ goalkeeperId: id }),
              )}
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase text-muted-foreground">Notes</span>
              <textarea
                rows={2}
                value={meta.note ?? ""}
                onChange={(e) => patchMeta({ note: e.target.value || null })}
                placeholder="What we should fix next time…"
                className="rounded-md border bg-background px-2 py-1 text-xs"
              />
            </label>
          </div>
        )}

        {isSave && (
          <div className="mt-3 space-y-2">
            {!pending.saveShotOriginConfirmed && (
              <Button size="sm" variant="outline" className="w-full" onClick={() => onChange({
                saveShotOriginConfirmed: true,
                xStart: null, yStart: null,
                xEnd: pending.xStart ?? null, yEnd: pending.yStart ?? null,
              })}>Tag shot origin and save location</Button>
            )}
            {pending.saveShotOriginConfirmed && (
              <div className="grid grid-cols-2 gap-2">
                {pending.eventType !== "penalty_save" && (
                  <Button size="sm" variant="outline" onClick={() => onChange({ xStart: null, yStart: null })}>
                    Shot origin {pending.xStart != null ? "✓" : "—"}
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => onChange({ xEnd: null, yEnd: null })}>
                  Save location {pending.xEnd != null ? "✓" : "—"}
                </Button>
              </div>
            )}
            <label className="flex flex-col gap-1 text-xs">Shooter body part
              <select aria-label="Shooter body part" className="h-8 rounded-md border bg-background px-2" value={pending.bodyPart ?? ""} onChange={(e) => onChange({ bodyPart: e.target.value || null })}>
                <option value="">Unknown</option>
                {BODY_PART_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs">Shot context
              <select aria-label="Shot context" className="h-8 rounded-md border bg-background px-2" value={pending.eventType === "penalty_save" ? "penalty" : pending.setPiece ?? ""} disabled={pending.eventType === "penalty_save"} onChange={(e) => onChange({ setPiece: e.target.value || null })}>
                <option value="">Unknown</option>
                {SET_PIECE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          </div>
        )}
        {(isConceded || isSave) && (
          <div className="mt-3 max-w-xs">
            <GoalPlacementPicker
              label={isConceded ? "Where the goal went in" : "Where the saved shot was going"}
              value={pending.goalPlacement}
              onChange={(v) => onChange({ goalPlacement: v })}
            />
          </div>
        )}

        {needsNotes && !isConceded && (
          <label className="mt-3 flex flex-col gap-1">
            <span className="text-[10px] uppercase text-muted-foreground">Notes *</span>
            <textarea
              rows={2}
              value={noteValue}
              onChange={(e) => onChange({ note: e.target.value })}
              placeholder="Required context for this event…"
              className="rounded-md border bg-background px-2 py-1 text-xs"
            />
          </label>
        )}

        {def.supportsSequence && (
          <p className="mt-2 text-[10px] uppercase text-muted-foreground">
            Sequence event — keeps the current possession sequence open.
          </p>
        )}

        <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-muted-foreground">
          {def.needsStart && (
            <div className="rounded border px-2 py-1">
              <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-red-500 align-middle" />
              {isSave && pending.saveShotOriginConfirmed ? "Shot origin" : isConceded ? "Origin" : "Start"}:{" "}
              {pending.xStart != null ? `${pending.xStart}, ${pending.yStart}` : "—"}
            </div>
          )}
          {def.needsEnd && (
            <div className="rounded border px-2 py-1">
              <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-yellow-400 align-middle" />
              {isSave ? "Save location" : isConceded ? "Shot" : "End"}:{" "}
              {pending.xEnd != null ? `${pending.xEnd}, ${pending.yEnd}` : "—"}
            </div>
          )}
        </div>
      </div>

      {(warnings.length > 0 || (!canSave && shownIssues.length > 0)) && (
        <div className="shrink-0 space-y-0.5 border-t bg-muted/40 px-3 py-1.5 text-[11px]">
          {shownIssues.map((i) => (
            <div
              key={`${i.field}-${i.level}`}
              className={i.level === "blocking" ? "text-muted-foreground" : "text-amber-600"}
            >
              {i.level === "blocking" ? "Still needed: " : "Warning: "}
              {i.message}
            </div>
          ))}
        </div>
      )}

      {/* Fixed within the rail so save actions remain visible without scrolling. */}
      <div className="flex shrink-0 items-center gap-2 border-t bg-background/95 p-2 backdrop-blur">
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" onClick={onSave} disabled={!canSave || saving} className="flex-1">
          {saving ? "Saving…" : "Save (Enter)"}
        </Button>
      </div>
    </div>
  );
}

/**
 * Pre-selected result when a tag starts. Events configured with
 * "tagger must choose a result" start empty so the tagger makes the call;
 * everything else keeps its first configured value (or `neutral`).
 */
export function defaultOutcome(eventType: string): MatchOutcome | undefined {
  const def = EVENT_DEF_MAP[eventType];
  if (!def) return "neutral";
  if (def.outcomeRequired && def.outcomes.length > 1) return undefined;
  return def.outcomes[0] ?? "neutral";
}
