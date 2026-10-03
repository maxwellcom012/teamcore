import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Save, Settings, Upload, X, Palette, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  getPublicAuthSettings,
  updateAuthSettings,
  type PublicAuthSettings,
} from "@/lib/public-branding.functions";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/error-state";
import { LoadingRows } from "@/components/common/loading-state";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  getSiteSettings,
  updateSiteSetting,
  upsertSiteSetting,
  uploadClubLogo,
  clearClubLogo,
  getClubLogoUrl,
  type SiteSetting,
} from "@/lib/settings.functions";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";
import { cn } from "@/lib/utils";
import { compressImage } from "@/lib/image-compress";
import { DataManagementCard } from "@/components/site-settings/data-management-card";

export const Route = createFileRoute("/_authenticated/site-settings")({
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "settings.manage" }),
  component: ClubSettingsPage,
  errorComponent: ({ error, reset }) => <ErrorState message={(error as Error).message} reset={reset} />,
});

type FieldKind =
  | { type: "text"; placeholder?: string; maxLength?: number }
  | { type: "email" }
  | { type: "tel" };

type FieldSpec = { label: string; help?: string; kind: FieldKind };

const FIELD_SPECS: Record<string, FieldSpec> = {
  "club.name": {
    label: "Club name",
    help: "Displayed across the sidebar, splash screen, and shared pages.",
    kind: { type: "text", maxLength: 120 },
  },
  "club.tagline": {
    label: "Tagline",
    help: "Short line shown under the club name.",
    kind: { type: "text", maxLength: 60 },
  },
  "club.slogan": {
    label: "Animated slogan",
    help: "Animated message shown on the opening screen and player dashboard. Leave blank to hide it.",
    kind: { type: "text", maxLength: 40 },
  },
  "club.email": {
    label: "Contact email",
    help: "Main contact address for players and parents.",
    kind: { type: "email" },
  },
  "club.phone": {
    label: "Contact phone",
    help: "General enquiries phone number.",
    kind: { type: "tel" },
  },
};

const IDENTITY_KEYS = ["club.name", "club.tagline", "club.slogan", "club.email", "club.phone"];

const THEMES: Array<{
  value: "pitch" | "midnight" | "sunset" | "ocean";
  label: string;
  description: string;
  swatches: string[];
}> = [
  {
    value: "pitch",
    label: "Pitch",
    description: "Classic charcoal + pitch green.",
    swatches: ["#0f1720", "#1f2937", "#2eb872"],
  },
  {
    value: "midnight",
    label: "Midnight",
    description: "Deep indigo with violet accents.",
    swatches: ["#141328", "#2a2555", "#8b6ff5"],
  },
  {
    value: "sunset",
    label: "Sunset",
    description: "Warm charcoal with amber highlights.",
    swatches: ["#1e1614", "#3a2620", "#f39a4b"],
  },
  {
    value: "ocean",
    label: "Ocean",
    description: "Cool navy with cyan accents.",
    swatches: ["#0f1a24", "#20344a", "#48c2d5"],
  },
];

function specFor(s: SiteSetting): FieldSpec | null {
  return FIELD_SPECS[`${s.category}.${s.key}`] ?? null;
}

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
    keys
      .map((compoundKey) => {
        const existing = byKey.get(compoundKey);
        if (existing) return existing;
        const [category, key] = compoundKey.split(".");
        if (category !== "club" || key !== "slogan") return null;
        return {
          id: "new:club.slogan",
          category,
          key,
          value: "TORE BOBE",
          description: "Animated slogan shown on the splash and player dashboard",
        } satisfies SiteSetting;
      })
      .filter((s): s is SiteSetting => !!s && !!specFor(s));

  const themeSetting = byKey.get("club.theme");
  const currentTheme = (typeof themeSetting?.value === "string" ? themeSetting.value : "pitch") as
    | "pitch"
    | "midnight"
    | "sunset"
    | "ocean";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Administration"
        title="Club Settings"
        description="Branding, identity and theme for your club."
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
          <LogoCard />
          <SectionCard
            title="Club identity"
            description="Branding and contact details shown across the platform."
            settings={pick(IDENTITY_KEYS)}
          />
          <ThemeCard currentTheme={currentTheme} settingId={themeSetting?.id ?? null} />
          <AuthSettingsCard />
          <DataManagementCard />
        </>
      )}
    </div>
  );
}

