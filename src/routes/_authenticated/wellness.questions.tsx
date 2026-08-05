import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, ArrowDown, ArrowUp, ListChecks, Pencil, Plus, Trash2 } from "lucide-react";
import { WELLNESS_LABELS } from "@/components/wellness/wellness-labels";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";
import {
  createQuestion,
  deleteQuestion,
  getWellnessWindow,
  listQuestions,
  reorderQuestions,
  setWellnessWindow,
  toggleQuestion,
  updateQuestion,
  type WellnessQuestion,
  type WellnessQuestionType,
} from "@/lib/wellness.functions";
import { guardRoute } from "@/lib/module-guard";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_authenticated/wellness/questions")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      module: "wellness",
      permission: "wellness.manage",
    }),
  component: WellnessQuestionsPage,
});

const QUESTION_TYPES: WellnessQuestionType[] = ["scale", "numeric", "text", "boolean"];

const questionSchema = z
  .object({
    key: z
      .string()
      .trim()
      .min(1, "Key required")
      .max(64)
      .regex(/^[a-z0-9_]+$/i, "Use letters, digits and underscores"),
    label: z.string().trim().min(1, "Label required").max(200),
    description: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional()
      .transform((v) => v ?? null),
    question_type: z.enum(["scale", "numeric", "text", "boolean"]),
    scale_min: z.coerce.number().int().min(0).max(10),
    scale_max: z.coerce.number().int().min(1).max(10),
    weight: z.coerce.number().min(0).max(10),
    invert: z.boolean(),
    sort_order: z.coerce.number().int().min(0).max(9999),
  })
  .refine((v) => v.scale_max > v.scale_min, {
    message: "Max must be greater than min",
    path: ["scale_max"],
  });

type QuestionForm = z.input<typeof questionSchema>;
type QuestionValues = z.output<typeof questionSchema>;

