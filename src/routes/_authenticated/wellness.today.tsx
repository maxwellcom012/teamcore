import { useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Clock, HeartPulse, Lock } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { SegmentedScale } from "@/components/wellness/segmented-scale";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";
import {
  getMyTodaySubmission,
  getWellnessWindow,
  listQuestions,
  submitWellness,
  type WellnessAnswerInput,
  type WellnessQuestion,
} from "@/lib/wellness.functions";

export const Route = createFileRoute("/_authenticated/wellness/today")({
  component: WellnessTodayPage,
});

type AnswerValue = number | string | boolean | null;
type AnswerState = { value: AnswerValue; note: string };

function initialState(_q: WellnessQuestion): AnswerState {
  // Every question starts unanswered — all answers are mandatory.
  return { value: null, note: "" };
}

function isAnswered(q: WellnessQuestion, a: AnswerState | undefined): boolean {
  if (!a) return false;
  if (q.question_type === "text") return !!String(a.value ?? "").trim();
  if (q.question_type === "boolean") return typeof a.value === "boolean";
  return a.value !== null && a.value !== undefined && a.value !== "";
}

function WellnessTodayPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { me, player } = usePermissions();
  const canSubmit = !!player;

  const questionsQ = useQuery({
    queryKey: qk.wellness.questions,
    queryFn: () => listQuestions({ data: {} }),
    enabled: !!me,
  });
  const todayQ = useQuery({
    queryKey: qk.wellness.today,
    queryFn: () => getMyTodaySubmission(),
    enabled: !!me && canSubmit,
    retry: false,
  });
  const windowQ = useQuery({
    queryKey: qk.wellness.window,
    queryFn: () => getWellnessWindow(),
    enabled: !!me,
  });

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  const windowState = useMemo<{
    status: "before" | "open" | "after";
    startLabel: string;
    endLabel: string;
  } | null>(() => {
    if (!windowQ.data) return null;
    const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const status: "before" | "open" | "after" =
      hhmm < windowQ.data.start_time ? "before" : hhmm >= windowQ.data.end_time ? "after" : "open";
    return {
      status,
      startLabel: windowQ.data.start_time,
      endLabel: windowQ.data.end_time,
    };
  }, [windowQ.data, now]);
  const windowOpen = windowState?.status === "open";

  const questions = useMemo(
    () => (questionsQ.data ?? []).filter((q) => q.is_active),
    [questionsQ.data],
  );

  const [answers, setAnswers] = useState<Record<string, AnswerState>>({});
  const [notes, setNotes] = useState("");
  const [showErrors, setShowErrors] = useState(false);

  // Initialize answers state when questions load
  useMemo(() => {
    if (!questions.length || Object.keys(answers).length) return;
    const init: Record<string, AnswerState> = {};
    for (const q of questions) init[q.id] = initialState(q);
    setAnswers(init);
  }, [questions, answers]);

  const submit = useMutation({
    mutationFn: (payload: { answers: WellnessAnswerInput[]; notes: string | null }) =>
      submitWellness({ data: payload }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.wellness.all });

      qc.invalidateQueries({ queryKey: qk.srpe.all });
      qc.invalidateQueries({ queryKey: qk.notifications.all });
      qc.invalidateQueries({ queryKey: qk.availability.all });
      qc.invalidateQueries({ queryKey: qk.players.all });
      qc.invalidateQueries({ queryKey: qk.analytics.all });
      toast.success("Wellness submitted");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!canSubmit) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader eyebrow="Performance" title="Today's check-in" />
        <EmptyState
          icon={HeartPulse}
          title="Not a player"
          description="Only players can submit daily wellness."
          action={
            <Button size="sm" onClick={() => navigate({ to: "/wellness" })}>
              Back to wellness
            </Button>
          }
        />
      </div>
    );
  }

  if (questionsQ.isLoading || todayQ.isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader eyebrow="Performance" title="Today's check-in" />
        <LoadingRows rows={6} />
      </div>
    );
  }
  if (questionsQ.error) {
    return (
      <ErrorState
        message={(questionsQ.error as Error).message}
        reset={() => questionsQ.refetch()}
      />
    );
  }

  if (todayQ.data) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader eyebrow="Performance" title="Today's check-in" />
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-card p-8 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/15">
            <CheckCircle2 className="h-6 w-6 text-emerald-600" />
          </div>
          <h3 className="text-lg font-semibold">Submitted for today</h3>
          <p className="text-sm text-muted-foreground">
            Score: <span className="font-semibold text-foreground">{todayQ.data.score ?? "—"}</span>
          </p>
          <Button size="sm" onClick={() => navigate({ to: "/wellness/history" })}>
            View history
          </Button>
        </div>
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader eyebrow="Performance" title="Today's check-in" />
        <EmptyState
          icon={HeartPulse}
          title="No active questions"
          description="Please contact staff to set up wellness questions."
        />
      </div>
    );
  }

  const unanswered = questions.filter((q) => !isAnswered(q, answers[q.id]));

  const onSubmit = () => {
    if (unanswered.length > 0) {
      setShowErrors(true);
      toast.error(
        `Please answer all questions (${unanswered.length} left): ${unanswered
          .map((q) => q.label)
          .join(", ")}`,
      );
      return;
    }
    const payload: WellnessAnswerInput[] = questions.map((q) => {
      const a = answers[q.id];
      let value = 0;
      let note: string | null = a?.note?.trim() ? a.note.trim() : null;
      if (q.question_type === "boolean") value = a?.value ? 1 : 0;
      else if (q.question_type === "text") {
        value = 0;
        note = (a?.value as string)?.trim() || note;
      } else value = Number(a?.value ?? 0);
      return { question_id: q.id, question_key: q.key, value, note };
    });
    submit.mutate({ answers: payload, notes: notes.trim() || null });
  };

  const locked = windowState !== null && !windowOpen;
  const banner =
    windowState?.status === "before" ? (
      <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-700">
        <Clock className="h-4 w-4" />
        Wellness survey opens at {windowState.startLabel}.
      </div>
    ) : windowState?.status === "after" ? (
      <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-700">
        <Lock className="h-4 w-4" />
        Today's wellness survey closed at {windowState.endLabel}.
      </div>
    ) : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Performance"
        title="Today's check-in"
        description={
          windowState
            ? `Submission window: ${windowState.startLabel}–${windowState.endLabel}`
            : "Answer each question honestly. One submission per day."
        }
      />
      {banner}
      <fieldset
        disabled={locked}
        className={`flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 ${locked ? "opacity-70" : ""}`}
      >
        {questions.map((q) => {
          const answered = isAnswered(q, answers[q.id]);
          const invalid = showErrors && !answered;
          return (
            <div
              key={q.id}
              className={`flex flex-col gap-2 border-b border-border pb-4 last:border-0 last:pb-0 ${
                invalid ? "rounded-lg border border-red-500/40 bg-red-500/5 p-3" : ""
              }`}
            >
              <Label className="text-sm font-medium">
                {q.label}
                <span className="ml-1 text-red-500">*</span>
                {q.description && (
                  <span className="ml-2 font-normal text-muted-foreground">{q.description}</span>
                )}
              </Label>
              <QuestionInput
                q={q}
                value={answers[q.id]?.value ?? null}
                onChange={(v) =>
                  setAnswers((prev) => ({
                    ...prev,
                    [q.id]: { ...(prev[q.id] ?? initialState(q)), value: v },
                  }))
                }
              />
              {invalid && <p className="text-xs text-red-600">This answer is required.</p>}
              {q.question_type !== "text" && (
                <Input
                  placeholder="Optional note"
                  className="max-w-md"
                  value={answers[q.id]?.note ?? ""}
                  onChange={(e) =>
                    setAnswers((prev) => ({
                      ...prev,
                      [q.id]: { ...(prev[q.id] ?? initialState(q)), note: e.target.value },
                    }))
                  }
                />
              )}
            </div>
          );
        })}
        <div className="flex flex-col gap-1.5 pt-2">
          <Label htmlFor="notes">Overall notes</Label>
          <Textarea id="notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <div className="flex flex-col items-end gap-2">
          {unanswered.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {unanswered.length} of {questions.length} questions still unanswered — all answers are
              required.
            </p>
          )}
          <Button
            onClick={onSubmit}
            disabled={submit.isPending || locked || unanswered.length > 0}
          >
            {submit.isPending ? "Submitting…" : "Submit"}
          </Button>
        </div>
      </fieldset>
    </div>
  );
}

