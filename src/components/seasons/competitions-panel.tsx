// Competitions management, shown inside the Seasons page.
//
// Competitions are created once per season and then picked from a dropdown when
// a match is created. A competition already used by matches cannot be deleted —
// it is archived instead, so historical matches keep their competition.

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Archive, ArchiveRestore, Pencil, Plus, Trash2, Trophy } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { EmptyState } from "@/components/common/empty-state";
import {
  COMPETITION_TYPES,
  createCompetition,
  deleteCompetition,
  listCompetitions,
  setCompetitionArchived,
  updateCompetition,
  type Competition,
  type CompetitionType,
} from "@/lib/competitions.functions";
import type { Season } from "@/lib/seasons.functions";
import { qk } from "@/lib/query-keys";

const DURATIONS = [90, 80, 70, 60, 50, 40];

const typeLabel = (t: string) => t.replace(/_/g, " ");

interface DraftState {
  name: string;
  type: CompetitionType;
  description: string;
  default_duration_minutes: number;
}

const EMPTY: DraftState = {
  name: "",
  type: "league",
  description: "",
  default_duration_minutes: 90,
};

export function CompetitionsPanel({
  seasons,
  canManage,
}: {
  seasons: Season[];
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const defaultSeason = useMemo(
    () => seasons.find((s) => s.is_current) ?? seasons[0],
    [seasons],
  );
  const [seasonId, setSeasonId] = useState<string | undefined>(defaultSeason?.id);
  const activeSeasonId = seasonId ?? defaultSeason?.id;

  const [dialog, setDialog] = useState<
    { mode: "create" } | { mode: "edit"; competition: Competition } | null
  >(null);
  const [draft, setDraft] = useState<DraftState>(EMPTY);

  const listQ = useQuery({
    queryKey: qk.competitions.list(activeSeasonId, true),
    queryFn: () =>
      listCompetitions({ data: { seasonId: activeSeasonId!, includeArchived: true } }),
    enabled: Boolean(activeSeasonId),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: qk.competitions.all });

  const create = useMutation({
    mutationFn: () =>
      createCompetition({
        data: {
          season_id: activeSeasonId!,
          name: draft.name,
          type: draft.type,
          description: draft.description || null,
          default_duration_minutes: draft.default_duration_minutes,
        },
      }),
    onSuccess: () => {
      invalidate();
      toast.success("Competition created");
      setDialog(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const update = useMutation({
    mutationFn: (id: string) =>
      updateCompetition({
        data: {
          id,
          name: draft.name,
          type: draft.type,
          description: draft.description || null,
          default_duration_minutes: draft.default_duration_minutes,
        },
      }),
    onSuccess: () => {
      invalidate();
      toast.success("Competition updated");
      setDialog(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const archive = useMutation({
    mutationFn: (v: { id: string; archived: boolean }) => setCompetitionArchived({ data: v }),
    onSuccess: (_d, v) => {
      invalidate();
      toast.success(v.archived ? "Competition archived" : "Competition restored");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteCompetition({ data: { id } }),
    onSuccess: () => {
      invalidate();
      toast.success("Competition deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = listQ.data ?? [];

  function openCreate() {
    setDraft(EMPTY);
    setDialog({ mode: "create" });
  }
  function openEdit(c: Competition) {
    setDraft({
      name: c.name,
      type: c.type,
      description: c.description ?? "",
      default_duration_minutes: c.default_duration_minutes,
    });
    setDialog({ mode: "edit", competition: c });
  }
  function submit() {
    if (draft.name.trim().length < 2) {
      toast.error("Enter a competition name");
      return;
    }
    if (dialog?.mode === "edit") update.mutate(dialog.competition.id);
    else create.mutate();
  }

  return (
    <section className="space-y-4 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Trophy className="h-4 w-4 text-muted-foreground" />
            Competitions
          </h2>
          <p className="text-sm text-muted-foreground">
            Leagues, cups and friendlies you play in. New matches pick one from this list.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {seasons.length > 1 && (
            <Select value={activeSeasonId} onValueChange={setSeasonId}>
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="Season" />
              </SelectTrigger>
              <SelectContent>
                {seasons.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {canManage && activeSeasonId && (
            <Button size="sm" onClick={openCreate}>
              <Plus className="mr-1.5 h-4 w-4" />
              Add competition
            </Button>
          )}
        </div>
      </div>

      {!activeSeasonId ? (
        <p className="text-sm text-muted-foreground">Create a season first.</p>
      ) : listQ.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="No competitions yet"
          description="Add the leagues and cups this season is played in."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Length</TableHead>
              <TableHead>Matches</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((c) => (
              <TableRow key={c.id}>
                <TableCell>
                  <div className="flex items-center gap-2 font-medium">
                    {c.name}
                    {c.archived_at && <Badge variant="outline">Archived</Badge>}
                  </div>
                  {c.description && (
                    <p className="text-xs text-muted-foreground">{c.description}</p>
                  )}
                </TableCell>
                <TableCell className="capitalize">{typeLabel(c.type)}</TableCell>
                <TableCell>{c.default_duration_minutes} min</TableCell>
                <TableCell>{c.match_count ?? 0}</TableCell>
                <TableCell className="text-right">
                  {canManage && (
                    <div className="flex justify-end gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => openEdit(c)}
                        aria-label={`Edit ${c.name}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          archive.mutate({ id: c.id, archived: !c.archived_at })
                        }
                        aria-label={c.archived_at ? `Restore ${c.name}` : `Archive ${c.name}`}
                      >
                        {c.archived_at ? (
                          <ArchiveRestore className="h-4 w-4" />
                        ) : (
                          <Archive className="h-4 w-4" />
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={(c.match_count ?? 0) > 0}
                        title={
                          (c.match_count ?? 0) > 0
                            ? "Used by matches — archive it instead"
                            : "Delete competition"
                        }
                        onClick={() => remove.mutate(c.id)}
                        aria-label={`Delete ${c.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Dialog open={dialog != null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialog?.mode === "edit" ? "Edit competition" : "Add competition"}
            </DialogTitle>
            <DialogDescription>
              Matches created in this season can be attached to this competition.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="space-y-1.5">
              <Label>Name *</Label>
              <Input
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="e.g. Premier League"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Type</Label>
                <Select
                  value={draft.type}
                  onValueChange={(t) => setDraft({ ...draft, type: t as CompetitionType })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {COMPETITION_TYPES.map((t) => (
                      <SelectItem key={t} value={t} className="capitalize">
                        {typeLabel(t)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Default match length</Label>
                <Select
                  value={String(draft.default_duration_minutes)}
                  onValueChange={(v) =>
                    setDraft({ ...draft, default_duration_minutes: Number(v) })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DURATIONS.map((d) => (
                      <SelectItem key={d} value={String(d)}>
                        {d} minutes
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea
                rows={3}
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                placeholder="Optional — age group, format, notes"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={create.isPending || update.isPending}>
              {dialog?.mode === "edit" ? "Save changes" : "Create competition"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
