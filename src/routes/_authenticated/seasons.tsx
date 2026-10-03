import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Archive, CheckCircle2, Loader2, Plus, Trophy } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/error-state";
import { LoadingRows } from "@/components/common/loading-state";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import {
  archiveSeason,
  createSeason,
  listSeasons,
  setCurrentSeason,
  updateSeason,
  type Season,
} from "@/lib/seasons.functions";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";
import { usePermissions } from "@/hooks/use-permissions";
import { CompetitionsPanel } from "@/components/seasons/competitions-panel";

const schema = z
  .object({
    name: z.string().trim().min(2, "Name is required").max(120),
    start_date: z.string().min(1, "Start date is required"),
    end_date: z.string().min(1, "End date is required"),
    notes: z.string().max(2000).optional(),
  })
  .refine((v) => new Date(v.end_date) > new Date(v.start_date), {
    message: "End date must be after start date",
    path: ["end_date"],
  });

export const Route = createFileRoute("/_authenticated/seasons")({
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "seasons.view" }),
  component: SeasonsPage,
  errorComponent: ({ error, reset }) => <ErrorState message={(error as Error).message} reset={reset} />,
});

function SeasonsPage() {
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("seasons.manage");

  const { data, isLoading, error } = useQuery({
    queryKey: qk.seasons,
    queryFn: () => listSeasons(),
  });

  const [dialog, setDialog] = useState<
    { mode: "create" } | { mode: "edit"; season: Season } | null
  >(null);
  const [form, setForm] = useState({ name: "", start_date: "", end_date: "", notes: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pendingArchive, setPendingArchive] = useState<Season | null>(null);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: qk.seasons });
    qc.invalidateQueries({ queryKey: qk.me });
  };

  const create = useMutation({
    mutationFn: () => createSeason({ data: form }),
    onSuccess: () => {
      invalidate();
      toast.success("Season created");
      setDialog(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const update = useMutation({
    mutationFn: () =>
      updateSeason({
        data: { id: (dialog as { season: Season }).season.id, ...form },
      }),
    onSuccess: () => {
      invalidate();
      toast.success("Season updated");
      setDialog(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const setCurrent = useMutation({
    mutationFn: (id: string) => setCurrentSeason({ data: { id } }),
    onSuccess: () => {
      invalidate();
      toast.success("Current season updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const archive = useMutation({
    mutationFn: (id: string) => archiveSeason({ data: { id } }),
    onSuccess: () => {
      invalidate();
      toast.success("Season archived");
      setPendingArchive(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function submit() {
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => (errs[i.path[0] as string] = i.message));
      setErrors(errs);
      return;
    }
    setErrors({});
    if (dialog?.mode === "create") create.mutate();
    else update.mutate();
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Administration"
        title="Seasons"
        description="Track competition years and set the current active season."
        actions={
          canManage && (
            <Button
              onClick={() => {
                setForm({ name: "", start_date: "", end_date: "", notes: "" });
                setDialog({ mode: "create" });
              }}
            >
              <Plus className="mr-2 h-4 w-4" /> New season
            </Button>
          )
        }
      />

      {isLoading ? (
        <LoadingRows />
      ) : error ? (
        <ErrorState message={(error as Error).message} />
      ) : !data?.length ? (
        <EmptyState
          icon={Trophy}
          title="No seasons yet"
          description="Create your first season to start tracking attendance, wellness and matches."
          action={
            canManage && (
              <Button
                onClick={() => {
                  setForm({ name: "", start_date: "", end_date: "", notes: "" });
                  setDialog({ mode: "create" });
                }}
              >
                <Plus className="mr-2 h-4 w-4" /> New season
              </Button>
            )
          }
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Season</TableHead>
                <TableHead>Range</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>
                    <div className="font-medium">{s.name}</div>
                    <div className="text-xs text-muted-foreground">{s.slug}</div>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {s.start_date} → {s.end_date}
                  </TableCell>
                  <TableCell>
                    {s.is_current ? (
                      <Badge>Current</Badge>
                    ) : (
                      <Badge variant="outline" className="capitalize">
                        {s.status}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      {canManage && !s.is_current && s.status !== "archived" && (
                        <Button size="sm" variant="outline" onClick={() => setCurrent.mutate(s.id)}>
                          <CheckCircle2 className="mr-1 h-4 w-4" /> Set current
                        </Button>
                      )}
                      {canManage && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setForm({
                              name: s.name,
                              start_date: s.start_date,
                              end_date: s.end_date,
                              notes: s.notes ?? "",
                            });
                            setDialog({ mode: "edit", season: s });
                          }}
                        >
                          Edit
                        </Button>
                      )}
                      {canManage && s.status !== "archived" && !s.is_current && (
                        <Button size="sm" variant="ghost" onClick={() => setPendingArchive(s)}>
                          <Archive className="mr-1 h-4 w-4" /> Archive
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <CompetitionsPanel seasons={data ?? []} canManage={canManage} />

      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog?.mode === "create" ? "New season" : "Edit season"}</DialogTitle>
            <DialogDescription>Seasons cannot overlap in date range.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-3">
            <div>
              <Label>Name</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="2026/27"
              />
              {errors.name && <p className="mt-1 text-xs text-destructive">{errors.name}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Start date</Label>
                <Input
                  type="date"
                  value={form.start_date}
                  onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                />
                {errors.start_date && (
                  <p className="mt-1 text-xs text-destructive">{errors.start_date}</p>
                )}
              </div>
              <div>
                <Label>End date</Label>
                <Input
                  type="date"
                  value={form.end_date}
                  onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                />
                {errors.end_date && (
                  <p className="mt-1 text-xs text-destructive">{errors.end_date}</p>
                )}
              </div>
            </div>
            <div>
              <Label>Notes</Label>
              <Textarea
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={create.isPending || update.isPending}>
              {(create.isPending || update.isPending) && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {dialog?.mode === "create" ? "Create" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!pendingArchive} onOpenChange={(o) => !o && setPendingArchive(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive {pendingArchive?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Historical data is preserved. Archived seasons cannot be set current until unarchived.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => pendingArchive && archive.mutate(pendingArchive.id)}>
              {archive.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Archive
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