function AuthSettingsCard() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: qk.settings.auth,
    queryFn: () => getPublicAuthSettings(),
  });
  const [draft, setDraft] = useState<PublicAuthSettings | null>(null);
  useEffect(() => {
    if (data) setDraft(data);
  }, [data]);

  const save = useMutation({
    mutationFn: (patch: Partial<PublicAuthSettings>) => updateAuthSettings({ data: patch }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.settings.auth });
      toast.success("Auth settings saved");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  if (isLoading || !draft) {
    return (
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-display flex items-center gap-2">
            <ShieldCheck className="h-4 w-4" /> Sign-in & registration
          </CardTitle>
        </CardHeader>
        <CardContent>
          <LoadingRows />
        </CardContent>
      </Card>
    );
  }

  const dirty =
    !!data &&
    (draft.allow_signup !== data.allow_signup ||
      draft.allow_password_reset !== data.allow_password_reset ||
      draft.min_password_length !== data.min_password_length ||
      draft.maintenance_mode !== data.maintenance_mode ||
      (draft.sign_in_message ?? "") !== (data.sign_in_message ?? ""));

  return (
    <Card className="shadow-card">
      <CardHeader>
        <CardTitle className="font-display flex items-center gap-2">
          <ShieldCheck className="h-4 w-4" /> Sign-in & registration
        </CardTitle>
        <CardDescription>
          Control who can sign up, reset passwords, and what appears on the login page.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <ToggleRow
          label="Allow new sign-ups"
          help="When off, the Create account page is disabled."
          checked={draft.allow_signup}
          onChange={(v) => setDraft({ ...draft, allow_signup: v })}
        />
        <ToggleRow
          label="Allow password reset"
          help="Show the Forgot password link and email flow."
          checked={draft.allow_password_reset}
          onChange={(v) => setDraft({ ...draft, allow_password_reset: v })}
        />
        <ToggleRow
          label="Maintenance mode"
          help="Blocks new sign-ins and shows a maintenance banner."
          checked={draft.maintenance_mode}
          onChange={(v) => setDraft({ ...draft, maintenance_mode: v })}
        />
        <div className="grid grid-cols-1 items-start gap-3 rounded-lg border border-border p-3 md:grid-cols-[220px_1fr]">
          <div>
            <Label className="text-sm font-medium">Minimum password length</Label>
            <p className="mt-1 text-xs text-muted-foreground">Between 6 and 72 characters.</p>
          </div>
          <Input
            type="number"
            min={6}
            max={72}
            value={draft.min_password_length}
            onChange={(e) =>
              setDraft({
                ...draft,
                min_password_length: Math.max(6, Math.min(72, Number(e.target.value) || 8)),
              })
            }
          />
        </div>
        <div className="grid grid-cols-1 items-start gap-3 rounded-lg border border-border p-3 md:grid-cols-[220px_1fr]">
          <div>
            <Label className="text-sm font-medium">Sign-in banner message</Label>
            <p className="mt-1 text-xs text-muted-foreground">
              Optional notice shown above the sign-in form.
            </p>
          </div>
          <Textarea
            rows={2}
            value={draft.sign_in_message ?? ""}
            onChange={(e) => setDraft({ ...draft, sign_in_message: e.target.value })}
            placeholder="e.g. Welcome back — pre-season starts Aug 1."
          />
        </div>
        <div className="flex justify-end">
          <Button size="sm" disabled={!dirty || save.isPending} onClick={() => save.mutate(draft)}>
            {save.isPending ? (
              <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="mr-1 h-3.5 w-3.5" />
            )}
            Save
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function ToggleRow({
  label,
  help,
  checked,
  onChange,
}: {
  label: string;
  help: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-3">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{help}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

function SectionCard({
  title,
  description,
  settings,
}: {
  title: string;
  description: string;
  settings: SiteSetting[];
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
      </CardContent>
    </Card>
  );
}

function SettingField({ setting }: { setting: SiteSetting }) {
  const qc = useQueryClient();
  const spec = specFor(setting)!;
  const [value, setValue] = useState<string>(
    typeof setting.value === "string" ? setting.value : "",
  );
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setValue(typeof setting.value === "string" ? setting.value : "");
    setErr(null);
  }, [setting.id, setting.value]);

  const dirty = value !== (typeof setting.value === "string" ? setting.value : "");

  const save = useMutation({
    mutationFn: (payload: string) =>
      setting.id.startsWith("new:")
        ? upsertSiteSetting({
            data: {
              category: "club",
              key: setting.key,
              value: payload,
              description: setting.description ?? undefined,
            },
          })
        : updateSiteSetting({ data: { id: setting.id, value: payload } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["settings"] });
      toast.success(`Updated ${spec.label}`);
    },
    onError: (e) => toast.error((e as Error).message),
  });

  function validate(v: string): string | null {
    if (spec.kind.type === "email" && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))
      return "Invalid email";
    if (spec.kind.type === "text" && spec.kind.maxLength && v.length > spec.kind.maxLength)
      return `Max ${spec.kind.maxLength} characters`;
    return null;
  }

  return (
    <div className="grid grid-cols-1 items-start gap-3 rounded-lg border border-border p-3 md:grid-cols-[220px_1fr_auto]">
      <div>
        <Label className="text-sm font-medium">{spec.label}</Label>
        {spec.help && <p className="mt-1 text-xs text-muted-foreground">{spec.help}</p>}
      </div>
      <div className="w-full space-y-1">
        <Input
          type={spec.kind.type === "email" ? "email" : spec.kind.type === "tel" ? "tel" : "text"}
          maxLength={spec.kind.type === "text" ? spec.kind.maxLength : undefined}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setErr(validate(e.target.value));
          }}
        />
        {err && <p className="text-xs text-destructive">{err}</p>}
      </div>
      <div className="flex items-center justify-end gap-2">
        {save.isPending ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        ) : (
          <Button
            size="sm"
            variant={dirty ? "default" : "outline"}
            disabled={!dirty || !!err || save.isPending}
            onClick={() => {
              const v = validate(value);
              setErr(v);
              if (!v) save.mutate(value);
            }}
          >
            <Save className="mr-1 h-3.5 w-3.5" />
            Save
          </Button>
        )}
      </div>
    </div>
  );
}