function QuestionInput({
  q,
  value,
  onChange,
}: {
  q: WellnessQuestion;
  value: AnswerValue;
  onChange: (v: number | string | boolean) => void;
}) {
  if (q.question_type === "boolean") {
    return (
      <div className="flex items-center gap-2">
        <Switch
          checked={value === true}
          onCheckedChange={onChange}
          aria-label={q.label}
        />
        <span className="text-sm text-muted-foreground">
          {value === null ? "Choose Yes or No" : value ? "Yes" : "No"}
        </span>
        {value === null && (
          <Button type="button" size="sm" variant="outline" onClick={() => onChange(false)}>
            No
          </Button>
        )}
      </div>
    );
  }
  if (q.question_type === "text") {
    return (
      <Textarea
        rows={2}
        value={String(value ?? "")}
        onChange={(e) => onChange(e.target.value)}
        className="max-w-xl"
      />
    );
  }
  if (q.question_type === "numeric") {
    return (
      <Input
        type="number"
        placeholder="Enter a value"
        className="max-w-[10rem]"
        value={typeof value === "number" ? value : ""}
        onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
      />
    );
  }
  // scale — segmented control with athlete-friendly labels
  return (
    <SegmentedScale
      questionKey={q.key}
      scaleMin={q.scale_min}
      scaleMax={q.scale_max}
      value={typeof value === "number" ? value : -1}
      onChange={onChange}
    />
  );
}
