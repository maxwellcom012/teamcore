import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Loader2, Save, Settings } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/error-state";
import { LoadingRows } from "@/components/common/loading-state";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getSiteSettings, updateSiteSetting, type SiteSetting } from "@/lib/settings.functions";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/site-settings")({
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "settings.manage" }),
  component: SiteSettingsPage,
  errorComponent: ({ error, reset }) => <ErrorState message={error.message} reset={reset} />,
});

/* ---------- Field spec ---------- */

type FieldKind =
  | { type: "text"; placeholder?: string; maxLength?: number }
  | { type: "email" }
  | { type: "url" }
  | { type: "number"; min?: number; max?: number; step?: number }
  | { type: "boolean" }
  | { type: "select"; options: { value: string; label: string }[] }
  | { type: "time" }
  // wrapped numeric like {hours: 48}
  | { type: "wrapped-number"; wrapperKey: string; min?: number; max?: number }
  // wrapped time range like {start:'22:00', end:'07:00'}
  | { type: "time-range"; startKey: string; endKey: string }
  | { type: "json" };

type FieldSpec = {
  label: string;
  help?: string;
  kind: FieldKind;
};

const CATEGORY_LABELS: Record<string, { title: string; description: string }> = {
  club: {
    title: "Club branding & contact",
    description: "Displayed across the sidebar, invoices and shareable pages.",
  },
  system: {
    title: "System defaults",
    description: "Locale, week start, wellness window and training-load rules.",
  },
  notifications_behavior: {
    title: "Notifications behavior",
    description: "Global switches that gate every outgoing notification.",
  },
};

const CATEGORY_ORDER = ["club", "system", "notifications_behavior"];

const FIELD_SPECS: Record<string, FieldSpec> = {
  "club.name": { label: "Club name", help: "Full public name shown in headers.", kind: { type: "text", maxLength: 120 } },
  "club.short_name": { label: "Short name", help: "Abbreviation used in the sidebar badge.", kind: { type: "text", maxLength: 8 } },
  "club.tagline": { label: "Tagline", help: "Line shown under the club name in the sidebar.", kind: { type: "text", maxLength: 60 } },
  "club.email": { label: "Contact email", kind: { type: "email" } },
  "club.phone": { label: "Contact phone", kind: { type: "text", maxLength: 40 } },
  "club.logo_url": { label: "Logo URL", help: "Public URL of the club logo (square PNG recommended).", kind: { type: "url" } },

  "system.language": {
    label: "Language",
    kind: {
      type: "select",
      options: [
        { value: "en", label: "English" },
        { value: "ar", label: "العربية" },
      ],
    },
  },
  "system.timezone": { label: "Timezone", help: "IANA timezone, e.g. Europe/London.", kind: { type: "text" } },
  "system.date_format": {
    label: "Date format",
    kind: {
      type: "select",
      options: [
        { value: "YYYY-MM-DD", label: "YYYY-MM-DD" },
        { value: "DD/MM/YYYY", label: "DD/MM/YYYY" },
        { value: "MM/DD/YYYY", label: "MM/DD/YYYY" },
      ],
    },
  },
  "system.week_start": {
    label: "Week start",
    kind: {
      type: "select",
      options: [
        { value: "0", label: "Sunday" },
        { value: "1", label: "Monday" },
        { value: "6", label: "Saturday" },
      ],
    },
  },
  "system.training_load_edit_window_hours": {
    label: "RPE edit window (hours)",
    help: "Hours a player may edit their own RPE after first submission.",
    kind: { type: "wrapped-number", wrapperKey: "hours", min: 0, max: 168 },
  },
  "system.training_load_submission_days": {
    label: "RPE submission window (days)",
    help: "Maximum age of a session a player may submit RPE for.",
    kind: { type: "wrapped-number", wrapperKey: "days", min: 1, max: 90 },
  },
  "system.wellness_window": {
    label: "Wellness submission window",
    help: "Local time range within which players can submit wellness.",
    kind: { type: "time-range", startKey: "start_time", endKey: "end_time" },
  },
  "system.wellness_scoring": {
    label: "Wellness scoring config",
    help: "Advanced JSON configuration for the scoring formula.",
    kind: { type: "json" },
  },

  "notifications_behavior.push_enabled": { label: "Push notifications", help: "Global master switch for push delivery.", kind: { type: "boolean" } },
  "notifications_behavior.persistent_enabled": { label: "Persistent notifications", help: "Keep notifications visible until acknowledged.", kind: { type: "boolean" } },
  "notifications_behavior.sound_enabled": { label: "Sound", kind: { type: "boolean" } },
  "notifications_behavior.vibration_enabled": { label: "Vibration", kind: { type: "boolean" } },
  "notifications_behavior.quiet_hours": {
    label: "Quiet hours",
    help: "No notifications are delivered during this range.",
    kind: { type: "time-range", startKey: "start", endKey: "end" },
  },
};

