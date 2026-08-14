import { useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  Archive,
  ArchiveRestore,
  Library,
  PlayCircle,
  X,
  Upload,
  Image as ImageIcon,
  Video,
  Loader2,
  Trash2,
} from "lucide-react";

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
import { supabase } from "@/integrations/supabase/client";
import {
  archiveExercise,
  createExercise,
  deleteExercise,
  listExercises,
  restoreExercise,
  updateExercise,
  type CorrectiveExercise,
} from "@/lib/corrective.functions";
import { BODY_AREAS, CATEGORIES, TAG_SUGGESTIONS } from "@/lib/corrective.taxonomy";
import { compressImage } from "@/lib/image-compress";

export const Route = createFileRoute("/_authenticated/corrective-programs/exercises")({
  component: ExerciseLibraryPage,
});

const BUCKET = "corrective-media";
const MAX_IMAGE_MB = 5;
const MAX_VIDEO_MB = 50;

type MediaItem = { url: string; type?: string; label?: string; signed_url?: string };

type Draft = {
  name: string;
  description: string;
  category: string;
  body_area: string;
  image: MediaItem | null;
  video: MediaItem | null;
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
  image: null,
  video: null,
  default_sets: "",
  default_reps: "",
  default_duration_seconds: "",
  tags: [],
  is_active: true,
};

const ALL = "__all__";

function pickImage(ex: CorrectiveExercise): MediaItem | null {
  return (ex.media ?? []).find((m) => m.type === "image") ?? null;
}
function pickVideo(ex: CorrectiveExercise): MediaItem | null {
  return (ex.media ?? []).find((m) => m.type === "video") ?? null;
}

