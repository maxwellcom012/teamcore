import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Plus,
  ClipboardList,
  AlertTriangle,
  Download,
  Play,
  ChevronRight,
  Trash2,
} from "lucide-react";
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

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";
import {
  createAssignments,
  createCustomAssignment,
  deleteAssignment,
  getRecommendedExercises,
  getRecommendedPrograms,
  listAssignments,
  listExercises,
  listPrograms,
  type CorrectiveAssignmentListItem,
  type CorrectiveExercise,
  type RecommendedExercise,
  type RecommendedProgram,
} from "@/lib/corrective.functions";
import { listPlayers } from "@/lib/players.functions";
import { listInjuries } from "@/lib/injuries.functions";
import { downloadXlsx } from "@/lib/xlsx-export";
import {
  BODY_AREAS,
  CATEGORIES,
  REHAB_PHASES,
  videoThumbnail,
  type RehabPhase,
} from "@/lib/corrective.taxonomy";

export const Route = createFileRoute("/_authenticated/corrective-programs/assignments/")({
  component: AssignmentsPage,
});

const STATUS_FILTERS = ["all", "pending", "in_progress", "completed", "cancelled"] as const;

function AssignmentsPage() {
  const qc = useQueryClient();
  const { hasPermission, hasAnyPermission } = usePermissions();
  const canManage = hasPermission("corrective.manage");
  const canExport = hasAnyPermission(["corrective.export", "corrective.manage"]);
  const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]>("all");
  const [wizardOpen, setWizardOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkReason, setBulkReason] = useState("");


  const q = useQuery({
    queryKey: qk.corrective.assignments({ status }),
    queryFn: () => listAssignments({ data: { status: status === "all" ? undefined : status } }),
  });

  const rows = q.data ?? [];
  const overdue = rows.filter((r) => r.is_overdue);
  const active = rows.filter((r) => r.status === "pending" || r.status === "in_progress");

  const invalidate = () => qc.invalidateQueries({ queryKey: qk.corrective.all });

  const selectedSet = new Set(selected);
  const allSelected = rows.length > 0 && selected.length === rows.length;
  const toggleRow = (id: string, on: boolean) =>
    setSelected((prev) => (on ? [...new Set([...prev, id])] : prev.filter((x) => x !== id)));
  const toggleAll = (on: boolean) => setSelected(on ? rows.map((r) => r.id) : []);

  const bulkDelete = useMutation({
    mutationFn: async () => {
      const reason = bulkReason.trim() || null;
      let ok = 0;
      const failed: string[] = [];
      for (const id of selected) {
        try {
          await deleteAssignment({ data: { id, reason } });
          ok += 1;
        } catch (e) {
          failed.push((e as Error).message);
        }
      }
      return { ok, failed };
    },
    onSuccess: ({ ok, failed }) => {
      invalidate();
      setSelected([]);
      setBulkReason("");
      setBulkDeleteOpen(false);
      if (ok > 0) toast.success(`${ok} assignment${ok > 1 ? "s" : ""} deleted — players notified`);
      if (failed.length > 0) toast.error(`${failed.length} could not be deleted: ${failed[0]}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });


  const handleExport = () => {
    const groupBy = (status: string) => rows.filter((r) => r.status === status);
    const map = (r: CorrectiveAssignmentListItem) => ({
      Player: r.player_name,
      Program: r.program_name,
      "Start date": r.start_date,
      "End date": r.end_date ?? "",
      Status: r.status,
      "Completion %": r.completion_pct,
      Overdue: r.is_overdue ? "yes" : "no",
    });
    downloadXlsx(`corrective-assignments_${new Date().toISOString().slice(0, 10)}`, [
      { name: "All", rows: rows.map(map), colWidths: [24, 24, 12, 12, 12, 12, 10] },
      { name: "Active", rows: [...groupBy("pending"), ...groupBy("in_progress")].map(map) },
      { name: "Completed", rows: groupBy("completed").map(map) },
      { name: "Cancelled", rows: groupBy("cancelled").map(map) },
      { name: "Overdue", rows: overdue.map(map) },
    ]);
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Rehab"
        title="Assignments"
        description="Program assignments across the squad. Monitor progress and act on overdue work."
        actions={
          <div className="flex gap-2">
            {canExport && rows.length > 0 && (
              <Button size="sm" variant="outline" onClick={handleExport}>
                <Download className="mr-1.5 h-4 w-4" /> Export Excel
              </Button>
            )}
            {canManage && (
              <Button size="sm" onClick={() => setWizardOpen(true)}>
                <Plus className="mr-1.5 h-4 w-4" /> New assignment
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KPI label="Active" value={active.length} />
        <KPI label="Overdue" value={overdue.length} tone={overdue.length > 0 ? "red" : undefined} />
        <KPI label="Completed" value={rows.filter((r) => r.status === "completed").length} />
        <KPI label="Cancelled" value={rows.filter((r) => r.status === "cancelled").length} />
      </div>

      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">Filter:</span>
        <div className="flex rounded-md border border-border p-0.5">
          {STATUS_FILTERS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatus(s)}
              className={`rounded-sm px-2.5 py-1 text-xs capitalize transition ${
                status === s
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {s.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>

      {q.isLoading ? (
        <LoadingRows rows={6} />
      ) : q.error ? (
        <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No assignments"
          description="Create your first assignment via the New assignment button."
        />
      ) : (
        <div className="rounded-lg border border-border bg-card">
          {canManage && selected.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-accent/40 px-3 py-2">
              <span className="text-xs font-medium">
                {selected.length} selected
                <button
                  type="button"
                  className="ml-2 text-muted-foreground underline"
                  onClick={() => setSelected([])}
                >
                  Clear
                </button>
              </span>
              <Button size="sm" variant="destructive" onClick={() => setBulkDeleteOpen(true)}>
                <Trash2 className="mr-1.5 h-4 w-4" /> Delete selected
              </Button>
            </div>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                {canManage && (
                  <TableHead className="w-8">
                    <Checkbox
                      checked={allSelected}
                      onCheckedChange={(v) => toggleAll(v === true)}
                      aria-label="Select all assignments"
                    />
                  </TableHead>
                )}
                <TableHead>Player</TableHead>
                <TableHead>Program</TableHead>
                <TableHead>Start</TableHead>
                <TableHead>End</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Completion</TableHead>
                <TableHead className="w-8" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <AssignmentRow
                  key={r.id}
                  row={r}
                  selectable={canManage}
                  selected={selectedSet.has(r.id)}
                  onSelectedChange={(on) => toggleRow(r.id, on)}
                />
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {canManage && (
        <AssignmentWizard
          open={wizardOpen}
          onOpenChange={setWizardOpen}
          onCreated={() => {
            invalidate();
            setWizardOpen(false);
          }}
        />
      )}

      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {selected.length} assignment{selected.length > 1 ? "s" : ""} permanently?
            </AlertDialogTitle>
            <AlertDialogDescription>
              They are removed completely (not archived), with all their progress. Each affected
              player gets an in-app and push notification.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="bulk-delete-reason">Reason (optional, shown to the players)</Label>
            <Textarea
              id="bulk-delete-reason"
              rows={2}
              value={bulkReason}
              onChange={(e) => setBulkReason(e.target.value)}
              placeholder="e.g. Created by mistake"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkDelete.isPending}>Keep them</AlertDialogCancel>
            <AlertDialogAction
              disabled={bulkDelete.isPending}
              onClick={(e) => {
                e.preventDefault();
                bulkDelete.mutate();
              }}
            >
              {bulkDelete.isPending ? "Deleting…" : "Delete permanently"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function AssignmentRow({
  row,
  selectable,
  selected,
  onSelectedChange,
}: {
  row: CorrectiveAssignmentListItem;
  selectable?: boolean;
  selected?: boolean;
  onSelectedChange?: (on: boolean) => void;
}) {
  const navigate = useNavigate();
  const openDetail = () =>
    navigate({ to: "/corrective-programs/assignments/$id", params: { id: row.id } });
  return (
    <TableRow
      onClick={openDetail}
      className="cursor-pointer hover:bg-accent/50"
      role="button"
      tabIndex={0}
      data-state={selected ? "selected" : undefined}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openDetail();
        }
      }}
    >
      {selectable && (
        <TableCell onClick={(e) => e.stopPropagation()}>
          <Checkbox
            checked={!!selected}
            onCheckedChange={(v) => onSelectedChange?.(v === true)}
            aria-label={`Select assignment for ${row.player_name}`}
          />
        </TableCell>
      )}
      <TableCell onClick={(e) => e.stopPropagation()}>
        <Link to="/players/$id" params={{ id: row.player_id }} className="hover:underline">
          {row.jersey_number != null ? `#${row.jersey_number} ` : ""}
          {row.player_name}
        </Link>
      </TableCell>
      <TableCell className="font-medium">{row.program_name}</TableCell>
      <TableCell className="font-mono text-xs">{row.start_date}</TableCell>
      <TableCell className="font-mono text-xs">
        {row.end_date ?? "—"}
        {row.is_overdue && (
          <Badge className="ml-1 bg-destructive text-destructive-foreground">overdue</Badge>
        )}
      </TableCell>
      <TableCell>
        <Badge variant="outline" className="capitalize">
          {row.status.replace("_", " ")}
        </Badge>
      </TableCell>
      <TableCell className="text-right font-mono">{row.completion_pct.toFixed(0)}%</TableCell>
      <TableCell className="text-muted-foreground">
        <ChevronRight className="h-4 w-4" />
      </TableCell>
    </TableRow>
  );
}

function KPI({ label, value, tone }: { label: string; value: number; tone?: "red" }) {
  const cls = tone === "red" ? "text-destructive" : "text-foreground";
  return (
    <div className="rounded-lg border border-border bg-card px-4 py-3">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className={`mt-1 text-2xl font-semibold ${cls}`}>{value}</div>
    </div>
  );
}

/* --------------- Wizard --------------- */

function AssignmentWizard({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreated: () => void;
}) {
  // Shared across both modes.
  const { isModuleActive } = usePermissions();
  const injuriesActive = isModuleActive("injuries");
  const [mode, setMode] = useState<"program" | "custom">("program");
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);
  const [injuryId, setInjuryId] = useState<string>("__none");
  const [start, setStart] = useState(new Date().toISOString().slice(0, 10));
  const [end, setEnd] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState<string[] | null>(null);

  // Program mode
  const [programId, setProgramId] = useState<string>("");

  // Custom mode
  const [selectedExercises, setSelectedExercises] = useState<Record<string, { day: number }>>({});
  const [phase, setPhase] = useState<RehabPhase | "any">("any");
  const [saveAsProgram, setSaveAsProgram] = useState(false);
  const [customProgramName, setCustomProgramName] = useState("");
  const [exQuery, setExQuery] = useState("");
  const [exBodyArea, setExBodyArea] = useState<string>("all");
  const [exCategory, setExCategory] = useState<string>("all");

  const playersQ = useQuery({
    queryKey: qk.players.list({}),
    queryFn: () => listPlayers({ data: { pageSize: 100 } }),
    enabled: open,
  });
  const programsQ = useQuery({
    queryKey: qk.corrective.programs({ includeArchived: false, excludeCustom: true }),
    queryFn: () => listPrograms({ data: { includeArchived: false, excludeCustom: true } }),
    enabled: open,
  });
  const injuriesQ = useQuery({
    queryKey: qk.injuries.list({ status: "open" }),
    queryFn: () => listInjuries({ data: { status: "active" } }),
    enabled: open && injuriesActive,
  });
  const exercisesQ = useQuery({
    queryKey: qk.corrective.exercises({ includeArchived: false }),
    queryFn: () => listExercises({ data: { includeArchived: false } }),
    enabled: open && mode === "custom",
  });

  const injuryChosen = injuryId !== "__none" ? injuryId : null;

  const recommendationsQ = useQuery({
    queryKey: qk.corrective.recommendations(injuryChosen ?? ""),
    queryFn: () => getRecommendedPrograms({ data: { injuryId: injuryChosen! } }),
    enabled: open && mode === "program" && !!injuryChosen,
  });

  const exerciseRecsQ = useQuery({
    queryKey: qk.corrective.exerciseRecommendations(
      injuryChosen ?? "",
      phase === "any" ? undefined : phase,
    ),
    queryFn: () =>
      getRecommendedExercises({
        data: { injuryId: injuryChosen!, phase: phase === "any" ? null : phase },
      }),
    enabled: open && mode === "custom" && !!injuryChosen,
  });

  // Auto-preselect recommended exercises when they arrive (staff can override).
  useEffect(() => {
    if (mode !== "custom" || !injuryChosen || !exerciseRecsQ.data) return;
    setSelectedExercises((prev) => {
      const next = { ...prev };
      for (const r of exerciseRecsQ.data ?? []) {
        if (!next[r.exercise_id]) next[r.exercise_id] = { day: 1 };
      }
      return next;
    });
  }, [mode, injuryChosen, exerciseRecsQ.data]);

  function resetAll() {
    setSelectedPlayerIds([]);
    setInjuryId("__none");
    setProgramId("");
    setSelectedExercises({});
    setPhase("any");
    setSaveAsProgram(false);
    setCustomProgramName("");
    setExQuery("");
    setExBodyArea("all");
    setExCategory("all");
    setNotes("");
    setEnd("");
    setConfirmDuplicate(false);
    setDuplicateWarning(null);
  }

  const handleSuccess = () => {
    toast.success(`Assigned to ${selectedPlayerIds.length} player(s)`);
    resetAll();
    onCreated();
  };
  const handleError = (e: Error) => {
    if (e.message.startsWith("duplicate_active_assignment:")) {
      const ids = e.message.split(":")[1].split(",");
      const names = (playersQ.data?.rows ?? [])
        .filter((p) => ids.includes(p.id))
        .map((p) => p.full_name ?? `${p.first_name} ${p.last_name}`);
      setDuplicateWarning(names.length ? names : ids);
    } else {
      toast.error(e.message);
    }
  };

  const createProgramAssignment = useMutation({
    mutationFn: () =>
      createAssignments({
        data: {
          program_id: programId,
          player_ids: selectedPlayerIds,
          start_date: start,
          end_date: end || null,
          injury_id: injuryChosen,
          season_id: null,
          notes: notes.trim() || null,
          confirm_duplicate: confirmDuplicate,
        },
      }),
    onSuccess: handleSuccess,
    onError: handleError,
  });

  const createCustom = useMutation({
    mutationFn: () =>
      createCustomAssignment({
        data: {
          player_ids: selectedPlayerIds,
          exercises: Object.entries(selectedExercises).map(([exercise_id, v]) => ({
            exercise_id,
            day: v.day,
          })),
          start_date: start,
          end_date: end || null,
          injury_id: injuryChosen,
          season_id: null,
          notes: notes.trim() || null,
          save_as_program: saveAsProgram,
          program_name: customProgramName.trim() || null,
          confirm_duplicate: confirmDuplicate,
        },
      }),
    onSuccess: handleSuccess,
    onError: handleError,
  });

  function togglePlayer(id: string) {
    setSelectedPlayerIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function toggleExercise(id: string) {
    setSelectedExercises((prev) => {
      const next = { ...prev };
      if (next[id]) delete next[id];
      else next[id] = { day: 1 };
      return next;
    });
  }

  function setExerciseDay(id: string, day: number) {
    setSelectedExercises((prev) => ({ ...prev, [id]: { day: Math.max(1, day || 1) } }));
  }

  const filteredExercises = useMemo(() => {
    const list = exercisesQ.data ?? [];
    const qStr = exQuery.trim().toLowerCase();
    return list.filter((e) => {
      if (exBodyArea !== "all" && e.body_area !== exBodyArea) return false;
      if (exCategory !== "all" && e.category !== exCategory) return false;
      if (qStr && !`${e.name} ${e.description ?? ""}`.toLowerCase().includes(qStr)) return false;
      return true;
    });
  }, [exercisesQ.data, exQuery, exBodyArea, exCategory]);

  const groupedByCategory = useMemo(() => {
    const recIds = new Set((exerciseRecsQ.data ?? []).map((r) => r.exercise_id));
    const recs = filteredExercises.filter((e) => recIds.has(e.id));
    const rest = filteredExercises.filter((e) => !recIds.has(e.id));
    const groups: Array<{
      key: string;
      label: string;
      items: CorrectiveExercise[];
      isRecommended?: boolean;
    }> = [];
    if (injuryChosen && recs.length > 0) {
      groups.push({ key: "__recommended", label: "Recommended", items: recs, isRecommended: true });
    }
    const byCat = new Map<string, CorrectiveExercise[]>();
    for (const e of rest) {
      const key = e.category ?? "Uncategorized";
      const arr = byCat.get(key) ?? [];
      arr.push(e);
      byCat.set(key, arr);
    }
    for (const [key, items] of Array.from(byCat.entries()).sort((a, b) =>
      a[0].localeCompare(b[0]),
    )) {
      groups.push({ key, label: key, items });
    }
    return groups;
  }, [filteredExercises, exerciseRecsQ.data, injuryChosen]);

  const recReasonById = useMemo(() => {
    const m = new Map<string, RecommendedExercise>();
    for (const r of exerciseRecsQ.data ?? []) m.set(r.exercise_id, r);
    return m;
  }, [exerciseRecsQ.data]);

  const selectedCount = Object.keys(selectedExercises).length;

  const customDisabled =
    !customProgramName.trim() ||
    !selectedPlayerIds.length ||
    selectedCount === 0 ||
    createCustom.isPending;
  const programDisabled =
    !programId || selectedPlayerIds.length === 0 || createProgramAssignment.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-[calc(100vw-2rem)] max-w-3xl flex-col gap-0 p-0 sm:w-full">
        <DialogHeader className="shrink-0 border-b border-border/60 px-6 pt-6 pb-4">
          <DialogTitle>New corrective assignment</DialogTitle>
          <DialogDescription>
            All recommendations are advisory — medical staff choose the final program or exercises.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
          <Tabs value={mode} onValueChange={(v) => setMode(v as "program" | "custom")}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="program">Assign existing program</TabsTrigger>
              <TabsTrigger value="custom">Build custom assignment</TabsTrigger>
            </TabsList>

            {/* Shared header (injury + dates + notes) */}
            <div className="mt-4 grid grid-cols-2 gap-3">
              {injuriesActive && (
                <div className="col-span-2">
                  <Label>Link to injury (optional)</Label>
                  <Select
                    value={injuryId}
                    onValueChange={(v) => {
                      setInjuryId(v);
                      setConfirmDuplicate(false);
                      setDuplicateWarning(null);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select injury…" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none">— none —</SelectItem>
                      {(injuriesQ.data ?? []).map((i) => (
                        <SelectItem key={i.id} value={i.id}>
                          {i.player_name} · {i.injury_type} ({i.severity})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div>
                <Label>Start date</Label>
                <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
              </div>
              <div>
                <Label>End date</Label>
                <Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
              </div>
              <div className="col-span-2">
                <Label>Notes</Label>
                <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            </div>

            <TabsContent value="program" className="mt-4">
              <div className="grid gap-4">
                <div>
                  <Label>Program</Label>
                  <Select value={programId} onValueChange={setProgramId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select program…" />
                    </SelectTrigger>
                    <SelectContent>
                      {(programsQ.data ?? []).map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name} ({p.level})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {injuryChosen && (
                  <div>
                    <Label>Recommended programs</Label>
                    {recommendationsQ.isLoading ? (
                      <p className="text-xs text-muted-foreground">Loading recommendations…</p>
                    ) : (recommendationsQ.data ?? []).length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No matching program recommendations.
                      </p>
                    ) : (
                      <ul className="flex flex-col gap-1">
                        {(recommendationsQ.data ?? []).map((r) => (
                          <RecommendationRow
                            key={r.program_id}
                            rec={r}
                            selected={programId === r.program_id}
                            onSelect={() => setProgramId(r.program_id)}
                          />
                        ))}
                      </ul>
                    )}
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Advisory only. Medical staff make the final choice; nothing is auto-assigned.
                    </p>
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="custom" className="mt-4">
              <div className="grid gap-4">
                <div>
                  <Label htmlFor="custom-program-title">
                    Program title <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="custom-program-title"
                    className="mt-1"
                    placeholder="e.g. Hamstring rehab · Week 1"
                    value={customProgramName}
                    onChange={(e) => setCustomProgramName(e.target.value)}
                    maxLength={120}
                    required
                  />
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Shown as the assignment title and used if you save it as a reusable program
                    below.
                  </p>
                </div>

                {injuryChosen && (
                  <div>
                    <Label>Rehab phase (advisory)</Label>
                    <div className="mt-1 inline-flex rounded-md border border-border p-0.5">
                      {(["any", ...REHAB_PHASES] as const).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setPhase(p as RehabPhase | "any")}
                          className={`rounded-sm px-2.5 py-1 text-xs capitalize transition ${
                            phase === p
                              ? "bg-primary text-primary-foreground"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Exercises tagged with the selected phase are boosted in recommendations.
                      Advisory scoring only.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  <Input
                    placeholder="Search exercises…"
                    value={exQuery}
                    onChange={(e) => setExQuery(e.target.value)}
                  />
                  <Select value={exCategory} onValueChange={setExCategory}>
                    <SelectTrigger>
                      <SelectValue placeholder="Category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All categories</SelectItem>
                      {CATEGORIES.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {exercisesQ.isLoading ? (
                  <p className="text-xs text-muted-foreground">Loading exercises…</p>
                ) : filteredExercises.length === 0 ? (
                  <EmptyState
                    icon={ClipboardList}
                    title="No exercises match"
                    description="Adjust filters or search."
                  />
                ) : (
                  <div className="max-h-[420px] space-y-4 overflow-y-auto pr-1">
                    {groupedByCategory.map((group) => {
                      const groupIds = group.items.map((e) => e.id);
                      const allSelected =
                        groupIds.length > 0 && groupIds.every((id) => !!selectedExercises[id]);
                      return (
                        <div key={group.key}>
                          <div className="mb-1 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                {group.label}
                              </h4>
                              {group.isRecommended && (
                                <Badge variant="outline" className="text-[10px]">
                                  advisory
                                </Badge>
                              )}
                            </div>
                            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
                              <Checkbox
                                checked={allSelected}
                                onCheckedChange={(v) => {
                                  setSelectedExercises((prev) => {
                                    const next = { ...prev };
                                    if (v) {
                                      for (const id of groupIds)
                                        if (!next[id]) next[id] = { day: 1 };
                                    } else {
                                      for (const id of groupIds) delete next[id];
                                    }
                                    return next;
                                  });
                                }}
                              />
                              Select all
                            </label>
                          </div>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {group.items.map((ex) => {
                              const sel = selectedExercises[ex.id];
                              const rec = recReasonById.get(ex.id);
                              const thumb =
                                videoThumbnail(ex.video_url) ??
                                ex.media?.find((m) => m.signed_url)?.signed_url ??
                                null;
                              return (
                                <div
                                  key={ex.id}
                                  className={`flex gap-2 rounded-md border p-2 text-sm transition ${
                                    sel ? "border-primary bg-accent/40" : "border-border/60"
                                  }`}
                                >
                                  <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded bg-muted">
                                    {thumb ? (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img
                                        src={thumb}
                                        alt=""
                                        className="h-full w-full object-cover"
                                      />
                                    ) : (
                                      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                                        <Play className="h-4 w-4" />
                                      </div>
                                    )}
                                  </div>
                                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                                    <div className="flex items-start gap-2">
                                      <Checkbox
                                        checked={!!sel}
                                        onCheckedChange={() => toggleExercise(ex.id)}
                                        className="mt-0.5"
                                      />
                                      <div className="min-w-0 flex-1">
                                        <div className="truncate font-medium">{ex.name}</div>
                                        <div className="flex flex-wrap gap-1 pt-0.5">
                                          {ex.category && (
                                            <Badge variant="outline" className="text-[10px]">
                                              {ex.category}
                                            </Badge>
                                          )}
                                          {ex.body_area && (
                                            <Badge variant="outline" className="text-[10px]">
                                              {ex.body_area}
                                            </Badge>
                                          )}
                                          {(ex.tags ?? [])
                                            .filter((t) =>
                                              (REHAB_PHASES as readonly string[]).includes(t),
                                            )
                                            .map((t) => (
                                              <Badge
                                                key={t}
                                                className="bg-primary/15 text-[10px] text-primary"
                                              >
                                                {t}
                                              </Badge>
                                            ))}
                                        </div>
                                        {rec && rec.reasons.length > 0 && (
                                          <div className="pt-0.5 text-[10px] text-muted-foreground">
                                            {rec.reasons.join(" · ")}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                    {sel && (
                                      <div className="flex items-center gap-1.5 pl-6 text-xs">
                                        <span className="text-muted-foreground">Day</span>
                                        <Input
                                          type="number"
                                          min={1}
                                          value={sel.day}
                                          onChange={(e) =>
                                            setExerciseDay(ex.id, Number(e.target.value))
                                          }
                                          className="h-7 w-16"
                                        />
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="rounded-md border border-border/60 p-3">
                  <label className="flex items-start gap-2 text-sm">
                    <Checkbox
                      checked={saveAsProgram}
                      onCheckedChange={(v) => setSaveAsProgram(!!v)}
                      className="mt-0.5"
                    />
                    <span>
                      Also save this selection as a reusable Program
                      <span className="mt-0.5 block text-[11px] text-muted-foreground">
                        Uses the title above so you can assign the same set to other players later.
                      </span>
                    </span>
                  </label>
                </div>
              </div>
            </TabsContent>

            {/* Shared: players + duplicate warning */}
            <div className="mt-4 grid gap-3">
              <div>
                <Label>Players ({selectedPlayerIds.length} selected)</Label>
                <div className="max-h-56 overflow-y-auto rounded-md border border-border/60">
                  {(playersQ.data?.rows ?? []).map((p) => (
                    <label
                      key={p.id}
                      className="flex items-center gap-2 border-b border-border/40 px-3 py-1.5 text-sm last:border-0"
                    >
                      <Checkbox
                        checked={selectedPlayerIds.includes(p.id)}
                        onCheckedChange={() => togglePlayer(p.id)}
                      />
                      <span>
                        {p.jersey_number != null ? `#${p.jersey_number} ` : ""}
                        {p.full_name ?? `${p.first_name} ${p.last_name}`}
                      </span>
                      {p.primary_position && (
                        <span className="ml-auto text-xs text-muted-foreground">
                          {p.primary_position}
                        </span>
                      )}
                    </label>
                  ))}
                </div>
              </div>

              {duplicateWarning && (
                <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3">
                  <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-200">
                    <AlertTriangle className="h-4 w-4" /> Existing active assignment for this injury
                  </div>
                  <p className="text-xs text-amber-900 dark:text-amber-100">
                    {duplicateWarning.join(", ")} already has an active assignment for this injury.
                    Confirm below to create another anyway.
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <Checkbox
                      checked={confirmDuplicate}
                      onCheckedChange={(v) => setConfirmDuplicate(!!v)}
                    />
                    <span className="text-xs">Yes, create additional assignment(s)</span>
                  </div>
                </div>
              )}
            </div>
          </Tabs>
        </div>

        <DialogFooter className="shrink-0 border-t border-border/60 px-6 py-4">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          {mode === "program" ? (
            <Button onClick={() => createProgramAssignment.mutate()} disabled={programDisabled}>
              {createProgramAssignment.isPending
                ? "Creating…"
                : `Assign to ${selectedPlayerIds.length || "…"}`}
            </Button>
          ) : (
            <Button onClick={() => createCustom.mutate()} disabled={customDisabled}>
              {createCustom.isPending
                ? "Creating…"
                : `Assign ${selectedCount} exercise${selectedCount === 1 ? "" : "s"} to ${selectedPlayerIds.length || "…"}`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RecommendationRow({
  rec,
  selected,
  onSelect,
}: {
  rec: RecommendedProgram;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <li
      onClick={onSelect}
      className={`flex cursor-pointer items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm ${
        selected ? "border-primary bg-accent" : "border-border/60 hover:border-primary/40"
      }`}
    >
      <div>
        <div className="font-medium">
          {rec.name}{" "}
          <Badge variant="outline" className="ml-1 capitalize text-[10px]">
            {rec.level}
          </Badge>
        </div>
        <div className="text-xs text-muted-foreground">{rec.reasons.join(" · ")}</div>
      </div>
      <div className="flex flex-col items-end">
        <Badge className="bg-primary text-primary-foreground">score {rec.score}</Badge>
        {rec.historical_success_rate !== null && (
          <span className="mt-1 text-[10px] text-muted-foreground">
            {rec.historical_success_rate}% historical
          </span>
        )}
      </div>
    </li>
  );
}
