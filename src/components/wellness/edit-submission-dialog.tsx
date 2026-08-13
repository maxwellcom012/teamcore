import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LoadingRows } from "@/components/common/loading-state";
import { qk } from "@/lib/query-keys";
import {
  adminUpdateWellnessSubmission,
  listQuestions,
  type WellnessAnswerInput,
} from "@/lib/wellness.functions";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  submissionId: string | null;
  playerName: string;
  date: string;
  /** Existing answers for the submission. */
  answers: Array<{ question_id: string; question_key: string; value: number }>;
};

/** Staff-only editor for a player's already-submitted wellness answers. */
export function EditWellnessSubmissionDialog({
  open,
  onOpenChange,
  submissionId,
  playerName,
  date,
  answers,
}: Props) {
  const qc = useQueryClient();
  const questionsQ = useQuery({
    queryKey: qk.wellness.questions,
    queryFn: () => listQuestions({ data: {} }),
    enabled: open,
  });

  const [values, setValues] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    const init: Record<string, number> = {};
    for (const a of answers) init[a.question_id] = Number(a.value);
    setValues(init);
    setNotes("");
  }, [open, answers]);

  const save = useMutation({
    mutationFn: (payload: { answers: WellnessAnswerInput[]; notes: string | null }) =>
      adminUpdateWellnessSubmission({
        data: { submission_id: submissionId!, answers: payload.answers, notes: payload.notes },
      }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: qk.wellness.all });
      qc.invalidateQueries({ queryKey: qk.analytics.all });
      toast.success(`Answers updated — new score ${res.score ?? "—"}`);
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const questions = (questionsQ.data ?? []).filter(
    (q) => q.is_active || values[q.id] !== undefined,
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit answers — {playerName}</DialogTitle>
          <DialogDescription>
            Check-in for {date}. Saving recalculates the wellness score.
          </DialogDescription>
        </DialogHeader>

        {questionsQ.isLoading ? (
          <LoadingRows rows={4} />
        ) : (
          <div className="flex flex-col gap-3">
            {questions.map((q) => (
              <div key={q.id} className="flex items-center justify-between gap-3">
                <Label htmlFor={`edit-${q.id}`} className="text-sm">
                  {q.label}
                  {q.question_type === "scale" && (
                    <span className="ml-2 text-xs text-muted-foreground">
                      {q.scale_min}–{q.scale_max}
                    </span>
                  )}
                </Label>
                <Input
                  id={`edit-${q.id}`}
                  type="number"
                  className="w-24"
                  min={q.question_type === "scale" ? q.scale_min : undefined}
                  max={q.question_type === "scale" ? q.scale_max : undefined}
                  value={values[q.id] ?? ""}
                  onChange={(e) =>
                    setValues((prev) => ({
                      ...prev,
                      [q.id]: e.target.value === "" ? 0 : Number(e.target.value),
                    }))
                  }
                />
              </div>
            ))}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-notes">Staff note (optional, replaces existing note)</Label>
              <Textarea
                id="edit-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!submissionId || save.isPending}
            onClick={() => {
              const payload: WellnessAnswerInput[] = questions
                .filter((q) => values[q.id] !== undefined)
                .map((q) => ({
                  question_id: q.id,
                  question_key: q.key,
                  value: Number(values[q.id]),
                  note: null,
                }));
              save.mutate({ answers: payload, notes: notes.trim() ? notes.trim() : null });
            }}
          >
            {save.isPending ? "Saving…" : "Save answers"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