function draftFromExercise(ex: CorrectiveExercise): Draft {
  return {
    name: ex.name,
    description: ex.description ?? "",
    category: ex.category ?? "",
    body_area: ex.body_area ?? "",
    image: pickImage(ex),
    video: pickVideo(ex),
    default_sets: ex.default_sets?.toString() ?? "",
    default_reps: ex.default_reps?.toString() ?? "",
    default_duration_seconds: ex.default_duration_seconds?.toString() ?? "",
    tags: ex.tags,
    is_active: ex.is_active,
  };
}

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

  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const toPayload = (v: Draft) => {
    const media: MediaItem[] = [];
    if (v.image) media.push({ url: v.image.url, type: "image", label: v.image.label });
    if (v.video) media.push({ url: v.video.url, type: "video", label: v.video.label });
    return {
      name: v.name.trim(),
      description: v.description.trim() || null,
      category: v.category.trim() || null,
      body_area: v.body_area.trim() || null,
      video_url: null,
      media,
      default_sets: v.default_sets ? Number(v.default_sets) : null,
      default_reps: v.default_reps ? Number(v.default_reps) : null,
      default_duration_seconds: v.default_duration_seconds
        ? Number(v.default_duration_seconds)
        : null,
      tags: v.tags.map((t) => t.trim()).filter(Boolean),
      is_active: v.is_active,
    };
  };

  const create = useMutation({
    mutationFn: (v: Draft) => createExercise({ data: toPayload(v) }),
    onSuccess: () => {
      invalidate();
      toast.success("Exercise created");
      setCreating(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const update = useMutation({
    mutationFn: (v: Draft & { id: string }) =>
      updateExercise({ data: { id: v.id, ...toPayload(v) } }),
    onSuccess: () => {
      invalidate();
      toast.success("Exercise updated");
      setEditing(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const archive = useMutation({
    mutationFn: (id: string) => archiveExercise({ data: { id } }),
    onSuccess: () => {
      invalidate();
      toast.success("Exercise archived");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const restore = useMutation({
    mutationFn: (id: string) => restoreExercise({ data: { id } }),
    onSuccess: () => {
      invalidate();
      toast.success("Exercise restored");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = q.data ?? [];

  const availableTags = useMemo(() => {
    const set = new Set<string>(TAG_SUGGESTIONS as readonly string[]);
    rows.forEach((r) => r.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [rows]);

  const filteredRows = useMemo(
    () => (tagFilter === ALL ? rows : rows.filter((r) => r.tags.includes(tagFilter))),
    [rows, tagFilter],
  );

  const sel = useBulkSelection(filteredRows.map((r) => r.id));
  const bulkDelete = useMutation({
    mutationFn: () => runBulkDelete(sel.selected, (id) => deleteExercise({ data: { id } })),
    onSuccess: ({ ok, errors }) => {
      invalidate();
      sel.clear();
      setBulkDeleteOpen(false);
      if (ok > 0) toast.success(`${ok} exercise${ok > 1 ? "s" : ""} deleted`);
      if (errors.length > 0) toast.error(`${errors.length} skipped: ${errors[0]}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const bulkArchive = useMutation({
    mutationFn: () => runBulkDelete(sel.selected, (id) => archiveExercise({ data: { id } })),
    onSuccess: ({ ok, errors }) => {
      invalidate();
      sel.clear();
      if (ok > 0) toast.success(`${ok} exercise${ok > 1 ? "s" : ""} archived`);
      if (errors.length > 0) toast.error(errors[0]!);
    },
    onError: (e: Error) => toast.error(e.message),
  });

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
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All body areas</SelectItem>
              {BODY_AREAS.map((b) => (
                <SelectItem key={b} value={b}>
                  {b}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-full md:w-44">
          <Label className="text-xs text-muted-foreground">Category</Label>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All categories</SelectItem>
              {CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-full md:w-44">
          <Label className="text-xs text-muted-foreground">Tag</Label>
          <Select value={tagFilter} onValueChange={setTagFilter}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All tags</SelectItem>
              {availableTags.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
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
          description={
            hasFilters
              ? "No matches for the current filters."
              : "Create your first corrective exercise."
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {canManage && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card px-3 py-2">
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <SelectAllCheckbox
                  checked={sel.allSelected}
                  onCheckedChange={sel.toggleAll}
                  label="Select all exercises"
                />
                Select all
              </label>
              <div className="flex-1" />
              {sel.count > 0 && (
                <>
                  <span className="text-xs font-medium">{sel.count} selected</span>
                  <Button size="sm" variant="outline" onClick={() => bulkArchive.mutate()}>
                    <Archive className="mr-1.5 h-4 w-4" /> Archive selected
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => setBulkDeleteOpen(true)}>
                    <Trash2 className="mr-1.5 h-4 w-4" /> Delete selected
                  </Button>
                </>
              )}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredRows.map((ex) => (
              <ExerciseCard
                key={ex.id}
                exercise={ex}
                canManage={canManage}
                selected={sel.isSelected(ex.id)}
                onSelectedChange={(on) => sel.toggle(ex.id, on)}
                onEdit={() => setEditing(ex)}
                onArchive={() => archive.mutate(ex.id)}
                onRestore={() => restore.mutate(ex.id)}
              />
            ))}
          </div>
        </div>
      )}

      <BulkDeleteDialog
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        count={sel.count}
        noun="exercise"
        description="Exercises are removed completely. Any exercise still used by a program is skipped — archive those instead."
        pending={bulkDelete.isPending}
        onConfirm={() => bulkDelete.mutate()}
      />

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
        initial={editing ? draftFromExercise(editing) : emptyDraft}
        submitting={update.isPending}
        onSubmit={(v) => editing && update.mutate({ ...v, id: editing.id })}
      />
    </div>
  );
}

function ExerciseCard({
  exercise: ex,
  canManage,
  selected,
  onSelectedChange,
  onEdit,
  onArchive,
  onRestore,
}: {
  exercise: CorrectiveExercise;
  canManage: boolean;
  selected?: boolean;
  onSelectedChange?: (on: boolean) => void;
  onEdit: () => void;
  onArchive: () => void;
  onRestore: () => void;
}) {
  const image = pickImage(ex);
  const video = pickVideo(ex);
  const defaults = [
    ex.default_sets ? `${ex.default_sets}×` : null,
    ex.default_reps ? `${ex.default_reps} reps` : null,
    ex.default_duration_seconds ? `${ex.default_duration_seconds}s` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Card
      className={`overflow-hidden flex flex-col ${selected ? "ring-2 ring-primary" : ""}`}
    >
      <div className="relative aspect-video bg-muted">
        {canManage && onSelectedChange && (
          <div className="absolute left-2 top-2 z-10 rounded bg-background/90 p-1">
            <RowCheckbox
              checked={!!selected}
              onCheckedChange={onSelectedChange}
              label={`Select ${ex.name}`}
            />
          </div>
        )}
        {image?.signed_url ? (
          <img
            src={image.signed_url}
            alt={ex.name}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-muted-foreground/40">
            <ImageIcon className="h-8 w-8" />
          </div>
        )}
        {video?.signed_url && (
          <a
            href={video.signed_url}
            target="_blank"
            rel="noreferrer"
            className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition hover:opacity-100"
          >
            <PlayCircle className="h-12 w-12 text-white drop-shadow" />
          </a>
        )}
        <div className="absolute top-2 right-2 flex gap-1">
          {video && (
            <Badge className="bg-black/60 text-white border-0 gap-1">
              <Video className="h-3 w-3" /> video
            </Badge>
          )}
          {ex.deleted_at ? (
            <Badge
              variant="outline"
              className="text-amber-600 border-amber-500/60 bg-background/80"
            >
              archived
            </Badge>
          ) : ex.is_active ? (
            <Badge className="bg-emerald-500/90 text-white border-0">active</Badge>
          ) : (
            <Badge variant="outline" className="bg-background/80">
              inactive
            </Badge>
          )}
        </div>
      </div>
      <CardContent className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="font-semibold leading-tight">{ex.name}</h3>
        <div className="flex flex-wrap gap-1">
          {ex.body_area && (
            <Badge variant="secondary" className="text-[10px]">
              {ex.body_area}
            </Badge>
          )}
          {ex.category && (
            <Badge variant="outline" className="text-[10px]">
              {ex.category}
            </Badge>
          )}
        </div>
        {ex.description && (
          <p className="line-clamp-2 text-sm text-muted-foreground">{ex.description}</p>
        )}
        {defaults && <p className="font-mono text-xs text-muted-foreground">{defaults}</p>}
        {ex.tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {ex.tags.slice(0, 5).map((t) => (
              <Badge key={t} variant="secondary" className="text-[10px]">
                #{t}
              </Badge>
            ))}
            {ex.tags.length > 5 && (
              <Badge variant="outline" className="text-[10px]">
                +{ex.tags.length - 5}
              </Badge>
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

function TagPicker({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const [input, setInput] = useState("");
  const add = (raw: string) => {
    const t = raw.trim().toLowerCase().replace(/\s+/g, "-");
    if (!t || value.includes(t)) return;
    onChange([...value, t]);
    setInput("");
  };
  const remove = (t: string) => onChange(value.filter((x) => x !== t));
  const suggestions = TAG_SUGGESTIONS.filter((t) => !value.includes(t));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1 min-h-[28px]">
        {value.length === 0 && <span className="text-xs text-muted-foreground">No tags yet.</span>}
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
            } else if (e.key === "Backspace" && !input && value.length > 0)
              remove(value[value.length - 1]);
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

async function uploadToBucket(file: File, kind: "image" | "video"): Promise<MediaItem> {
  const upload =
    kind === "image" && file.type !== "image/svg+xml"
      ? await compressImage(file, { maxDim: 1280, quality: 0.82 })
      : file;
  const ext = upload.name.split(".").pop()?.toLowerCase() || (kind === "image" ? "jpg" : "mp4");
  const path = `${kind}s/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, upload, {
    cacheControl: "3600",
    upsert: false,
    contentType: upload.type || undefined,
  });
  if (error) throw new Error(error.message);
  const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60 * 60);
  return { url: path, type: kind, label: upload.name, signed_url: signed?.signedUrl };
}

function MediaUploader({
  kind,
  value,
  onChange,
  required,
}: {
  kind: "image" | "video";
  value: MediaItem | null;
  onChange: (v: MediaItem | null) => void;
  required?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const accept = kind === "image" ? "image/*" : "video/*";
  const maxMb = kind === "image" ? MAX_IMAGE_MB : MAX_VIDEO_MB;

  const handleFiles = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    if (file.size > maxMb * 1024 * 1024) {
      toast.error(`File too large. Max ${maxMb} MB.`);
      return;
    }
    setBusy(true);
    try {
      const uploaded = await uploadToBucket(file, kind);
      onChange(uploaded);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const remove = async () => {
    if (value?.url && !/^https?:\/\//i.test(value.url)) {
      await supabase.storage
        .from(BUCKET)
        .remove([value.url])
        .catch(() => {});
    }
    onChange(null);
  };

  return (
    <div className="flex flex-col gap-2">
      {value?.signed_url ? (
        <div className="relative overflow-hidden rounded-md border border-border bg-muted">
          {kind === "image" ? (
            <img src={value.signed_url} alt="" className="aspect-video w-full object-cover" />
          ) : (
            <video src={value.signed_url} controls className="aspect-video w-full bg-black" />
          )}
          <div className="absolute top-2 right-2 flex gap-1">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
            >
              <Upload className="mr-1 h-3.5 w-3.5" /> Replace
            </Button>
            <Button type="button" size="sm" variant="destructive" onClick={remove} disabled={busy}>
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className={`flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed transition ${
            required
              ? "border-primary/50 hover:border-primary"
              : "border-border hover:border-foreground/40"
          } bg-muted/30 text-muted-foreground hover:bg-muted/50`}
        >
          {busy ? (
            <>
              <Loader2 className="h-6 w-6 animate-spin" />
              <span className="text-xs">Uploading…</span>
            </>
          ) : (
            <>
              {kind === "image" ? <ImageIcon className="h-6 w-6" /> : <Video className="h-6 w-6" />}
              <span className="text-sm font-medium">
                Upload {kind} {required && <span className="text-destructive">*</span>}
              </span>
              <span className="text-xs">Max {maxMb} MB · click to select</span>
            </>
          )}
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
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
  const key = JSON.stringify({
    name: initial.name,
    img: initial.image?.url,
    vid: initial.video?.url,
  });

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

  const canSave = !!d.name.trim() && !!d.image;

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
            <Textarea
              rows={2}
              value={d.description}
              onChange={(e) => setD({ ...d, description: e.target.value })}
            />
          </div>
          <div>
            <Label>Body area</Label>
            <Select
              value={d.body_area || undefined}
              onValueChange={(v) => setD({ ...d, body_area: v })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select…" />
              </SelectTrigger>
              <SelectContent>
                {bodyAreaOptions.map((b) => (
                  <SelectItem key={b} value={b}>
                    {b}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Category</Label>
            <Select
              value={d.category || undefined}
              onValueChange={(v) => setD({ ...d, category: v })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select…" />
              </SelectTrigger>
              <SelectContent>
                {categoryOptions.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Default sets</Label>
            <Input
              type="number"
              value={d.default_sets}
              onChange={(e) => setD({ ...d, default_sets: e.target.value })}
            />
          </div>
          <div>
            <Label>Default reps</Label>
            <Input
              type="number"
              value={d.default_reps}
              onChange={(e) => setD({ ...d, default_reps: e.target.value })}
            />
          </div>
          <div className="col-span-2">
            <Label>Default duration (s)</Label>
            <Input
              type="number"
              value={d.default_duration_seconds}
              onChange={(e) => setD({ ...d, default_duration_seconds: e.target.value })}
            />
          </div>

          <div className="col-span-2">
            <Label>
              Cover image <span className="text-destructive">*</span>
            </Label>
            <MediaUploader
              kind="image"
              value={d.image}
              onChange={(v) => setD({ ...d, image: v })}
              required
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Required. Shown as the preview thumbnail.
            </p>
          </div>

          <div className="col-span-2">
            <Label>
              Demo video <span className="text-xs text-muted-foreground">(optional)</span>
            </Label>
            <MediaUploader
              kind="video"
              value={d.video}
              onChange={(v) => setD({ ...d, video: v })}
            />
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
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => onSubmit(d)} disabled={submitting || !canSave}>
            {submitting ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
        {!d.image && (
          <p className="text-xs text-destructive text-right">Cover image is required.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
