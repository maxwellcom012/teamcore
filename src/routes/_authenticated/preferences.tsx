import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Loader2, Save, User as UserIcon, Activity, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/error-state";
import { AvatarUploader } from "@/components/common/avatar-uploader";
import { EnablePushCard } from "@/components/mobile-app/enable-push-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  updateMyProfile,
  getMyPlayer,
  updateMyPlayer,
  changeMyPassword,
  type MyPlayerRow,
} from "@/lib/profile.functions";
import { meQueryOptions } from "@/hooks/use-permissions";
import { qk } from "@/lib/query-keys";

const profileSchema = z.object({
  full_name: z.string().trim().max(120).optional(),
  display_name: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(40).optional(),
});

export const Route = createFileRoute("/_authenticated/preferences")({
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(meQueryOptions());
  },
  component: PreferencesPage,
  errorComponent: ({ error, reset }) => <ErrorState message={(error as Error).message} reset={reset} />,
});

const POSITION_LABELS: Record<string, string> = {
  GK: "Goalkeeper",
  CB: "Centre-back",
  LB: "Left-back",
  RB: "Right-back",
  LWB: "Left wing-back",
  RWB: "Right wing-back",
  CDM: "Defensive mid",
  CM: "Central mid",
  CAM: "Attacking mid",
  LM: "Left mid",
  RM: "Right mid",
  LW: "Left wing",
  RW: "Right wing",
  CF: "Centre forward",
  ST: "Striker",
  SS: "Second striker",
};

function PreferencesPage() {
  const qc = useQueryClient();
  const { data: me } = useSuspenseQuery(meQueryOptions());
  const isPlayer = !!me.player;

  // Profile form
  const [profile, setProfile] = useState({
    full_name: me.profile?.full_name ?? "",
    display_name: me.profile?.display_name ?? "",
    phone: me.profile?.phone ?? "",
  });
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setProfile({
      full_name: me.profile?.full_name ?? "",
      display_name: me.profile?.display_name ?? "",
      phone: me.profile?.phone ?? "",
    });
  }, [me.profile?.id]);

  const saveProfile = useMutation({
    mutationFn: (payload: typeof profile) =>
      updateMyProfile({
        data: { ...payload, locale: "en", timezone: me.profile?.timezone ?? "UTC" },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.me });
      toast.success("Profile updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Account"
        title="Profile & preferences"
        description="Manage your identity, player details, and device notifications."
      />

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-display flex items-center gap-2">
            <UserIcon className="h-4 w-4" /> Profile
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <AvatarUploader
            avatarPath={me.profile?.avatar_url ?? null}
            fallbackText={
              me.profile?.display_name || me.profile?.full_name || me.profile?.email || undefined
            }
          />

          <form
            className="grid grid-cols-1 gap-4 md:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = profileSchema.safeParse(profile);
              if (!parsed.success) {
                const errs: Record<string, string> = {};
                parsed.error.issues.forEach((i) => (errs[i.path[0] as string] = i.message));
                setProfileErrors(errs);
                return;
              }
              setProfileErrors({});
              saveProfile.mutate(profile);
            }}
          >
            <Field label="Full name" error={profileErrors.full_name}>
              <Input
                value={profile.full_name}
                onChange={(e) => setProfile({ ...profile, full_name: e.target.value })}
              />
            </Field>
            <Field label="Display name" error={profileErrors.display_name}>
              <Input
                value={profile.display_name}
                onChange={(e) => setProfile({ ...profile, display_name: e.target.value })}
              />
            </Field>
            <Field label="Phone" error={profileErrors.phone}>
              <Input
                value={profile.phone}
                onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              />
            </Field>
            <Field label="Email">
              <Input value={me.profile?.email ?? ""} disabled />
            </Field>

            <div className="md:col-span-2">
              <Button type="submit" disabled={saveProfile.isPending}>
                {saveProfile.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-2 h-4 w-4" />
                )}
                Save profile
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {isPlayer && <PlayerDetailsCard />}

      <PasswordCard />

      <EnablePushCard />
    </div>
  );
}

