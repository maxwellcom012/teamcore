import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Trash2, ChevronLeft } from "lucide-react";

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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";
import {
  addProgramExercise,
  getProgram,
  listExercises,
  removeProgramExercise,
} from "@/lib/corrective.functions";

export const Route = createFileRoute("/_authenticated/corrective-programs/programs/$id")({
  component: ProgramDetailPage,
});

function ProgramDetailPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("corrective.manage");
  const [adding, setAdding] = useState(false);
  const [exId, setExId] = useState<string>("");
  const [week, setWeek] = useState("1");
  const [day, setDay] = useState("1");
  const [sets, setSets] = useState("");
  const [reps, setReps] = useState("");
  const [duration, setDuration] = useState("");
  const [notes, setNotes] = useState("");

  const programQ = useQuery({
    queryKey: qk.corrective.program(id),
    queryFn: () => getProgram({ data: { id } }),
  });
  const exercisesQ = useQuery({
    queryKey: qk.corrective.exercises({ q: "", includeArchived: false }),
    queryFn: () => listExercises({ data: {} }),
    enabled: adding,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: qk.corrective.program(id) });
    qc.invalidateQueries({ queryKey: qk.corrective.all });
  };

  const add = useMutation({
    mutationFn: () =>
      addProgramExercise({
        data: {
          program_id: id,
          exercise_id: exId,
          week: Number(week),
          day: Number(day),
          sort_order:
            (programQ.data?.exercises.filter(
              (e) => e.week === Number(week) && e.day === Number(day),
            ).length ?? 0) + 1,
          sets: sets ? Number(sets) : null,
          reps: reps ? Number(reps) : null,
          duration_seconds: duration ? Number(duration) : null,
          notes: notes.trim() || null,
        },
      }),
    onSuccess: () => {
      invalidate();
      toast.success("Exercise added");
      setAdding(false);
      setExId("");
      setSets("");
      setReps("");
      setDuration("");
      setNotes("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (peId: string) => removeProgramExercise({ data: { id: peId } }),
    onSuccess: () => {
      invalidate();
      toast.success("Removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (programQ.isLoading) return <LoadingRows rows={6} />;
  if (programQ.error)
    return (
      <ErrorState message={(programQ.error as Error).message} reset={() => programQ.refetch()} />
    );
  if (!programQ.data) return null;

  const p = programQ.data;

  // Group exercises by week/day
  const byWeek = new Map<number, Map<number, typeof p.exercises>>();
  for (const e of p.exercises) {
    const w = byWeek.get(e.week) ?? new Map();
    const d = w.get(e.day) ?? [];
    d.push(e);
    w.set(e.day, d);
    byWeek.set(e.week, w);
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Rehab"
        title={p.name}
        description={p.description ?? undefined}
        actions={
          <div className="flex gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to="/corrective-programs/programs">
                <ChevronLeft className="mr-1.5 h-4 w-4" /> All programs
              </Link>
            </Button>
            {canManage && (
              <Button size="sm" onClick={() => setAdding(true)}>
                <Plus className="mr-1.5 h-4 w-4" /> Add exercise
              </Button>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="outline" className="capitalize">
          {p.level}
        </Badge>
        <span className="text-muted-foreground">
          {p.total_weeks} weeks · {p.exercises.length} exercises
        </span>
        {!p.is_active && <Badge variant="outline">inactive</Badge>}
      </div>

      {p.exercises.length === 0 ? (
        <EmptyState
          icon={Plus}
          title="No exercises yet"
          description="Add exercises to define week/day structure and volumes."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {Array.from(byWeek.keys())
            .sort((a, b) => a - b)
            .map((w) => (
              <Card key={w}>
                <CardHeader>
                  <CardTitle className="text-sm">Week {w}</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-2">
                  {Array.from(byWeek.get(w)!.keys())
                    .sort((a, b) => a - b)
                    .map((d) => (
                      <div key={d} className="rounded-md border border-border/60 p-2">
                        <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Day {d}
                        </div>
                        <ul className="flex flex-col gap-1">
                          {byWeek
                            .get(w)!
                            .get(d)!
                            .map((e) => (
                              <li
                                key={e.id}
                                className="flex items-center justify-between gap-2 rounded border border-border/40 px-2 py-1.5 text-sm"
                              >
                                <div>
                                  <div className="font-medium">{e.exercise_name}</div>
                                  <div className="text-xs text-muted-foreground">
                                    {[
                                      e.sets ? `${e.sets}×` : null,
                                      e.reps ? `${e.reps} reps` : null,
                                      e.duration_seconds ? `${e.duration_seconds}s` : null,
                                      e.body_area,
                                    ]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </div>
                                </div>
                                {canManage && (
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    onClick={() => remove.mutate(e.id)}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                )}
                              </li>
                            ))}
                        </ul>
                      </div>
                    ))}
                </CardContent>
              </Card>
            ))}
        </div>
      )}

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add exercise to program</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Label>Exercise</Label>
              <Select value={exId} onValueChange={setExId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select exercise…" />
                </SelectTrigger>
                <SelectContent>
                  {(exercisesQ.data ?? []).map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.name} {e.body_area ? `— ${e.body_area}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Week</Label>
                <Input type="number" value={week} onChange={(e) => setWeek(e.target.value)} />
              </div>
              <div>
                <Label>Day</Label>
                <Input type="number" value={day} onChange={(e) => setDay(e.target.value)} />
              </div>
              <div>
                <Label>Sets</Label>
                <Input type="number" value={sets} onChange={(e) => setSets(e.target.value)} />
              </div>
              <div>
                <Label>Reps</Label>
                <Input type="number" value={reps} onChange={(e) => setReps(e.target.value)} />
              </div>
              <div className="col-span-2">
                <Label>Duration (s)</Label>
                <Input
                  type="number"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                />
              </div>
              <div className="col-span-2">
                <Label>Notes</Label>
                <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button onClick={() => add.mutate()} disabled={!exId || add.isPending}>
              {add.isPending ? "Adding…" : "Add"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
