// Video Library settings — who may share, who may assign to players, whether
// players may download, and the clip/download limits the library enforces.

import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { usePermissions } from "@/hooks/use-permissions";
import {
  useVideoLibrarySettings,
  useVideoLibrarySettingsMutation,
} from "./use-video-library-settings";

interface Draft {
  players_enabled: boolean;
  players_can_download: boolean;
  staff_can_share: boolean;
  notify_on_assign: boolean;
  default_pre_roll_ms: number;
  default_post_roll_ms: number;
  max_clips_per_download: number;
  max_download_mb: number;
  retention_days: number;
}

export function VideoLibrarySettingsPanel() {
  const { effective, isLoading } = useVideoLibrarySettings();
  const save = useVideoLibrarySettingsMutation();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("video_library.settings");
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(() => {
    if (isLoading) return;
    setDraft({
      players_enabled: effective.players_enabled,
      players_can_download: effective.players_can_download,
      staff_can_share: effective.staff_can_share,
      notify_on_assign: effective.notify_on_assign,
      default_pre_roll_ms: effective.default_pre_roll_ms,
      default_post_roll_ms: effective.default_post_roll_ms,
      max_clips_per_download: effective.max_clips_per_download,
      max_download_mb: effective.max_download_mb,
      retention_days: effective.retention_days,
    });
    // Reset only when the stored values change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isLoading,
    effective.players_enabled,
    effective.players_can_download,
    effective.staff_can_share,
    effective.notify_on_assign,
    effective.default_pre_roll_ms,
    effective.default_post_roll_ms,
    effective.max_clips_per_download,
    effective.max_download_mb,
    effective.retention_days,
  ]);

  if (isLoading || !draft) {
    return <p className="p-4 text-sm text-muted-foreground">Loading settings…</p>;
  }

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));

  const submit = async () => {
    try {
      await save.mutateAsync(draft);
      toast.success("Video library settings saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save these settings");
    }
  };

  const toggles: { key: keyof Draft; label: string; hint: string }[] = [
    {
      key: "players_enabled",
      label: "Players can use the video library",
      hint: "When off, players see nothing here even if a playlist was assigned to them.",
    },
    {
      key: "players_can_download",
      label: "Players can download their clips",
      hint: "Off means watch only — no clip folders can be saved to a player's device.",
    },
    {
      key: "staff_can_share",
      label: "Staff can share playlists with other staff",
      hint: "Turn off to keep every playlist private to the account that created it.",
    },
    {
      key: "notify_on_assign",
      label: "Notify a player when a playlist is assigned",
      hint: "Sends an in-app alert with a direct link to the assigned clips.",
    },
  ];

  const numbers: { key: keyof Draft; label: string; hint: string; min: number; max: number }[] = [
    {
      key: "default_pre_roll_ms",
      label: "Seconds before the moment (ms)",
      hint: "Default lead-in used when a clip is played or cut.",
      min: 0,
      max: 30000,
    },
    {
      key: "default_post_roll_ms",
      label: "Seconds after the moment (ms)",
      hint: "Default follow-through used when a clip is played or cut.",
      min: 0,
      max: 30000,
    },
    {
      key: "max_clips_per_download",
      label: "Maximum clips per download",
      hint: "Keeps one prepared folder from growing beyond what a device can handle.",
      min: 1,
      max: 500,
    },
    {
      key: "max_download_mb",
      label: "Maximum download size (MB)",
      hint: "Preparation stops when a folder would pass this size.",
      min: 50,
      max: 20000,
    },
    {
      key: "retention_days",
      label: "Keep download history (days)",
      hint: "How long prepared-folder records stay in the Downloads list.",
      min: 1,
      max: 730,
    },
  ];

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-2">
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle className="text-base">Access and sharing</CardTitle>
          <CardDescription>
            Players only ever see playlists assigned to them — never the whole club library.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {toggles.map((t) => (
            <div key={String(t.key)} className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Label className="text-sm">{t.label}</Label>
                <p className="mt-1 text-xs text-muted-foreground">{t.hint}</p>
              </div>
              <Switch
                checked={draft[t.key] as boolean}
                disabled={!canManage}
                onCheckedChange={(v) => set(t.key, v as Draft[typeof t.key])}
              />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="min-w-0">
        <CardHeader>
          <CardTitle className="text-base">Clips and downloads</CardTitle>
          <CardDescription>
            Defaults and limits applied when clips are played, cut or packed into a folder.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {numbers.map((n) => (
            <div key={String(n.key)} className="space-y-1">
              <Label className="text-sm">{n.label}</Label>
              <Input
                type="number"
                min={n.min}
                max={n.max}
                inputMode="numeric"
                value={draft[n.key] as number}
                disabled={!canManage}
                onChange={(e) => {
                  const raw = Number(e.target.value);
                  if (!Number.isFinite(raw)) return;
                  set(n.key, Math.min(n.max, Math.max(n.min, Math.round(raw))) as Draft[typeof n.key]);
                }}
                className="h-9"
              />
              <p className="text-xs text-muted-foreground">{n.hint}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="lg:col-span-2">
        {canManage ? (
          <Button onClick={() => void submit()} disabled={save.isPending}>
            {save.isPending ? (
              <Loader2 className="mr-1 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-1 h-4 w-4" />
            )}
            Save settings
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">
            These settings are read-only for your account.
          </p>
        )}
      </div>
    </div>
  );
}