function PasswordCard() {
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [err, setErr] = useState<Record<string, string>>({});

  const change = useMutation({
    mutationFn: () =>
      changeMyPassword({ data: { currentPassword: form.current, newPassword: form.next } }),
    onSuccess: () => {
      setForm({ current: "", next: "", confirm: "" });
      toast.success("Password updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card className="shadow-card">
      <CardHeader>
        <CardTitle className="font-display flex items-center gap-2">
          <KeyRound className="h-4 w-4" /> Password
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="grid grid-cols-1 gap-4 md:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const errs: Record<string, string> = {};
            if (!form.current) errs.current = "Enter your current password";
            if (form.next.length < 8) errs.next = "At least 8 characters";
            if (form.next !== form.confirm) errs.confirm = "Passwords do not match";
            setErr(errs);
            if (Object.keys(errs).length) return;
            change.mutate();
          }}
        >
          <Field label="Current password" error={err.current}>
            <Input
              type="password"
              autoComplete="current-password"
              value={form.current}
              onChange={(e) => setForm({ ...form, current: e.target.value })}
            />
          </Field>
          <div className="hidden md:block" />
          <Field label="New password" error={err.next}>
            <Input
              type="password"
              autoComplete="new-password"
              value={form.next}
              onChange={(e) => setForm({ ...form, next: e.target.value })}
            />
          </Field>
          <Field label="Confirm new password" error={err.confirm}>
            <Input
              type="password"
              autoComplete="new-password"
              value={form.confirm}
              onChange={(e) => setForm({ ...form, confirm: e.target.value })}
            />
          </Field>

          <div className="md:col-span-2">
            <Button type="submit" disabled={change.isPending}>
              {change.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <KeyRound className="mr-2 h-4 w-4" />
              )}
              Update password
            </Button>
          </div>

          <p className="text-xs text-muted-foreground md:col-span-2">
            Your current password is required. This works for every account type.
          </p>
        </form>
      </CardContent>
    </Card>
  );
}

function PlayerDetailsCard() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: qk.me ? [...qk.me, "myPlayer"] : ["me", "myPlayer"],
    queryFn: () => getMyPlayer(),
  });

  const [form, setForm] = useState({
    date_of_birth: "",
    nationality: "",
    height_cm: "",
    weight_kg: "",
    preferred_foot: "" as "" | "left" | "right" | "both",
  });

  useEffect(() => {
    if (!data) return;
    setForm({
      date_of_birth: data.date_of_birth ?? "",
      nationality: data.nationality ?? "",
      height_cm: data.height_cm != null ? String(data.height_cm) : "",
      weight_kg: data.weight_kg != null ? String(data.weight_kg) : "",
      preferred_foot: (data.preferred_foot ?? "") as "" | "left" | "right" | "both",
    });
  }, [data?.id]);

  const save = useMutation({
    mutationFn: () =>
      updateMyPlayer({
        data: {
          date_of_birth: form.date_of_birth || null,
          nationality: form.nationality.trim() || null,
          height_cm: form.height_cm ? Number(form.height_cm) : null,
          weight_kg: form.weight_kg ? Number(form.weight_kg) : null,
          preferred_foot: form.preferred_foot || null,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.me ? [...qk.me, "myPlayer"] : ["me", "myPlayer"] });
      toast.success("Player details updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card className="shadow-card">
      <CardHeader>
        <CardTitle className="font-display flex items-center gap-2">
          <Activity className="h-4 w-4" /> Player details
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : error ? (
          <p className="text-sm text-destructive">{(error as Error).message}</p>
        ) : !data ? (
          <p className="text-sm text-muted-foreground">
            Your account is not yet linked to a player record. Ask a coach to link you.
          </p>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
          >
            <ReadOnlyRow data={data} />

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Date of birth">
                <Input
                  type="date"
                  value={form.date_of_birth}
                  onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
                />
              </Field>
              <Field label="Nationality">
                <Input
                  value={form.nationality}
                  onChange={(e) => setForm({ ...form, nationality: e.target.value })}
                  placeholder="e.g. Egyptian"
                />
              </Field>
              <Field label="Height (cm)">
                <Input
                  type="number"
                  min={100}
                  max={259}
                  step={0.1}
                  value={form.height_cm}
                  onChange={(e) => setForm({ ...form, height_cm: e.target.value })}
                />
              </Field>
              <Field label="Weight (kg)">
                <Input
                  type="number"
                  min={30}
                  max={199}
                  step={0.1}
                  value={form.weight_kg}
                  onChange={(e) => setForm({ ...form, weight_kg: e.target.value })}
                />
              </Field>
              <Field label="Preferred foot">
                <Select
                  value={form.preferred_foot || "none"}
                  onValueChange={(v) =>
                    setForm({
                      ...form,
                      preferred_foot: v === "none" ? "" : (v as "left" | "right" | "both"),
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Not set" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Not set</SelectItem>
                    <SelectItem value="left">Left</SelectItem>
                    <SelectItem value="right">Right</SelectItem>
                    <SelectItem value="both">Both</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <div>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-2 h-4 w-4" />
                )}
                Save player details
              </Button>
            </div>

            <p className="text-xs text-muted-foreground">
              Playing position, jersey number, and status are managed by your coaching staff.
            </p>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

function ReadOnlyRow({ data }: { data: MyPlayerRow }) {
  const items = [
    { label: "Name", value: `${data.first_name} ${data.last_name}` },
    {
      label: "Position",
      value: data.primary_position
        ? (POSITION_LABELS[data.primary_position] ?? data.primary_position)
        : "—",
    },
    { label: "Jersey", value: data.jersey_number != null ? `#${data.jersey_number}` : "—" },
    { label: "Status", value: data.status },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-3 md:grid-cols-4">
      {items.map((it) => (
        <div key={it.label} className="flex flex-col">
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
            {it.label}
          </span>
          <span className="text-sm font-medium capitalize">{it.value}</span>
        </div>
      ))}
    </div>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
