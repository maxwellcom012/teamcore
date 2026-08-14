import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, ListChecks, Archive, ArchiveRestore, Trash2 } from "lucide-react";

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
import {
  BulkActionBar,
  BulkDeleteDialog,
  RowCheckbox,
  SelectAllCheckbox,
  runBulkDelete,
  useBulkSelection,
} from "@/components/common/bulk-select";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";
import {
  archiveProgram,
  createProgram,
  deleteProgram,
  listPrograms,
  restoreProgram,
} from "@/lib/corrective.functions";

export const Route = createFileRoute("/_authenticated/corrective-programs/programs")({
  component: ProgramsListPage,
});

const LEVELS = ["beginner", "intermediate", "advanced"] as const;

function ProgramsListPage() {
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("corrective.manage");
  const [creating, setCreating] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftDesc, setDraftDesc] = useState("");
  const [draftLevel, setDraftLevel] = useState<"beginner" | "intermediate" | "advanced">(
    "beginner",
  );
  const [draftWeeks, setDraftWeeks] = useState("4");
  const [draftActive, setDraftActive] = useState(true);

  const q = useQuery({
    queryKey: qk.corrective.programs({ includeArchived: canManage, excludeCustom: true }),
    queryFn: () => listPrograms({ data: { includeArchived: canManage, excludeCustom: true } }),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: qk.corrective.all });

  const create = useMutation({
    mutationFn: () =>
      createProgram({
        data: {
          name: draftName.trim(),
          description: draftDesc.trim() || null,
          level: draftLevel,
          total_weeks: Number(draftWeeks) || 1,
          is_active: draftActive,
        },
      }),
    onSuccess: () => {
      invalidate();
      toast.success("Program created");
      setCreating(false);
      setDraftName("");
      setDraftDesc("");
      setDraftWeeks("4");
      setDraftLevel("beginner");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const archive = useMutation({
    mutationFn: (id: string) => archiveProgram({ data: { id } }),
    onSuccess: () => {
      invalidate();
      toast.success("Program archived");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const restore = useMutation({
    mutationFn: (id: string) => restoreProgram({ data: { id } }),
    onSuccess: () => {
      invalidate();
      toast.success("Program restored");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = q.data ?? [];
  const sel = useBulkSelection(rows.map((r) => r.id));
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const bulkDelete = useMutation({
    mutationFn: () => runBulkDelete(sel.selected, (id) => deleteProgram({ data: { id } })),
    onSuccess: ({ ok, errors }) => {
      invalidate();
      sel.clear();
      setBulkDeleteOpen(false);
      if (ok > 0) toast.success(`${ok} program${ok > 1 ? "s" : ""} deleted`);
      if (errors.length > 0) toast.error(`${errors.length} skipped: ${errors[0]}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const bulkArchive = useMutation({
    mutationFn: () => runBulkDelete(sel.selected, (id) => archiveProgram({ data: { id } })),
    onSuccess: ({ ok }) => {
      invalidate();
      sel.clear();
      if (ok > 0) toast.success(`${ok} program${ok > 1 ? "s" : ""} archived`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Rehab"
        title="Programs"
        description="Multi-week programs composed of exercises with sets, reps and duration."
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setCreating(true)}>
              <Plus className="mr-1.5 h-4 w-4" /> New program
            </Button>
          ) : undefined
        }
      />

      {q.isLoading ? (
        <LoadingRows rows={6} />
      ) : q.error ? (
        <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="No programs yet"
          description="Create a program, then add exercises to it."
        />
      ) : (
        <div className="rounded-lg border border-border bg-card">
          {canManage && (
            <BulkActionBar
              count={sel.count}
              onClear={sel.clear}
              onDelete={() => setBulkDeleteOpen(true)}
            >
              <Button size="sm" variant="outline" onClick={() => bulkArchive.mutate()}>
                <Archive className="mr-1.5 h-4 w-4" /> Archive selected
              </Button>
            </BulkActionBar>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                {canManage && (
                  <TableHead className="w-8">
                    <SelectAllCheckbox
                      checked={sel.allSelected}
                      onCheckedChange={sel.toggleAll}
                      label="Select all programs"
                    />
                  </TableHead>
                )}
                <TableHead>Name</TableHead>
                <TableHead>Level</TableHead>
                <TableHead>Weeks</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => (
                <TableRow key={p.id}>
                  {canManage && (
                    <TableCell className="w-8">
                      <RowCheckbox
                        checked={sel.isSelected(p.id)}
                        onCheckedChange={(on) => sel.toggle(p.id, on)}
                        label={`Select ${p.name}`}
                      />
                    </TableCell>
                  )}
                  <TableCell className="font-medium">
                    <Link
                      to="/corrective-programs/programs/$id"
                      params={{ id: p.id }}
                      className="hover:underline"
                    >
                      {p.name}
                    </Link>
                    {p.description && (
                      <div className="text-xs text-muted-foreground">{p.description}</div>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="capitalize">
                      {p.level}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{p.total_weeks}</TableCell>
                  <TableCell>
                    {p.deleted_at ? (
                      <Badge variant="outline" className="text-amber-600 border-amber-500/40">
                        archived
                      </Badge>
                    ) : p.is_active ? (
                      <Badge className="bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">
                        active
                      </Badge>
                    ) : (
                      <Badge variant="outline">inactive</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {canManage &&
                      (p.deleted_at ? (
                        <Button size="icon" variant="ghost" onClick={() => restore.mutate(p.id)}>
                          <ArchiveRestore className="h-4 w-4" />
                        </Button>
                      ) : (
                        <Button size="icon" variant="ghost" onClick={() => archive.mutate(p.id)}>
                          <Archive className="h-4 w-4" />
                        </Button>
                      ))}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New program</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Label>Name</Label>
              <Input value={draftName} onChange={(e) => setDraftName(e.target.value)} />
            </div>
            <div>
              <Label>Description</Label>
              <Textarea rows={2} value={draftDesc} onChange={(e) => setDraftDesc(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Level</Label>
                <Select
                  value={draftLevel}
                  onValueChange={(v) => setDraftLevel(v as typeof draftLevel)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LEVELS.map((l) => (
                      <SelectItem key={l} value={l} className="capitalize">
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Total weeks</Label>
                <Input
                  type="number"
                  value={draftWeeks}
                  onChange={(e) => setDraftWeeks(e.target.value)}
                />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Switch checked={draftActive} onCheckedChange={setDraftActive} />
              <Label>Active</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCreating(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => create.mutate()}
              disabled={create.isPending || !draftName.trim()}
            >
              {create.isPending ? "Saving…" : "Create program"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <BulkDeleteDialog
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        count={sel.count}
        noun="program"
        description="Programs are removed completely with their exercise list. Programs that still have assignments are skipped — delete those assignments first or archive the program."
        pending={bulkDelete.isPending}
        onConfirm={() => bulkDelete.mutate()}
      />
    </div>
  );
}