function WellnessQuestionsPage() {
  const qc = useQueryClient();
  const { me, hasPermission } = usePermissions();
  const canManage = hasPermission("wellness.manage");
  const [editing, setEditing] = useState<WellnessQuestion | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<WellnessQuestion | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: qk.wellness.questions,
    queryFn: () => listQuestions({ data: { includeInactive: true } }),
    enabled: !!me,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: qk.wellness.all });

  const toggle = useMutation({
    mutationFn: (v: { id: string; is_active: boolean }) => toggleQuestion({ data: v }),
    onSuccess: () => {
      invalidate();
      toast.success("Updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const reorder = useMutation({
    mutationFn: (order: Array<{ id: string; sort_order: number }>) =>
      reorderQuestions({ data: { order } }),
    onSuccess: () => {
      invalidate();
      toast.success("Reordered");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: (id: string) => deleteQuestion({ data: { id } }),
    onSuccess: () => {
      invalidate();
      toast.success("Question deleted");
      setDeleting(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = data ?? [];

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    [next[idx], next[target]] = [next[target], next[idx]];
    reorder.mutate(next.map((r, i) => ({ id: r.id, sort_order: (i + 1) * 10 })));
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Performance"
        title="Wellness questions"
        description="Configure the daily wellness form."
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setCreating(true)}>
              <Plus className="mr-1.5 h-4 w-4" /> New question
            </Button>
          ) : null
        }
      />

      <WindowSettingsCard canManage={canManage} />

      {isLoading ? (
        <LoadingRows rows={5} />
      ) : error ? (
        <ErrorState message={(error as Error).message} reset={() => refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="No questions"
          description="Add your first wellness question to build the form."
          action={
            canManage ? (
              <Button size="sm" onClick={() => setCreating(true)}>
                <Plus className="mr-1.5 h-4 w-4" /> New question
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="rounded-lg border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-24">Order</TableHead>
                <TableHead>Key</TableHead>
                <TableHead>Label</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Range</TableHead>
                <TableHead>Weight</TableHead>
                <TableHead>Active</TableHead>
                {canManage && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((q, i) => (
                <TableRow key={q.id}>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        disabled={!canManage || i === 0}
                        onClick={() => move(i, -1)}
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        disabled={!canManage || i === rows.length - 1}
                        onClick={() => move(i, 1)}
                      >
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{q.key}</TableCell>
                  <TableCell className="font-medium">{q.label}</TableCell>
                  <TableCell>
                    <Badge variant="secondary" className="capitalize">
                      {q.question_type}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <span>
                        {q.question_type === "scale" ? `${q.scale_min}–${q.scale_max}` : "—"}
                      </span>
                      {q.question_type === "scale" && (
                        <Badge
                          variant={q.invert ? "destructive" : "secondary"}
                          className="text-[10px]"
                        >
                          invert: {q.invert ? "on" : "off"}
                        </Badge>
                      )}
                      {q.question_type === "scale" && q.invert && WELLNESS_LABELS[q.key] && (
                        <span
                          className="inline-flex items-center gap-1 text-amber-600"
                          title="Labels for this question already treat higher values as better. Invert should be OFF — turning it ON will score the best answers as 0."
                        >
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span className="text-[11px]">check direction</span>
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm">{q.weight}</TableCell>
                  <TableCell>
                    <Switch
                      checked={q.is_active}
                      disabled={!canManage}
                      onCheckedChange={(v) => toggle.mutate({ id: q.id, is_active: v })}
                    />
                  </TableCell>
                  {canManage && (
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button size="icon" variant="ghost" onClick={() => setEditing(q)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setDeleting(q)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <QuestionDialog
        open={creating}
        onOpenChange={setCreating}
        title="New question"
        defaultValues={{
          key: "",
          label: "",
          description: "",
          question_type: "scale",
          scale_min: 1,
          scale_max: 5,
          weight: 1,
          invert: false,
          sort_order: (rows.length + 1) * 10,
        }}
        onSubmit={async (v) => {
          await createQuestion({ data: v });
          invalidate();
          toast.success("Question created");
          setCreating(false);
        }}
      />

      <QuestionDialog
        open={!!editing}
        onOpenChange={(v) => !v && setEditing(null)}
        title="Edit question"
        defaultValues={
          editing
            ? {
                key: editing.key,
                label: editing.label,
                description: editing.description ?? "",
                question_type: editing.question_type,
                scale_min: editing.scale_min,
                scale_max: editing.scale_max,
                weight: editing.weight,
                invert: editing.invert,
                sort_order: editing.sort_order,
              }
            : undefined
        }
        onSubmit={async (v) => {
          if (!editing) return;
          await updateQuestion({ data: { ...v, id: editing.id } });
          invalidate();
          toast.success("Question updated");
          setEditing(null);
        }}
      />

      <AlertDialog open={!!deleting} onOpenChange={(v) => !v && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete question?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting ? (
                <>
                  This will permanently delete <b>{deleting.label}</b>. Questions that already have
                  submissions cannot be deleted — deactivate them instead.
                </>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                if (deleting) del.mutate(deleting.id);
              }}
              disabled={del.isPending}
            >
              {del.isPending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function QuestionDialog({
  open,
  onOpenChange,
  title,
  defaultValues,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  defaultValues?: QuestionForm;
  onSubmit: (v: QuestionValues) => Promise<void>;
}) {
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<QuestionForm, unknown, QuestionValues>({
    resolver: zodResolver(questionSchema),
    defaultValues,
  });

  useEffect(() => {
    if (defaultValues && open) reset(defaultValues);
  }, [defaultValues, open, reset]);

  const type = watch("question_type");
  const invert = watch("invert");
  const keyValue = watch("key");
  const directionWarning = type === "scale" && invert && !!WELLNESS_LABELS[keyValue ?? ""];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={handleSubmit(async (v) => {
            try {
              await onSubmit(v);
            } catch (e) {
              toast.error((e as Error).message);
            }
          })}
          className="flex flex-col gap-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <Field label="Key" error={errors.key?.message}>
              <Input placeholder="sleep_quality" {...register("key")} />
            </Field>
            <Field label="Type">
              <Select
                value={type}
                onValueChange={(v) => setValue("question_type", v as WellnessQuestionType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {QUESTION_TYPES.map((t) => (
                    <SelectItem key={t} value={t} className="capitalize">
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <div className="col-span-2">
              <Field label="Label" error={errors.label?.message}>
                <Input {...register("label")} />
              </Field>
            </div>
            <div className="col-span-2">
              <Field label="Description">
                <Textarea rows={2} {...register("description")} />
              </Field>
            </div>
            <Field label="Scale min" error={errors.scale_min?.message}>
              <Input type="number" {...register("scale_min")} disabled={type !== "scale"} />
            </Field>
            <Field label="Scale max" error={errors.scale_max?.message}>
              <Input type="number" {...register("scale_max")} disabled={type !== "scale"} />
            </Field>
            <Field label="Weight" error={errors.weight?.message}>
              <Input type="number" step="0.1" {...register("weight")} />
            </Field>
            <Field label="Sort order" error={errors.sort_order?.message}>
              <Input type="number" {...register("sort_order")} />
            </Field>
            <div className="col-span-2 flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <Switch
                  checked={!!invert}
                  onCheckedChange={(v) => setValue("invert", v)}
                  disabled={type !== "scale"}
                />
                <Label className="text-sm">Invert (higher raw = worse)</Label>
              </div>
              {directionWarning && (
                <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-700">
                  <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                  <span>
                    Labels for <span className="font-mono">{keyValue}</span> already treat the
                    highest value as the best answer. Leave invert <strong>off</strong> — turning it
                    on will score the best answers as 0.
                  </span>
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

function WindowSettingsCard({ canManage }: { canManage: boolean }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: qk.wellness.window,
    queryFn: () => getWellnessWindow(),
  });
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const tz = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC";

  useEffect(() => {
    if (data) {
      setStart(data.start_time);
      setEnd(data.end_time);
    }
  }, [data]);

  const save = useMutation({
    mutationFn: () =>
      setWellnessWindow({
        data: {
          start_time: start,
          end_time: end,
          timezone: tz,
          reminder_interval_minutes: data?.reminder_interval_minutes ?? 10,
          max_reminders_per_day: data?.max_reminders_per_day ?? 0,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.wellness.window });
      toast.success("Submission window saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const invalid = !!start && !!end && end <= start;

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Submission window</h3>
          <p className="text-xs text-muted-foreground">
            Player wellness form is only editable inside this window.
          </p>
        </div>
        <span className="text-xs text-muted-foreground">Timezone: {tz}</span>
      </div>
      {isLoading ? (
        <LoadingRows rows={1} />
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <Label htmlFor="win-start" className="text-xs">
              Start time
            </Label>
            <Input
              id="win-start"
              type="time"
              className="w-32"
              value={start}
              disabled={!canManage}
              onChange={(e) => setStart(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="win-end" className="text-xs">
              End time
            </Label>
            <Input
              id="win-end"
              type="time"
              className="w-32"
              value={end}
              disabled={!canManage}
              onChange={(e) => setEnd(e.target.value)}
            />
          </div>
          {canManage && (
            <Button
              size="sm"
              onClick={() => save.mutate()}
              disabled={save.isPending || invalid || !start || !end}
            >
              {save.isPending ? "Saving…" : "Save window"}
            </Button>
          )}
          {invalid && (
            <p className="text-xs text-destructive">End time must be greater than start time.</p>
          )}
        </div>
      )}
    </div>
  );
}
