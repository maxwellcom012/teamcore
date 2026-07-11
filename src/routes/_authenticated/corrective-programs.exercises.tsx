import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Pencil, Archive, ArchiveRestore, Library } from "lucide-react";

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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";
import {
  archiveExercise,
  createExercise,
  listExercises,
  restoreExercise,
  updateExercise,
  type CorrectiveExercise,
} from "@/lib/corrective.functions";

export const Route = createFileRoute("/_authenticated/corrective-programs/exercises")({
  component: ExerciseLibraryPage,
});

type Draft = {
  name: string;
  description: string;
  category: string;
  body_area: string;
  video_url: string;
  default_sets: string;
  default_reps: string;
  default_duration_seconds: string;
  tags: string;
  is_active: boolean;
};

const emptyDraft: Draft = {
  name: "",
  description: "",
  category: "",
  body_area: "",
  video_url: "",
  default_sets: "",
  default_reps: "",
  default_duration_seconds: "",
  tags: "",
  is_active: true,
};

function ExerciseLibraryPage() {
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("corrective.manage");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<CorrectiveExercise | null>(null);
  const [query, setQuery] = useState("");

  const q = useQuery({
    queryKey: qk.corrective.exercises({ q: query, includeArchived: canManage }),
    queryFn: () => listExercises({ data: { q: query || undefined, includeArchived: canManage } }),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: qk.corrective.all });
  };

  const create = useMutation({
    mutationFn: (v: Draft) =>
      createExercise({
        data: {
          name: v.name.trim(),
          description: v.description.trim() || null,
          category: v.category.trim() || null,
          body_area: v.body_area.trim() || null,
          video_url: v.video_url.trim() || null,
          default_sets: v.default_sets ? Number(v.default_sets) : null,
          default_reps: v.default_reps ? Number(v.default_reps) : null,
          default_duration_seconds: v.default_duration_seconds ? Number(v.default_duration_seconds) : null,
          tags: v.tags.split(",").map((t) => t.trim()).filter(Boolean),
          is_active: v.is_active,
        },
      }),
    onSuccess: () => { invalidate(); toast.success("Exercise created"); setCreating(false); },
    onError: (e: Error) => toast.error(e.message),
  });

  const update = useMutation({
    mutationFn: (v: Draft & { id: string }) =>
      updateExercise({
        data: {
          id: v.id,
          name: v.name.trim(),
          description: v.description.trim() || null,
          category: v.category.trim() || null,
          body_area: v.body_area.trim() || null,
          video_url: v.video_url.trim() || null,
          default_sets: v.default_sets ? Number(v.default_sets) : null,
          default_reps: v.default_reps ? Number(v.default_reps) : null,
          default_duration_seconds: v.default_duration_seconds ? Number(v.default_duration_seconds) : null,
          tags: v.tags.split(",").map((t) => t.trim()).filter(Boolean),
          is_active: v.is_active,
        },
      }),
    onSuccess: () => { invalidate(); toast.success("Exercise updated"); setEditing(null); },
    onError: (e: Error) => toast.error(e.message),
  });

  const archive = useMutation({
    mutationFn: (id: string) => archiveExercise({ data: { id } }),
    onSuccess: () => { invalidate(); toast.success("Exercise archived"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const restore = useMutation({
    mutationFn: (id: string) => restoreExercise({ data: { id } }),
    onSuccess: () => { invalidate(); toast.success("Exercise restored"); },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = q.data ?? [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Rehab"
        title="Exercise library"
        description="Reusable corrective exercises. Archive rather than delete to preserve history."
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setCreating(true)}>
              <Plus className="mr-1.5 h-4 w-4" /> New exercise
            </Button>
          ) : undefined
        }
      />
      <Input
        placeholder="Search exercises…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="max-w-sm"
      />

      {q.isLoading ? (
        <LoadingRows rows={6} />
      ) : q.error ? (
        <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon={Library} title="No exercises" description="Create your first corrective exercise." />
      ) : (
        <div className="rounded-lg border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Body area</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Defaults</TableHead>
                <TableHead>Tags</TableHead>
                <TableHead>Status</TableHead>
                {canManage && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((ex) => (
                <TableRow key={ex.id}>
                  <TableCell className="font-medium">{ex.name}</TableCell>
                  <TableCell>{ex.body_area ?? "—"}</TableCell>
                  <TableCell>{ex.category ?? "—"}</TableCell>
                  <TableCell className="font-mono text-xs">
                    {[
                      ex.default_sets ? `${ex.default_sets}×` : null,
                      ex.default_reps ? `${ex.default_reps} reps` : null,
                      ex.default_duration_seconds ? `${ex.default_duration_seconds}s` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {ex.tags.slice(0, 4).map((t) => (
                        <Badge key={t} variant="secondary" className="text-[10px]">{t}</Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell>
                    {ex.deleted_at ? (
                      <Badge variant="outline" className="text-amber-600 border-amber-500/40">archived</Badge>
                    ) : ex.is_active ? (
                      <Badge className="bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">active</Badge>
                    ) : (
                      <Badge variant="outline">inactive</Badge>
                    )}
                  </TableCell>
                  {canManage && (
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" onClick={() => setEditing(ex)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        {ex.deleted_at ? (
                          <Button size="icon" variant="ghost" onClick={() => restore.mutate(ex.id)}>
                            <ArchiveRestore className="h-4 w-4" />
                          </Button>
                        ) : (
                          <Button size="icon" variant="ghost" onClick={() => archive.mutate(ex.id)}>
                            <Archive className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <ExerciseDialog
        open={creating}
        onOpenChange={setCreating}
        title="New exercise"
        initial={emptyDraft}
        submitting={create.isPending}
        onSubmit={(v) => create.mutate(v)}
      />
      <ExerciseDialog
        open={!!editing}
        onOpenChange={(v) => !v && setEditing(null)}
        title="Edit exercise"
        initial={
          editing
            ? {
                name: editing.name,
                description: editing.description ?? "",
                category: editing.category ?? "",
                body_area: editing.body_area ?? "",
                video_url: editing.video_url ?? "",
                default_sets: editing.default_sets?.toString() ?? "",
                default_reps: editing.default_reps?.toString() ?? "",
                default_duration_seconds: editing.default_duration_seconds?.toString() ?? "",
                tags: editing.tags.join(", "),
                is_active: editing.is_active,
              }
            : emptyDraft
        }
        submitting={update.isPending}
        onSubmit={(v) => editing && update.mutate({ ...v, id: editing.id })}
      />
    </div>
  );
}

function ExerciseDialog({
  open,
  onOpenChange,
  title,
  initial,
  onSubmit,
  submitting,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  initial: Draft;
  onSubmit: (v: Draft) => void;
  submitting: boolean;
}) {
  const [d, setD] = useState<Draft>(initial);
  // reset on open change
  const key = JSON.stringify(initial);
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (v) setD(initial);
      }}
    >
      <DialogContent className="max-w-lg" key={key}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <Label>Name</Label>
            <Input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
          </div>
          <div className="col-span-2">
            <Label>Description</Label>
            <Textarea rows={2} value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} />
          </div>
          <div>
            <Label>Category</Label>
            <Input value={d.category} onChange={(e) => setD({ ...d, category: e.target.value })} />
          </div>
          <div>
            <Label>Body area</Label>
            <Input value={d.body_area} onChange={(e) => setD({ ...d, body_area: e.target.value })} />
          </div>
          <div>
            <Label>Default sets</Label>
            <Input type="number" value={d.default_sets} onChange={(e) => setD({ ...d, default_sets: e.target.value })} />
          </div>
          <div>
            <Label>Default reps</Label>
            <Input type="number" value={d.default_reps} onChange={(e) => setD({ ...d, default_reps: e.target.value })} />
          </div>
          <div>
            <Label>Default duration (s)</Label>
            <Input type="number" value={d.default_duration_seconds} onChange={(e) => setD({ ...d, default_duration_seconds: e.target.value })} />
          </div>
          <div>
            <Label>Video URL</Label>
            <Input value={d.video_url} onChange={(e) => setD({ ...d, video_url: e.target.value })} placeholder="https://…" />
          </div>
          <div className="col-span-2">
            <Label>Tags (comma-separated)</Label>
            <Input value={d.tags} onChange={(e) => setD({ ...d, tags: e.target.value })} placeholder="hamstring, eccentric" />
          </div>
          <div className="col-span-2 flex items-center gap-3">
            <Switch checked={d.is_active} onCheckedChange={(v) => setD({ ...d, is_active: v })} />
            <Label>Active</Label>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => onSubmit(d)} disabled={submitting || !d.name.trim()}>
            {submitting ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
