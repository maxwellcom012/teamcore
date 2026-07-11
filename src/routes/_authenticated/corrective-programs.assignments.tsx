import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, ClipboardList, AlertTriangle, Download, Play } from "lucide-react";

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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";
import {
  createAssignments,
  createCustomAssignment,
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
import { downloadCsv } from "@/lib/csv";
import { BODY_AREAS, CATEGORIES, REHAB_PHASES, videoThumbnail, type RehabPhase } from "@/lib/corrective.taxonomy";

export const Route = createFileRoute("/_authenticated/corrective-programs/assignments")({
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

  const q = useQuery({
    queryKey: qk.corrective.assignments({ status }),
    queryFn: () => listAssignments({ data: { status: status === "all" ? undefined : status } }),
  });

  const rows = q.data ?? [];
  const overdue = rows.filter((r) => r.is_overdue);
  const active = rows.filter((r) => r.status === "pending" || r.status === "in_progress");

  const invalidate = () => qc.invalidateQueries({ queryKey: qk.corrective.all });

  const csvRows = useMemo(
    () =>
      rows.map((r) => ({
        program: r.program_name,
        player: r.player_name,
        start_date: r.start_date,
        end_date: r.end_date ?? "",
        status: r.status,
        completion_pct: r.completion_pct,
        overdue: r.is_overdue ? "yes" : "no",
      })),
    [rows],
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Rehab"
        title="Assignments"
        description="Program assignments across the squad. Monitor progress and act on overdue work."
        actions={
          <div className="flex gap-2">
            {canExport && rows.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => downloadCsv("corrective-assignments.csv", csvRows)}
              >
                <Download className="mr-1.5 h-4 w-4" /> Export CSV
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
                status === s ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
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
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Player</TableHead>
                <TableHead>Program</TableHead>
                <TableHead>Start</TableHead>
                <TableHead>End</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Completion</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <AssignmentRow key={r.id} row={r} />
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
    </div>
  );
}

function AssignmentRow({ row }: { row: CorrectiveAssignmentListItem }) {
  return (
    <TableRow>
      <TableCell>
        <Link to="/players/$id" params={{ id: row.player_id }} className="hover:underline">
          {row.jersey_number != null ? `#${row.jersey_number} ` : ""}
          {row.player_name}
        </Link>
      </TableCell>
      <TableCell>
        <Link
          to="/corrective-programs/assignments/$id"
          params={{ id: row.id }}
          className="hover:underline"
        >
          {row.program_name}
        </Link>
      </TableCell>
      <TableCell className="font-mono text-xs">{row.start_date}</TableCell>
      <TableCell className="font-mono text-xs">
        {row.end_date ?? "—"}
        {row.is_overdue && <Badge className="ml-1 bg-destructive text-destructive-foreground">overdue</Badge>}
      </TableCell>
      <TableCell><Badge variant="outline" className="capitalize">{row.status.replace("_", " ")}</Badge></TableCell>
      <TableCell className="text-right font-mono">{row.completion_pct.toFixed(0)}%</TableCell>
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
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);
  const [injuryId, setInjuryId] = useState<string>("__none");
  const [programId, setProgramId] = useState<string>("");
  const [start, setStart] = useState(new Date().toISOString().slice(0, 10));
  const [end, setEnd] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState<string[] | null>(null);

  const playersQ = useQuery({
    queryKey: qk.players.list({}),
    queryFn: () => listPlayers({ data: { pageSize: 100 } }),
    enabled: open,
  });
  const programsQ = useQuery({
    queryKey: qk.corrective.programs({ includeArchived: false }),
    queryFn: () => listPrograms({ data: { includeArchived: false } }),
    enabled: open,
  });
  const injuriesQ = useQuery({
    queryKey: qk.injuries.list({ status: "open" }),
    queryFn: () => listInjuries({ data: { status: "active" } }),
    enabled: open,
  });

  const injuryChosen = injuryId !== "__none" ? injuryId : null;

  const recommendationsQ = useQuery({
    queryKey: qk.corrective.recommendations(injuryChosen ?? ""),
    queryFn: () => getRecommendedPrograms({ data: { injuryId: injuryChosen! } }),
    enabled: open && !!injuryChosen,
  });

  const create = useMutation({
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
    onSuccess: () => {
      toast.success(`Assigned to ${selectedPlayerIds.length} player(s)`);
      setSelectedPlayerIds([]);
      setInjuryId("__none");
      setProgramId("");
      setNotes("");
      setEnd("");
      setConfirmDuplicate(false);
      setDuplicateWarning(null);
      onCreated();
    },
    onError: (e: Error) => {
      if (e.message.startsWith("duplicate_active_assignment:")) {
        const ids = e.message.split(":")[1].split(",");
        const names = (playersQ.data?.rows ?? [])
          .filter((p) => ids.includes(p.id))
          .map((p) => p.full_name ?? `${p.first_name} ${p.last_name}`);
        setDuplicateWarning(names.length ? names : ids);
      } else {
        toast.error(e.message);
      }
    },
  });

  function toggle(id: string) {
    setSelectedPlayerIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>New corrective assignment</DialogTitle>
          <DialogDescription>
            Recommendations shown when an injury is selected are advisory only — medical staff choose the final program.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Link to injury (optional)</Label>
              <Select value={injuryId} onValueChange={(v) => { setInjuryId(v); setConfirmDuplicate(false); setDuplicateWarning(null); }}>
                <SelectTrigger><SelectValue placeholder="Select injury…" /></SelectTrigger>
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
            <div>
              <Label>Program</Label>
              <Select value={programId} onValueChange={setProgramId}>
                <SelectTrigger><SelectValue placeholder="Select program…" /></SelectTrigger>
                <SelectContent>
                  {(programsQ.data ?? []).map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name} ({p.level})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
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

          {injuryChosen && (
            <div>
              <Label>Recommended programs</Label>
              {recommendationsQ.isLoading ? (
                <p className="text-xs text-muted-foreground">Loading recommendations…</p>
              ) : (recommendationsQ.data ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground">No matching program recommendations.</p>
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

          <div>
            <Label>Players ({selectedPlayerIds.length} selected)</Label>
            <div className="max-h-56 overflow-y-auto rounded-md border border-border/60">
              {(playersQ.data?.rows ?? []).map((p) => (
                <label
                  key={p.id}
                  className="flex items-center gap-2 border-b border-border/40 px-3 py-1.5 text-sm last:border-0"
                >
                  <Checkbox checked={selectedPlayerIds.includes(p.id)} onCheckedChange={() => toggle(p.id)} />
                  <span>{p.jersey_number != null ? `#${p.jersey_number} ` : ""}{p.full_name ?? `${p.first_name} ${p.last_name}`}</span>
                  {p.primary_position && <span className="ml-auto text-xs text-muted-foreground">{p.primary_position}</span>}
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
                {duplicateWarning.join(", ")} already has an active assignment for this injury. Confirm below to create another anyway.
              </p>
              <div className="mt-2 flex items-center gap-2">
                <Checkbox checked={confirmDuplicate} onCheckedChange={(v) => setConfirmDuplicate(!!v)} />
                <span className="text-xs">Yes, create additional assignment(s)</span>
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            onClick={() => create.mutate()}
            disabled={!programId || selectedPlayerIds.length === 0 || create.isPending}
          >
            {create.isPending ? "Creating…" : `Assign to ${selectedPlayerIds.length || "…"}`}
          </Button>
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
          {rec.name} <Badge variant="outline" className="ml-1 capitalize text-[10px]">{rec.level}</Badge>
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