function specFor(s: SiteSetting): FieldSpec {
  return (
    FIELD_SPECS[`${s.category}.${s.key}`] ?? {
      label: s.key,
      help: s.description ?? undefined,
      kind: { type: "json" },
    }
  );
}

/* ---------- Page ---------- */

function SiteSettingsPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: qk.settings.site,
    queryFn: () => getSiteSettings(),
  });

  const grouped = useMemo(() => {
    const map = new Map<string, SiteSetting[]>();
    (data ?? []).forEach((s) => {
      const list = map.get(s.category) ?? [];
      list.push(s);
      map.set(s.category, list);
    });
    return map;
  }, [data]);

  const orderedCategories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    CATEGORY_ORDER.forEach((c) => {
      if (grouped.has(c)) {
        list.push(c);
        seen.add(c);
      }
    });
    Array.from(grouped.keys()).forEach((c) => {
      if (!seen.has(c)) list.push(c);
    });
    return list;
  }, [grouped]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Administration"
        title="Site Settings"
        description="Configure branding, locale, contact and feature flags."
      />

      {isLoading ? (
        <LoadingRows />
      ) : error ? (
        <ErrorState message={(error as Error).message} />
      ) : !data?.length ? (
        <EmptyState
          icon={Settings}
          title="No settings configured"
          description="Seed defaults will appear here once your platform is initialized."
        />
      ) : (
        orderedCategories.map((category) => {
          const meta = CATEGORY_LABELS[category] ?? {
            title: category.replace(/_/g, " "),
            description: "",
          };
          return (
            <Card key={category} className="shadow-card">
              <CardHeader>
                <CardTitle className="font-display capitalize">{meta.title}</CardTitle>
                {meta.description && <CardDescription>{meta.description}</CardDescription>}
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                {(grouped.get(category) ?? []).map((s) => (
                  <SettingField key={s.id} setting={s} />
                ))}
              </CardContent>
            </Card>
          );
        })
      )}
    </div>
  );
}

/* ---------- Field renderer ---------- */