function LogoCard() {
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const { data: logo } = useQuery({
    queryKey: [...qk.settings.site, "logo-url"],
    queryFn: () => getClubLogoUrl(),
    staleTime: 60_000,
  });

  const upload = useMutation({
    mutationFn: async (rawFile: File) => {
      // Compress non-SVG bitmaps client-side so the logo loads quickly.
      const file =
        rawFile.type === "image/svg+xml"
          ? rawFile
          : await compressImage(rawFile, { maxDim: 1024, quality: 0.85 });
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let bin = "";
      for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
      const dataBase64 = btoa(bin);
      return uploadClubLogo({
        data: {
          filename: file.name,
          contentType: file.type || "image/png",
          dataBase64,
        },
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["settings"] });
      toast.success("Logo updated");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const clear = useMutation({
    mutationFn: () => clearClubLogo(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["settings"] });
      toast.success("Logo removed");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <Card className="shadow-card">
      <CardHeader>
        <CardTitle className="font-display">Club logo</CardTitle>
        <CardDescription>
          PNG, JPG, WEBP or SVG up to 2MB. Square images render best.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
        <div className="flex h-24 w-24 aspect-square shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-gradient-pitch shadow-glow">
          {logo?.url ? (
            <img
              src={logo.url}
              alt="Club logo"
              loading="lazy"
              decoding="async"
              className="h-full w-full object-contain p-1"
            />
          ) : (
            <span className="font-display text-2xl font-bold text-primary-foreground">FC</span>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="default"
              size="sm"
              disabled={upload.isPending}
              onClick={() => inputRef.current?.click()}
            >
              {upload.isPending ? (
                <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="mr-1 h-3.5 w-3.5" />
              )}
              {logo?.url ? "Replace logo" : "Upload logo"}
            </Button>
            {logo?.url && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={clear.isPending}
                onClick={() => clear.mutate()}
              >
                <X className="mr-1 h-3.5 w-3.5" />
                Remove
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            The logo appears in the sidebar, the splash screen, and shared pages.
          </p>
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload.mutate(f);
              e.target.value = "";
            }}
          />
        </div>
      </CardContent>
    </Card>
  );
}

function ThemeCard({
  currentTheme,
  settingId,
}: {
  currentTheme: "pitch" | "midnight" | "sunset" | "ocean";
  settingId: string | null;
}) {
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: async (theme: string) => {
      if (settingId) {
        return updateSiteSetting({ data: { id: settingId, value: theme } });
      }
      return upsertSiteSetting({
        data: {
          category: "club",
          key: "theme",
          value: theme,
          description: "Visual theme",
        },
      });
    },
    onSuccess: (_r, theme) => {
      qc.invalidateQueries({ queryKey: ["settings"] });
      toast.success(`Theme set to ${theme}`);
    },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <Card className="shadow-card">
      <CardHeader>
        <CardTitle className="font-display flex items-center gap-2">
          <Palette className="h-4 w-4" /> Theme
        </CardTitle>
        <CardDescription>Choose the color scheme applied across the platform.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {THEMES.map((t) => {
            const active = currentTheme === t.value;
            return (
              <button
                key={t.value}
                type="button"
                disabled={save.isPending}
                onClick={() => save.mutate(t.value)}
                className={cn(
                  "flex flex-col items-start gap-3 rounded-xl border p-4 text-left transition-all",
                  active
                    ? "border-primary ring-2 ring-primary/40 bg-accent/30"
                    : "border-border hover:border-primary/50 hover:bg-accent/10",
                )}
              >
                <div className="flex gap-1.5">
                  {t.swatches.map((c) => (
                    <span
                      key={c}
                      className="h-6 w-6 rounded-full border border-border/50"
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <div>
                  <p className="text-sm font-semibold">{t.label}</p>
                  <p className="text-xs text-muted-foreground">{t.description}</p>
                </div>
                {active && (
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-primary">
                    Active
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
