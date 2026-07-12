import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Loader2, Save, User as UserIcon } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { PageHeader } from "@/components/common/page-header";
import { LoadingForm } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { AvatarUploader } from "@/components/common/avatar-uploader";
import { EnablePushCard } from "@/components/mobile-app/enable-push-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getMyPreferences,
  updateMyPreferences,
  type Preferences,
} from "@/lib/preferences.functions";
import { updateMyProfile } from "@/lib/profile.functions";
import { meQueryOptions } from "@/hooks/use-permissions";
import { qk } from "@/lib/query-keys";

const profileSchema = z.object({
  full_name: z.string().trim().max(120).optional(),
  display_name: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(40).optional(),
  locale: z.string().trim().max(10).optional(),
  timezone: z.string().trim().max(64).optional(),
});

export const Route = createFileRoute("/_authenticated/preferences")({
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(meQueryOptions());
    context.queryClient.ensureQueryData({
      queryKey: qk.preferences,
      queryFn: () => getMyPreferences(),
    });
  },
  component: PreferencesPage,
  errorComponent: ({ error, reset }) => (
    <ErrorState message={error.message} reset={reset} />
  ),
});

function PreferencesPage() {
  const qc = useQueryClient();
  const { data: me } = useSuspenseQuery(meQueryOptions());
  const { data: prefs, isLoading } = useQuery({
    queryKey: qk.preferences,
    queryFn: () => getMyPreferences(),
  });

  // Profile form
  const [profile, setProfile] = useState({
    full_name: me.profile?.full_name ?? "",
    display_name: me.profile?.display_name ?? "",
    phone: me.profile?.phone ?? "",
    locale: me.profile?.locale ?? "en",
    timezone: me.profile?.timezone ?? "UTC",
  });
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setProfile({
      full_name: me.profile?.full_name ?? "",
      display_name: me.profile?.display_name ?? "",
      phone: me.profile?.phone ?? "",
      locale: me.profile?.locale ?? "en",
      timezone: me.profile?.timezone ?? "UTC",
    });
  }, [me.profile?.id]);

  const saveProfile = useMutation({
    mutationFn: (payload: typeof profile) =>
      updateMyProfile({ data: payload }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.me });
      toast.success("Profile updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const savePrefs = useMutation({
    mutationFn: (payload: Partial<Omit<Preferences, "user_id">>) =>
      updateMyPreferences({ data: payload }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.preferences });
      toast.success("Preferences saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Account"
        title="Profile & preferences"
        description="Manage your identity, notifications, and appearance."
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
            fallbackText={me.profile?.display_name || me.profile?.full_name || me.profile?.email || undefined}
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
            <Field label="Locale">
              <Input
                value={profile.locale}
                onChange={(e) => setProfile({ ...profile, locale: e.target.value })}
                placeholder="en"
              />
            </Field>
            <Field label="Timezone">
              <Input
                value={profile.timezone}
                onChange={(e) => setProfile({ ...profile, timezone: e.target.value })}
                placeholder="UTC"
              />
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

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-display">Appearance</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading || !prefs ? (
            <LoadingForm />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Theme">
                <Select
                  value={prefs.theme}
                  onValueChange={(v) => savePrefs.mutate({ theme: v as "light" | "dark" | "system" })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="system">System</SelectItem>
                    <SelectItem value="light">Light</SelectItem>
                    <SelectItem value="dark">Dark</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Date format">
                <Input
                  defaultValue={prefs.date_format ?? "yyyy-MM-dd"}
                  onBlur={(e) => savePrefs.mutate({ date_format: e.target.value })}
                />
              </Field>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-display">Notifications</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading || !prefs ? (
            <LoadingForm />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <ToggleRow
                label="Push notifications"
                value={prefs.push_enabled}
                onChange={(v) => savePrefs.mutate({ push_enabled: v })}
              />
              <ToggleRow
                label="In-app notifications"
                value={prefs.inapp_enabled}
                onChange={(v) => savePrefs.mutate({ inapp_enabled: v })}
              />
              <ToggleRow
                label="Email notifications"
                value={prefs.email_enabled}
                onChange={(v) => savePrefs.mutate({ email_enabled: v })}
              />
              <ToggleRow
                label="Sound"
                value={prefs.sound_enabled}
                onChange={(v) => savePrefs.mutate({ sound_enabled: v })}
              />
              <ToggleRow
                label="Vibration"
                value={prefs.vibration_enabled}
                onChange={(v) => savePrefs.mutate({ vibration_enabled: v })}
              />
              <div className="grid grid-cols-2 gap-2 md:col-span-2">
                <Field label="Quiet hours start">
                  <Input
                    type="time"
                    defaultValue={prefs.quiet_hours_start ?? ""}
                    onBlur={(e) => savePrefs.mutate({ quiet_hours_start: e.target.value || null })}
                  />
                </Field>
                <Field label="Quiet hours end">
                  <Input
                    type="time"
                    defaultValue={prefs.quiet_hours_end ?? ""}
                    onBlur={(e) => savePrefs.mutate({ quiet_hours_end: e.target.value || null })}
                  />
                </Field>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <EnablePushCard />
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

function ToggleRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-border p-3">
      <span className="text-sm font-medium">{label}</span>
      <Switch checked={value} onCheckedChange={onChange} />
    </div>
  );
}