function SettingField({ setting }: { setting: SiteSetting }) {
  const qc = useQueryClient();
  const spec = specFor(setting);
  const [value, setValue] = useState<unknown>(setting.value);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setValue(setting.value);
    setError(null);
  }, [setting.id, setting.value]);

  const dirty = useMemo(
    () => JSON.stringify(value) !== JSON.stringify(setting.value),
    [value, setting.value],
  );

  const save = useMutation({
    mutationFn: (payload: unknown) =>
      updateSiteSetting({ data: { id: setting.id, value: payload } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.settings.site });
      qc.invalidateQueries({ queryKey: qk.settings.trainingLoad });
      qc.invalidateQueries({ queryKey: qk.srpe.all });
      toast.success(`Updated ${spec.label}`);
    },
    onError: (e) => toast.error((e as Error).message),
  });

  function commit(nextValue: unknown, opts?: { autosave?: boolean }) {
    const validation = validate(spec.kind, nextValue);
    setError(validation ?? null);
    if (validation) return;
    if (opts?.autosave) save.mutate(nextValue);
  }

  const help = spec.help ?? setting.description ?? undefined;
  const showSave = spec.kind.type !== "boolean";

  return (
    <div className="grid grid-cols-1 items-start gap-3 rounded-lg border border-border p-3 md:grid-cols-[240px_1fr_auto]">
      <div>
        <Label className="text-sm font-medium">{spec.label}</Label>
        <p className="mt-0.5 font-mono text-[10px] text-muted-foreground/70">{setting.key}</p>
        {help && <p className="mt-1 text-xs text-muted-foreground">{help}</p>}
      </div>
      <div className="w-full space-y-1">
        <Control
          kind={spec.kind}
          value={value}
          onChange={(v) => {
            setValue(v);
            setError(validate(spec.kind, v));
          }}
          onCommit={(v) => commit(v, { autosave: spec.kind.type === "boolean" })}
        />
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
      <div className="flex items-center justify-end gap-2">
        {save.isPending ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        ) : showSave ? (
          <Button
            size="sm"
            variant={dirty ? "default" : "outline"}
            disabled={!dirty || !!error || save.isPending}
            onClick={() => commit(value, { autosave: true })}
          >
            <Save className="mr-1 h-3.5 w-3.5" />
            Save
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/* ---------- Validators + Control ---------- */

function validate(kind: FieldKind, value: unknown): string | null {
  switch (kind.type) {
    case "text":
      if (value != null && typeof value !== "string") return "Must be text";
      if (kind.maxLength && typeof value === "string" && value.length > kind.maxLength)
        return `Max ${kind.maxLength} characters`;
      return null;
    case "email":
      if (value == null || value === "") return null;
      if (typeof value !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
        return "Invalid email";
      return null;
    case "url":
      if (value == null || value === "") return null;
      if (typeof value !== "string") return "Invalid URL";
      try {
        new URL(value);
        return null;
      } catch {
        return "Invalid URL";
      }
    case "number":
      if (typeof value !== "number" || Number.isNaN(value)) return "Must be a number";
      if (kind.min != null && value < kind.min) return `Min ${kind.min}`;
      if (kind.max != null && value > kind.max) return `Max ${kind.max}`;
      return null;
    case "wrapped-number": {
      const inner = (value as Record<string, unknown> | null)?.[kind.wrapperKey];
      if (typeof inner !== "number" || Number.isNaN(inner)) return "Must be a number";
      if (kind.min != null && inner < kind.min) return `Min ${kind.min}`;
      if (kind.max != null && inner > kind.max) return `Max ${kind.max}`;
      return null;
    }
    case "time-range": {
      const v = value as Record<string, unknown> | null;
      const start = v?.[kind.startKey];
      const end = v?.[kind.endKey];
      if (typeof start !== "string" || !/^\d{2}:\d{2}$/.test(start)) return "Start time HH:MM";
      if (typeof end !== "string" || !/^\d{2}:\d{2}$/.test(end)) return "End time HH:MM";
      return null;
    }
    case "select":
    case "boolean":
    case "time":
      return null;
    case "json":
      return null;
  }
}

function Control({
  kind,
  value,
  onChange,
  onCommit,
}: {
  kind: FieldKind;
  value: unknown;
  onChange: (v: unknown) => void;
  onCommit: (v: unknown) => void;
}) {
  switch (kind.type) {
    case "boolean":
      return (
        <Switch
          checked={Boolean(value)}
          onCheckedChange={(v) => {
            onChange(v);
            onCommit(v);
          }}
        />
      );
    case "number":
      return (
        <Input
          type="number"
          min={kind.min}
          max={kind.max}
          step={kind.step ?? 1}
          value={typeof value === "number" ? value : ""}
          onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        />
      );
    case "wrapped-number": {
      const inner = (value as Record<string, unknown> | null)?.[kind.wrapperKey];
      return (
        <Input
          type="number"
          min={kind.min}
          max={kind.max}
          value={typeof inner === "number" ? inner : ""}
          onChange={(e) => {
            const n = e.target.value === "" ? null : Number(e.target.value);
            onChange({ ...(value as object | null), [kind.wrapperKey]: n });
          }}
        />
      );
    }
    case "select":
      return (
        <Select
          value={value == null ? "" : String(value)}
          onValueChange={(v) => {
            const parsed = /^-?\d+$/.test(v) ? Number(v) : v;
            onChange(parsed);
            onCommit(parsed);
          }}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {kind.options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    case "email":
    case "url":
    case "text":
      return (
        <Input
          type={kind.type === "email" ? "email" : kind.type === "url" ? "url" : "text"}
          value={typeof value === "string" ? value : value == null ? "" : String(value)}
          maxLength={kind.type === "text" ? kind.maxLength : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "time":
      return (
        <Input
          type="time"
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "time-range": {
      const v = (value as Record<string, unknown> | null) ?? {};
      const start = typeof v[kind.startKey] === "string" ? (v[kind.startKey] as string) : "";
      const end = typeof v[kind.endKey] === "string" ? (v[kind.endKey] as string) : "";
      return (
        <div className="flex items-center gap-2">
          <Input
            type="time"
            value={start}
            onChange={(e) => onChange({ ...v, [kind.startKey]: e.target.value })}
          />
          <span className="text-xs text-muted-foreground">to</span>
          <Input
            type="time"
            value={end}
            onChange={(e) => onChange({ ...v, [kind.endKey]: e.target.value })}
          />
        </div>
      );
    }
    case "json": {
      const text =
        typeof value === "string" ? value : JSON.stringify(value ?? null, null, 2);
      return (
        <Textarea
          className="font-mono text-xs"
          rows={6}
          defaultValue={text}
          onBlur={(e) => {
            try {
              onChange(JSON.parse(e.target.value));
            } catch {
              toast.error("Invalid JSON");
            }
          }}
        />
      );
    }
  }
}
