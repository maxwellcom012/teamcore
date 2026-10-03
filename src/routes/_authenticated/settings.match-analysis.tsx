import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Plus, Trash2, ArrowUp, ArrowDown } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/error-state";
import { LoadingGrid } from "@/components/common/loading-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
import { ScrollArea } from "@/components/ui/scroll-area";
import { guardRoute } from "@/lib/module-guard";
import { qk } from "@/lib/query-keys";
import { useMatchEventConfigQuery } from "@/hooks/use-match-event-config";
import {
  deleteEventType,
  reorderEventTypes,
  setEventTypeFlags,
  upsertEventCategory,
  upsertEventType,
  type EventTypeInput,
} from "@/lib/matches/event-config.functions";
import { EVENT_ICONS } from "@/components/matches/tagging/event-icons";
import { EVENT_COLOR_CHOICES } from "@/lib/matches/event-color-choices";
import { AnalysisDefaultsCard } from "@/components/matches/settings/analysis-defaults-card";
import {
  validateKey,
  type EventOutcomeRow,
  type EventTypeRow,
  type MatchEventConfig,
} from "@/lib/matches/event-config.shared";

export const Route = createFileRoute("/_authenticated/settings/match-analysis")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      module: "match_analysis",
      permission: ["match_analysis.settings", "settings.manage"],
    }),
  head: () => ({
    meta: [
      { title: "Match Analysis Settings | Shabana FC" },
      {
        name: "description",
        content:
          "Configure the events, categories and result options available in the Shabana FC match tagging workspace.",
      },
      { property: "og:title", content: "Match Analysis Settings | Shabana FC" },
      {
        property: "og:description",
        content: "Control the tagging event palette, shortcuts and result options.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MatchAnalysisSettingsPage,
  errorComponent: ({ error, reset }) => <ErrorState message={(error as Error).message} reset={reset} />,
  notFoundComponent: () => <ErrorState message="Page not found" />,
});

type OutcomeDraft = {
  value: string;
  label: string;
  is_enabled: boolean;
  description: string;
  meaning: MeaningKey;
  is_legacy: boolean;
};

/** Analytical meanings an administrator can attach to a result. Statistics read
 *  these, never the display label — labels can be renamed freely. */
const MEANING_OPTIONS = [
  { key: "goal", label: "Goal (scored)" },
  { key: "on_target", label: "On target" },
  { key: "off_target", label: "Off target / missed" },
  { key: "blocked", label: "Blocked" },
  { key: "successful", label: "Successful" },
  { key: "unsuccessful", label: "Unsuccessful" },
  { key: "recorded", label: "Recorded only (no success/failure)" },
] as const;

type MeaningKey = (typeof MEANING_OPTIONS)[number]["key"];

type MeaningFlags = {
  counts_as_success: boolean;
  counts_as_failure: boolean;
  counts_as_goal: boolean;
  counts_as_on_target: boolean;
  counts_as_blocked: boolean;
  is_positive: boolean;
  is_negative: boolean;
};

const MEANING_FLAGS: Record<MeaningKey, MeaningFlags> = {
  goal: {
    counts_as_success: true,
    counts_as_failure: false,
    counts_as_goal: true,
    counts_as_on_target: true,
    counts_as_blocked: false,
    is_positive: true,
    is_negative: false,
  },
  on_target: {
    counts_as_success: true,
    counts_as_failure: false,
    counts_as_goal: false,
    counts_as_on_target: true,
    counts_as_blocked: false,
    is_positive: true,
    is_negative: false,
  },
  off_target: {
    counts_as_success: false,
    counts_as_failure: true,
    counts_as_goal: false,
    counts_as_on_target: false,
    counts_as_blocked: false,
    is_positive: false,
    is_negative: true,
  },
  blocked: {
    counts_as_success: false,
    counts_as_failure: true,
    counts_as_goal: false,
    counts_as_on_target: false,
    counts_as_blocked: true,
    is_positive: false,
    is_negative: true,
  },
  successful: {
    counts_as_success: true,
    counts_as_failure: false,
    counts_as_goal: false,
    counts_as_on_target: false,
    counts_as_blocked: false,
    is_positive: true,
    is_negative: false,
  },
  unsuccessful: {
    counts_as_success: false,
    counts_as_failure: true,
    counts_as_goal: false,
    counts_as_on_target: false,
    counts_as_blocked: false,
    is_positive: false,
    is_negative: true,
  },
  recorded: {
    counts_as_success: false,
    counts_as_failure: false,
    counts_as_goal: false,
    counts_as_on_target: false,
    counts_as_blocked: false,
    is_positive: false,
    is_negative: false,
  },
};

/** Read the persisted flags back into the single meaning the UI shows. */
function meaningOf(o: EventOutcomeRow): MeaningKey {
  if (o.counts_as_goal) return "goal";
  if (o.counts_as_blocked) return "blocked";
  if (o.counts_as_on_target) return "on_target";
  if (o.counts_as_failure) return o.value === "off_target" ? "off_target" : "unsuccessful";
  if (o.counts_as_success) return "successful";
  return "recorded";
}

type Draft = {
  key: string;
  label: string;
  category_key: string;
  hotkey: string;
  is_enabled: boolean;
  is_visible: boolean;
  needs_start: boolean;
  needs_end: boolean;
  needs_receiver: boolean;
  needs_player: boolean;
  needs_notes: boolean;
  outcome_required: boolean;
  supports_sequence: boolean;
  icon_key: string;
  color_class: string;
  outcomes: OutcomeDraft[];
  isNew: boolean;
  is_system: boolean;
};

function toDraft(row: EventTypeRow, config: MatchEventConfig): Draft {
  return {
    key: row.key,
    label: row.label,
    category_key: row.category_key,
    hotkey: row.hotkey ?? "",
    is_enabled: row.is_enabled,
    is_visible: row.is_visible,
    needs_start: row.needs_start,
    needs_end: row.needs_end,
    needs_receiver: row.needs_receiver,
    needs_player: row.needs_player,
    needs_notes: row.needs_notes,
    outcome_required: row.outcome_required,
    supports_sequence: row.supports_sequence,
    icon_key: row.icon_key ?? "",
    color_class: row.color_class ?? EVENT_COLOR_CHOICES[0]!.value,
    outcomes: config.outcomes
      .filter((o) => o.event_type_key === row.key)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((o) => ({
        value: o.value,
        label: o.label,
        is_enabled: o.is_enabled,
        description: o.description ?? "",
        meaning: meaningOf(o),
        is_legacy: !!o.is_legacy,
      })),
    isNew: false,
    is_system: row.is_system,
  };
}

function emptyDraft(categoryKey: string): Draft {
  return {
    key: "",
    label: "",
    category_key: categoryKey,
    hotkey: "",
    is_enabled: true,
    is_visible: true,
    needs_start: true,
    needs_end: false,
    needs_receiver: false,
    needs_player: true,
    needs_notes: false,
    outcome_required: false,
    supports_sequence: false,
    icon_key: "",
    color_class: EVENT_COLOR_CHOICES[0]!.value,
    outcomes: [],
    isNew: true,
    is_system: false,
  };
}

function MatchAnalysisSettingsPage() {
  const qc = useQueryClient();
  const { data: config, isLoading, error } = useMatchEventConfigQuery();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [newCategory, setNewCategory] = useState("");

  const invalidate = () => qc.invalidateQueries({ queryKey: qk.matches.eventConfig });

  const save = useMutation({
    mutationFn: (input: EventTypeInput) => upsertEventType({ data: input }),
    onSuccess: () => {
      invalidate();
      setDraft(null);
      toast.success("Event saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const flags = useMutation({
    mutationFn: (v: { key: string; is_enabled?: boolean; is_visible?: boolean }) =>
      setEventTypeFlags({ data: v }),
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (key: string) => deleteEventType({ data: { key } }),
    onSuccess: () => {
      invalidate();
      toast.success("Event deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const reorder = useMutation({
    mutationFn: (keys: string[]) => reorderEventTypes({ data: { keys } }),
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  });

  const addCategory = useMutation({
    mutationFn: (label: string) =>
      upsertEventCategory({
        data: { key: label.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_"), label: label.trim() },
      }),
    onSuccess: () => {
      invalidate();
      setNewCategory("");
      toast.success("Category added");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const grouped = useMemo(() => {
    if (!config) return [];
    return config.categories
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((c) => ({
        category: c,
        types: config.types
          .filter((t) => t.category_key === c.key)
          .sort((a, b) => a.sort_order - b.sort_order),
      }));
  }, [config]);

  if (isLoading) return <LoadingGrid />;
  if (error) return <ErrorState message={(error as Error).message} />;
  if (!config) return null;

  const orderedKeys = grouped.flatMap((g) => g.types.map((t) => t.key));

  const move = (key: string, dir: -1 | 1) => {
    const i = orderedKeys.indexOf(key);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= orderedKeys.length) return;
    const next = [...orderedKeys];
    const a = next[i]!;
    next[i] = next[j]!;
    next[j] = a;
    reorder.mutate(next);
  };

  return (
    <div className="space-y-6 pb-16">
      <PageHeader
        title="Match Analysis Settings"
        description="Control which events analysts can tag, their shortcuts, requirements and result options. The tagging engine itself is unchanged."
      />

      <AnalysisDefaultsCard />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle className="text-base">Categories</CardTitle>
          <div className="flex items-center gap-2">
            <Input
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="New category name"
              className="h-9 w-44"
            />
            <Button
              size="sm"
              disabled={!newCategory.trim() || addCategory.isPending}
              onClick={() => addCategory.mutate(newCategory)}
            >
              Add
            </Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {config.categories.map((c) => (
            <Badge key={c.key} variant="secondary">
              {c.label}
              {c.is_system ? " · built-in" : ""}
            </Badge>
          ))}
        </CardContent>
      </Card>

      {grouped.map(({ category, types }) => (
        <Card key={category.key}>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle className="text-base">{category.label}</CardTitle>
            <Button size="sm" variant="outline" onClick={() => setDraft(emptyDraft(category.key))}>
              <Plus className="mr-1 h-4 w-4" /> Add event
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {types.length === 0 && (
              <p className="text-muted-foreground text-sm">No events in this category yet.</p>
            )}
            {types.map((t) => (
              <div
                key={t.key}
                className="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm"
              >
                <div className="min-w-40 flex-1">
                  <div className="flex items-center gap-2 font-medium">
                    {t.label}
                    {t.hotkey && (
                      <Badge variant="outline" className="uppercase">
                        {t.hotkey}
                      </Badge>
                    )}
                    {t.is_system && <Badge variant="secondary">built-in</Badge>}
                  </div>
                  <div className="text-muted-foreground text-xs">
                    {t.key} · {t.needs_start ? "start point" : "no start"}
                    {t.needs_end ? " + end point" : ""}
                    {t.needs_receiver ? " + receiver" : ""}
                    {t.needs_player ? " · player required" : " · no player"}
                    {t.needs_notes ? " · notes" : ""}
                    {t.supports_sequence ? " · sequence" : ""}
                    {t.outcome_required ? " · result required" : " · result optional"}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Label className="text-xs">In palette</Label>
                  <Switch
                    checked={t.is_enabled && t.is_visible}
                    onCheckedChange={(v) =>
                      flags.mutate({ key: t.key, is_enabled: v, is_visible: v })
                    }
                  />
                </div>

                <div className="flex items-center gap-1">
                  <Button size="icon" variant="ghost" onClick={() => move(t.key, -1)}>
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => move(t.key, 1)}>
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setDraft(toDraft(t, config))}>
                    Edit
                  </Button>
                  {!t.is_system && (
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => remove.mutate(t.key)}
                      disabled={remove.isPending}
                    >
                      <Trash2 className="text-destructive h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ))}

      <EventDialog
        draft={draft}
        categories={config.categories.map((c) => ({ key: c.key, label: c.label }))}
        onClose={() => setDraft(null)}
        onSave={(d) => {
          const keyError = validateKey(d.key);
          if (keyError) return toast.error(keyError);
          if (!d.label.trim()) return toast.error("Event name is required");
          save.mutate({
            key: d.key,
            label: d.label,
            category_key: d.category_key,
            is_enabled: d.is_enabled,
            is_visible: d.is_visible,
            hotkey: d.hotkey || null,
            needs_start: d.needs_start,
            needs_end: d.needs_end,
            needs_receiver: d.needs_receiver,
            needs_player: d.needs_player,
            needs_notes: d.needs_notes,
            outcome_required: d.outcome_required && d.outcomes.length > 0,
            supports_sequence: d.supports_sequence,
            icon_key: d.icon_key || null,
            color_class: d.color_class,
            outcomes: d.outcomes.map((o) => ({
              value: o.value,
              label: o.label,
              is_enabled: o.is_enabled,
              description: o.description || null,
              is_legacy: o.is_legacy,
              counts_as_attempt: true,
              ...MEANING_FLAGS[o.meaning],
            })),
          });
        }}
        saving={save.isPending}
      />
    </div>
  );
}

function EventDialog({
  draft,
  categories,
  onClose,
  onSave,
  saving,
}: {
  draft: Draft | null;
  categories: { key: string; label: string }[];
  onClose: () => void;
  onSave: (d: Draft) => void;
  saving: boolean;
}) {
  const [local, setLocal] = useState<Draft | null>(draft);
  const [seed, setSeed] = useState<Draft | null>(draft);
  if (draft !== seed) {
    setSeed(draft);
    setLocal(draft);
  }
  if (!local) return null;

  const patch = (p: Partial<Draft>) => setLocal({ ...local, ...p });

  return (
    <Dialog open={!!draft} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{local.isNew ? "New event" : `Edit ${local.label}`}</DialogTitle>
          <DialogDescription>
            Requirements decide what the tagger asks for. Results are optional — leave them empty to
            record the event with no result.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="-mx-2 flex-1 px-2">
          <div className="space-y-4 py-1">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Name</Label>
                <Input value={local.label} onChange={(e) => patch({ label: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Key</Label>
                <Input
                  value={local.key}
                  disabled={!local.isNew}
                  onChange={(e) => patch({ key: e.target.value.toLowerCase() })}
                  placeholder="second_ball_won"
                />
              </div>
              <div className="space-y-1">
                <Label>Category</Label>
                <Select
                  value={local.category_key}
                  onValueChange={(v) => patch({ category_key: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c.key} value={c.key}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Keyboard shortcut</Label>
                <Input
                  value={local.hotkey}
                  maxLength={1}
                  onChange={(e) => patch({ hotkey: e.target.value.toLowerCase() })}
                  placeholder="optional"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Icon</Label>
                <Select
                  value={local.icon_key || "__default"}
                  onValueChange={(v) => patch({ icon_key: v === "__default" ? "" : v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__default">Default for this event</SelectItem>
                    {Object.keys(EVENT_ICONS)
                      .sort()
                      .map((k) => (
                        <SelectItem key={k} value={k}>
                          {k.replace(/_/g, " ")}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Colour</Label>
                <Select value={local.color_class} onValueChange={(v) => patch({ color_class: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EVENT_COLOR_CHOICES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ["needs_start", "Start point on pitch"],
                  ["needs_end", "End point on pitch"],
                  ["needs_receiver", "Receiving player"],
                  ["needs_player", "Player required"],
                  ["needs_notes", "Notes required"],
                  ["supports_sequence", "Supports sequence tagging"],
                  ["is_enabled", "Enabled"],
                  ["is_visible", "Visible in palette"],
                ] as const
              ).map(([field, label]) => (
                <label key={field} className="flex items-center justify-between rounded border p-2">
                  <span className="text-sm">{label}</span>
                  <Switch
                    checked={local[field]}
                    onCheckedChange={(v) => patch({ [field]: v } as Partial<Draft>)}
                  />
                </label>
              ))}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Result options</Label>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    patch({
                      outcomes: [
                        ...local.outcomes,
                        {
                          value: "",
                          label: "",
                          is_enabled: true,
                          description: "",
                          meaning: "successful" as MeaningKey,
                          is_legacy: false,
                        },
                      ],
                    })
                  }
                >
                  <Plus className="mr-1 h-4 w-4" /> Add result
                </Button>
              </div>
              {local.outcomes.length === 0 ? (
                <p className="text-muted-foreground text-xs">
                  No results — the event is recorded as-is and the tagger never sees a result step.
                </p>
              ) : (
                <label className="flex items-center justify-between rounded border p-2">
                  <span className="text-sm">Tagger must choose a result</span>
                  <Switch
                    checked={local.outcome_required}
                    onCheckedChange={(v) => patch({ outcome_required: v })}
                  />
                </label>
              )}
              {local.outcomes.map((o, i) => (
                <div key={i} className="space-y-2 rounded border p-2">
                  <div className="flex items-center gap-2">
                  <Input
                    className="w-36"
                    value={o.value}
                    placeholder="value_key"
                    onChange={(e) => {
                      const next = [...local.outcomes];
                      next[i] = { ...o, value: e.target.value.toLowerCase() };
                      patch({ outcomes: next });
                    }}
                  />
                  <Input
                    value={o.label}
                    placeholder="Display label"
                    onChange={(e) => {
                      const next = [...local.outcomes];
                      next[i] = { ...o, label: e.target.value };
                      patch({ outcomes: next });
                    }}
                  />
                  <Switch
                    checked={o.is_enabled}
                    onCheckedChange={(v) => {
                      const next = [...local.outcomes];
                      next[i] = { ...o, is_enabled: v };
                      patch({ outcomes: next });
                    }}
                  />
                  <Button
                    size="icon"
                    variant="ghost"
                    disabled={i === 0}
                    onClick={() => {
                      const next = [...local.outcomes];
                      const prev = next[i - 1]!;
                      next[i - 1] = next[i]!;
                      next[i] = prev;
                      patch({ outcomes: next });
                    }}
                  >
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    disabled={i === local.outcomes.length - 1}
                    onClick={() => {
                      const next = [...local.outcomes];
                      const after = next[i + 1]!;
                      next[i + 1] = next[i]!;
                      next[i] = after;
                      patch({ outcomes: next });
                    }}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() =>
                      patch({ outcomes: local.outcomes.filter((_, idx) => idx !== i) })
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      value={o.meaning}
                      onValueChange={(v) => {
                        const next = [...local.outcomes];
                        next[i] = { ...o, meaning: v as MeaningKey };
                        patch({ outcomes: next });
                      }}
                    >
                      <SelectTrigger className="w-56">
                        <SelectValue placeholder="What this result means" />
                      </SelectTrigger>
                      <SelectContent>
                        {MEANING_OPTIONS.map((m) => (
                          <SelectItem key={m.key} value={m.key}>
                            {m.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input
                      className="min-w-40 flex-1"
                      value={o.description}
                      placeholder="Description (optional, shown as help text)"
                      onChange={(e) => {
                        const next = [...local.outcomes];
                        next[i] = { ...o, description: e.target.value };
                        patch({ outcomes: next });
                      }}
                    />
                    <label className="text-muted-foreground flex items-center gap-2 text-xs">
                      Historical
                      <Switch
                        checked={o.is_legacy}
                        onCheckedChange={(v) => {
                          const next = [...local.outcomes];
                          next[i] = { ...o, is_legacy: v };
                          patch({ outcomes: next });
                        }}
                      />
                    </label>
                  </div>
                  {o.is_legacy ? (
                    <p className="text-muted-foreground text-xs">
                      Kept so already-tagged events stay readable. Turn its switch off above to
                      hide it from taggers — statistics keep counting it with the meaning set here.
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </ScrollArea>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => onSave(local)} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save event
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
