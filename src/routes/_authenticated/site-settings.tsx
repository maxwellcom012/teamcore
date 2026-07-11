import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Loader2, Save, Settings, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/error-state";
import { LoadingRows } from "@/components/common/loading-state";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
  component: ClubSettingsPage,
  errorComponent: ({ error, reset }) => <ErrorState message={error.message} reset={reset} />,
});

/* ---------- Field spec ---------- */

type FieldKind =
  | { type: "text"; placeholder?: string; maxLength?: number }
  | { type: "email" }
  | { type: "url" }
  | { type: "color" }
  | { type: "select"; options: { value: string; label: string }[] }
  | { type: "time-range"; startKey: string; endKey: string };

type FieldSpec = {
  label: string;
  help?: string;
  kind: FieldKind;
};

// Only fields intended for club administrators. All other seeded settings
// (language, wellness_scoring, training-load windows, notification device
// toggles) are intentionally hidden from this page and live in their own
// module settings screens (or /preferences / /mobile-app).
const FIELD_SPECS: Record<string, FieldSpec> = {
  "club.name": {
    label: "Club name",
    help: "Displayed across headers, invoices, and shared pages.",
    kind: { type: "text", maxLength: 120 },
  },
  "club.short_name": {
    label: "Short name",
    help: "Abbreviation used in the sidebar badge (up to 8 characters).",
    kind: { type: "text", maxLength: 8 },
  },
  "club.tagline": {
    label: "Tagline",
    help: "Line shown under the club name in the sidebar.",
    kind: { type: "text", maxLength: 60 },
  },
  "club.email": {
    label: "Contact email",
    help: "Main contact address for players and parents.",
    kind: { type: "email" },
  },
  "club.phone": {
    label: "Contact phone",
    help: "General enquiries phone number.",
    kind: { type: "text", maxLength: 40 },
  },
  "club.logo_url": {
    label: "Logo",
    help: "Public URL of the club crest (square PNG recommended).",
    kind: { type: "url" },
  },
  "club.primary_color": {
    label: "Primary color",
    help: "Used for accents, highlights, and shared badges.",
    kind: { type: "color" },
  },
  "system.timezone": {
    label: "Timezone",
    help: "IANA timezone, e.g. Europe/London. Used to compute match weeks.",
    kind: { type: "text" },
  },
  "system.date_format": {
    label: "Date format",
    help: "How dates are shown across the platform.",
    kind: {
      type: "select",
      options: [
        { value: "YYYY-MM-DD", label: "YYYY-MM-DD (2026-07-11)" },
        { value: "DD/MM/YYYY", label: "DD/MM/YYYY (11/07/2026)" },
        { value: "MM/DD/YYYY", label: "MM/DD/YYYY (07/11/2026)" },
      ],
    },
  },
  "system.week_start": {
    label: "Week start",
    help: "First day of the training week in reports and calendars.",
    kind: {
      type: "select",
      options: [
        { value: "0", label: "Sunday" },
        { value: "1", label: "Monday" },
        { value: "6", label: "Saturday" },
      ],
    },
  },
  "notifications_behavior.quiet_hours": {
    label: "Club-wide quiet hours",
    help: "Notifications are held for delivery outside this daily window.",
    kind: { type: "time-range", startKey: "start", endKey: "end" },
  },
};

const IDENTITY_KEYS = [
  "club.logo_url",
  "club.name",
  "club.short_name",
  "club.tagline",
  "club.email",
  "club.phone",
  "club.primary_color",
];
const LOCALE_KEYS = ["system.timezone", "system.date_format", "system.week_start"];
const NOTIF_KEYS = ["notifications_behavior.quiet_hours"];

function specFor(s: SiteSetting): FieldSpec | null {
  return FIELD_SPECS[`${s.category}.${s.key}`] ?? null;
}

/* ---------- Page ---------- */

function ClubSettingsPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: qk.settings.site,
    queryFn: () => getSiteSettings(),
  });

  const byKey = useMemo(() => {
    const map = new Map<string, SiteSetting>();
    (data ?? []).forEach((s) => map.set(`${s.category}.${s.key}`, s));
    return map;
  }, [data]);

  const pick = (keys: string[]) =>
    keys.map((k) => byKey.get(k)).filter((s): s is SiteSetting => !!s && !!specFor(s));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Administration"
        title="Club Settings"
        description="Manage how your club is presented and how the platform's calendar and communications behave."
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
        <>
          <SectionCard
            title="Club identity"
            description="Branding and contact details shown across the platform."
            settings={pick(IDENTITY_KEYS)}
          />
          <SectionCard
            title="Calendar & locale"
            description="How dates, weeks, and time zones are interpreted."
            settings={pick(LOCALE_KEYS)}
          />
          <SectionCard
            title="Notifications policy"
            description="Organization-wide rules that apply to every outgoing message."
            settings={pick(NOTIF_KEYS)}
          >
            <RoadmapCard
              title="Match-day announcements"
              body="Automatically send a match-day briefing to selected squads on fixture days."
            />
            <RoadmapCard
              title="Escalation window"
              body="If a player hasn't acknowledged a critical notification, escalate to their coach after a set period."
            />
          </SectionCard>
        </>
      )}
    </div>
  );
}

function SectionCard({
  title,
  description,
  settings,
  children,
}: {
  title: string;
  description: string;
  settings: SiteSetting[];
  children?: React.ReactNode;
}) {
  return (
    <Card className="shadow-card">
      <CardHeader>
        <CardTitle className="font-display">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {settings.map((s) => (
          <SettingField key={s.id} setting={s} />
        ))}
        {children}
      </CardContent>
    </Card>
  );
}

function RoadmapCard({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-lg border border-dashed border-border/70 bg-muted/30 p-4 opacity-80">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-muted-foreground" />
        <p className="text-sm font-medium">{title}</p>
        <Badge variant="outline" className="ml-auto text-[10px] uppercase tracking-wide">
          Coming in a future release
        </Badge>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{body}</p>
    </div>
  );
}

/* ---------- Field renderer ---------- */

function SettingField({ setting }: { setting: SiteSetting }) {
  const qc = useQueryClient();
  const spec = specFor(setting)!;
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
      toast.success(`Updated ${spec.label}`);
    },
    onError: (e) => toast.error((e as Error).message),
  });

  function commit(nextValue: unknown) {
    const validation = validate(spec.kind, nextValue);
    setError(validation ?? null);
    if (validation) return;
    save.mutate(nextValue);
  }

  return (
    <div className="grid grid-cols-1 items-start gap-3 rounded-lg border border-border p-3 md:grid-cols-[240px_1fr_auto]">
      <div>
        <Label className="text-sm font-medium">{spec.label}</Label>
        {spec.help && <p className="mt-1 text-xs text-muted-foreground">{spec.help}</p>}
      </div>
      <div className="w-full space-y-1">
        <Control
          kind={spec.kind}
          value={value}
          onChange={(v) => {
            setValue(v);
            setError(validate(spec.kind, v));
          }}
        />
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
      <div className="flex items-center justify-end gap-2">
        {save.isPending ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        ) : (
          <Button
            size="sm"
            variant={dirty ? "default" : "outline"}
            disabled={!dirty || !!error || save.isPending}
            onClick={() => commit(value)}
          >
            <Save className="mr-1 h-3.5 w-3.5" />
            Save
          </Button>
        )}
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
    case "color":
      if (value == null || value === "") return null;
      if (typeof value !== "string" || !/^#[0-9a-fA-F]{6}$/.test(value))
        return "Use a hex color like #1a2b3c";
      return null;
    case "time-range": {
      const v = value as Record<string, unknown> | null;
      const start = v?.[kind.startKey];
      const end = v?.[kind.endKey];
      if (typeof start !== "string" || !/^\d{2}:\d{2}$/.test(start)) return "Start time HH:MM";
      if (typeof end !== "string" || !/^\d{2}:\d{2}$/.test(end)) return "End time HH:MM";
      return null;
    }
    case "select":
      return null;
  }
}

function Control({
  kind,
  value,
  onChange,
}: {
  kind: FieldKind;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  switch (kind.type) {
    case "select":
      return (
        <Select
          value={value == null ? "" : String(value)}
          onValueChange={(v) => {
            const parsed = /^-?\d+$/.test(v) ? Number(v) : v;
            onChange(parsed);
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
    case "color": {
      const s = typeof value === "string" ? value : "";
      return (
        <div className="flex items-center gap-2">
          <Input
            type="color"
            className="h-10 w-14 p-1"
            value={/^#[0-9a-fA-F]{6}$/.test(s) ? s : "#000000"}
            onChange={(e) => onChange(e.target.value)}
          />
          <Input
            type="text"
            placeholder="#1a2b3c"
            value={s}
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
      );
    }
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
  }
}
