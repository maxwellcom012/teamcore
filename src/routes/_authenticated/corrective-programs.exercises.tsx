import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Pencil, Archive, ArchiveRestore, Library, PlayCircle, X, Video } from "lucide-react";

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
import { Card, CardContent } from "@/components/ui/card";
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
import {
  BODY_AREAS,
  CATEGORIES,
  TAG_SUGGESTIONS,
  videoThumbnail,
} from "@/lib/corrective.taxonomy";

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
  tags: string[];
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
  tags: [],
  is_active: true,
};

const ALL = "__all__";

function ExerciseLibraryPage() {
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("corrective.manage");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<CorrectiveExercise | null>(null);
  const [query, setQuery] = useState("");
  const [bodyArea, setBodyArea] = useState<string>(ALL);
  const [category, setCategory] = useState<string>(ALL);
  const [tagFilter, setTagFilter] = useState<string>(ALL);

  const q = useQuery({
    queryKey: qk.corrective.exercises({
      q: query,
      bodyArea,
      category,
      includeArchived: canManage,
    }),
    queryFn: () =>
      listExercises({
        data: {
          q: query || undefined,
          bodyArea: bodyArea === ALL ? undefined : bodyArea,
          category: category === ALL ? undefined : category,
          includeArchived: canManage,
        },
      }),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: qk.corrective.all });

  const toPayload = (v: Draft) => ({
    name: v.name.trim(),
    description: v.description.trim() || null,
    category: v.category.trim() || null,
    body_area: v.body_area.trim() || null,
    video_url: v.video_url.trim() || null,
    default_sets: v.default_sets ? Number(v.default_sets) : null,
    default_reps: v.default_reps ? Number(v.default_reps) : null,
    default_duration_seconds: v.default_duration_seconds ? Number(v.default_duration_seconds) : null,
    tags: v.tags.map((t) => t.trim()).filter(Boolean),
    is_active: v.is_active,
  });

  const create = useMutation({
    mutationFn: (v: Draft) => createExercise({ data: toPayload(v) }),
    onSuccess: () => { invalidate(); toast.success("Exercise created"); setCreating(false); },
    onError: (e: Error) => toast.error(e.message),
  });
  const update = useMutation({
    mutationFn: (v: Draft & { id: string }) => updateExercise({ data: { id: v.id, ...toPayload(v) } }),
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

  // Derive tag universe (predefined + all seen in data).
  const availableTags = useMemo(() => {
    const set = new Set<string>(TAG_SUGGESTIONS as readonly string[]);
    rows.forEach((r) => r.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [rows]);

  const filteredRows = useMemo(
    () => (tagFilter === ALL ? rows : rows.filter((r) => r.tags.includes(tagFilter))),
    [rows, tagFilter],
  );

  const clearFilters = () => {
    setQuery("");
    setBodyArea(ALL);
    setCategory(ALL);
    setTagFilter(ALL);
  };

  const hasFilters = query || bodyArea !== ALL || category !== ALL || tagFilter !== ALL;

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

      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3 md:flex-row md:items-end md:flex-wrap">
        <div className="flex-1 min-w-[200px]">
          <Label className="text-xs text-muted-foreground">Search</Label>
          <Input
            placeholder="Search by name…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="w-full md:w-48">
          <Label className="text-xs text-muted-foreground">Body area</Label>
          <Select value={bodyArea} onValueChange={setBodyArea}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All body areas</SelectItem>
              {BODY_AREAS.map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="w-full md:w-44">
          <Label className="text-xs text-muted-foreground">Category</Label>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All categories</SelectItem>
              {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="w-full md:w-44">
          <Label className="text-xs text-muted-foreground">Tag</Label>
          <Select value={tagFilter} onValueChange={setTagFilter}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All tags</SelectItem>
              {availableTags.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            <X className="mr-1 h-4 w-4" /> Clear
          </Button>
        )}
      </div>

      {q.isLoading ? (
        <LoadingRows rows={6} />
      ) : q.error ? (
        <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
      ) : filteredRows.length === 0 ? (
        <EmptyState
          icon={Library}
          title="No exercises"
          description={hasFilters ? "No matches for the current filters." : "Create your first corrective exercise."}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredRows.map((ex) => (
            <ExerciseCard
              key={ex.id}
              exercise={ex}
              canManage={canManage}
              onEdit={() => setEditing(ex)}
              onArchive={() => archive.mutate(ex.id)}
              onRestore={() => restore.mutate(ex.id)}
            />
          ))}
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
                tags: editing.tags,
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

function ExerciseCard({
  exercise: ex,
  canManage,
  onEdit,
  onArchive,
  onRestore,
}: {
  exercise: CorrectiveExercise;
  canManage: boolean;
  onEdit: () => void;
  onArchive: () => void;
  onRestore: () => void;
}) {
  const thumb = videoThumbnail(ex.video_url);
  const defaults = [
    ex.default_sets ? `${ex.default_sets}×` : null,
    ex.default_reps ? `${ex.default_reps} reps` : null,
    ex.default_duration_seconds ? `${ex.default_duration_seconds}s` : null,
  ].filter(Boolean).join(" · ");

  return (
    <Card className="overflow-hidden flex flex-col">
      <div className="relative aspect-video bg-muted">
        {thumb ? (
          <a href={ex.video_url ?? "#"} target="_blank" rel="noreferrer" className="group block h-full w-full">
            <img src={thumb} alt="" className="h-full w-full object-cover" loading="lazy" />
            <div className="absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 transition group-hover:opacity-100">
              <PlayCircle className="h-12 w-12 text-white drop-shadow" />
            </div>
          </a>
        ) : ex.video_url ? (
          <a href={ex.video_url} target="_blank" rel="noreferrer" className="flex h-full w-full items-center justify-center text-muted-foreground hover:text-foreground">
            <Video className="h-8 w-8" />
          </a>
        ) : (
          <div className="flex h-full w-full items-center justify-center text-muted-foreground/40">
            <Library className="h-8 w-8" />
          </div>
        )}
        <div className="absolute top-2 right-2">
          {ex.deleted_at ? (
            <Badge variant="outline" className="text-amber-600 border-amber-500/60 bg-background/80">archived</Badge>
          ) : ex.is_active ? (
            <Badge className="bg-emerald-500/90 text-white border-0">active</Badge>
          ) : (
            <Badge variant="outline" className="bg-background/80">inactive</Badge>
          )}
        </div>
      </div>
      <CardContent className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold leading-tight">{ex.name}</h3>
        </div>
        <div className="flex flex-wrap gap-1">
          {ex.body_area && <Badge variant="secondary" className="text-[10px]">{ex.body_area}</Badge>}
          {ex.category && <Badge variant="outline" className="text-[10px]">{ex.category}</Badge>}
        </div>
        {ex.description && (
          <p className="line-clamp-2 text-sm text-muted-foreground">{ex.description}</p>
        )}
        {defaults && <p className="font-mono text-xs text-muted-foreground">{defaults}</p>}
        {ex.tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {ex.tags.slice(0, 5).map((t) => (
              <Badge key={t} variant="secondary" className="text-[10px]">#{t}</Badge>
            ))}
            {ex.tags.length > 5 && (
              <Badge variant="outline" className="text-[10px]">+{ex.tags.length - 5}</Badge>
            )}
          </div>
        )}
        {canManage && (
          <div className="mt-auto flex justify-end gap-1 pt-2">
            <Button size="sm" variant="ghost" onClick={onEdit}>
              <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
            </Button>
            {ex.deleted_at ? (
              <Button size="sm" variant="ghost" onClick={onRestore}>
                <ArchiveRestore className="mr-1 h-3.5 w-3.5" /> Restore
              </Button>
            ) : (
              <Button size="sm" variant="ghost" onClick={onArchive}>
                <Archive className="mr-1 h-3.5 w-3.5" /> Archive
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function TagPicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const [input, setInput] = useState("");
  const add = (raw: string) => {
    const t = raw.trim().toLowerCase().replace(/\s+/g, "-");
    if (!t) return;
    if (value.includes(t)) return;
    onChange([...value, t]);
    setInput("");
  };
  const remove = (t: string) => onChange(value.filter((x) => x !== t));

  const suggestions = TAG_SUGGESTIONS.filter((t) => !value.includes(t));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1 min-h-[28px]">
        {value.length === 0 && (
          <span className="text-xs text-muted-foreground">No tags yet.</span>
        )}
        {value.map((t) => (
          <Badge key={t} variant="secondary" className="gap-1">
            #{t}
            <button
              type="button"
              onClick={() => remove(t)}
              className="text-muted-foreground hover:text-foreground"
              aria-label={`Remove ${t}`}
            >
              <X className="h-3 w-3" />
            </button>
          </Badge>
        ))}
      </div>
      <div className="flex gap-2">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Add tag and press Enter"
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add(input);
            } else if (e.key === "Backspace" && !input && value.length > 0) {
              remove(value[value.length - 1]);
            }
          }}
        />
        <Button type="button" variant="outline" onClick={() => add(input)} disabled={!input.trim()}>
          Add
        </Button>
      </div>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1">
          <span className="text-xs text-muted-foreground mr-1 self-center">Suggestions:</span>
          {suggestions.slice(0, 12).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => add(t)}
              className="rounded-full border border-border bg-background px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              +{t}
            </button>
          ))}
        </div>
      )}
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
  const key = JSON.stringify(initial);
  const thumb = videoThumbnail(d.video_url);

  // Include the current value in the list even if it's not part of the preset,
  // so historical free-text values remain editable without silent loss.
  const bodyAreaOptions = useMemo(() => {
    const set = new Set<string>(BODY_AREAS as readonly string[]);
    if (d.body_area) set.add(d.body_area);
    return Array.from(set);
  }, [d.body_area]);
  const categoryOptions = useMemo(() => {
    const set = new Set<string>(CATEGORIES as readonly string[]);
    if (d.category) set.add(d.category);
    return Array.from(set);
  }, [d.category]);

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (v) setD(initial);
      }}
    >
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto" key={key}>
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
            <Label>Body area</Label>
            <Select value={d.body_area || undefined} onValueChange={(v) => setD({ ...d, body_area: v })}>
              <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
              <SelectContent>
                {bodyAreaOptions.map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Category</Label>
            <Select value={d.category || undefined} onValueChange={(v) => setD({ ...d, category: v })}>
              <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
              <SelectContent>
                {categoryOptions.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Default sets</Label>
            <Input type="number" value={d.default_sets} onChange={(e) => setD({ ...d, default_sets: e.target.value })} />
          </div>
          <div>
            <Label>Default reps</Label>
            <Input type="number" value={d.default_reps} onChange={(e) => setD({ ...d, default_reps: e.target.value })} />
          </div>
          <div className="col-span-2">
            <Label>Default duration (s)</Label>
            <Input type="number" value={d.default_duration_seconds} onChange={(e) => setD({ ...d, default_duration_seconds: e.target.value })} />
          </div>
          <div className="col-span-2">
            <Label>Video URL</Label>
            <Input value={d.video_url} onChange={(e) => setD({ ...d, video_url: e.target.value })} placeholder="https://youtube.com/watch?v=…" />
            {thumb && (
              <div className="mt-2 aspect-video w-full max-w-xs overflow-hidden rounded-md border border-border bg-muted">
                <img src={thumb} alt="Video preview" className="h-full w-full object-cover" />
              </div>
            )}
          </div>
          <div className="col-span-2">
            <Label>Tags</Label>
            <TagPicker value={d.tags} onChange={(tags) => setD({ ...d, tags })} />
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
