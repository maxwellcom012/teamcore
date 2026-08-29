// Phase 2 — Match & Analysis defaults: tagging workspace behaviour,
// visualization defaults and analysis preferences. Pure configuration layer;
// it never touches stored events or the statistics engines.

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { listMaps } from "@/components/matches/maps/map-engine/registry";
import { useMatchAnalysisSettingsQuery } from "@/hooks/use-match-analysis-settings";
import { updateMatchAnalysisSettings } from "@/lib/matches/analysis-settings.functions";
import {
  DEFAULT_ANALYSIS_SETTINGS,
  type MatchAnalysisSettings,
} from "@/lib/matches/analysis-settings.shared";
import { qk } from "@/lib/query-keys";

export function AnalysisDefaultsCard() {
  const qc = useQueryClient();
  const { data } = useMatchAnalysisSettingsQuery();
  const [local, setLocal] = useState<MatchAnalysisSettings>(DEFAULT_ANALYSIS_SETTINGS);

  useEffect(() => {
    if (data) setLocal(data);
  }, [data]);

  const save = useMutation({
    mutationFn: (v: MatchAnalysisSettings) => updateMatchAnalysisSettings({ data: v }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.matches.analysisSettings });
      toast.success("Defaults saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const maps = (() => {
    try {
      return listMaps().map((m) => ({ id: m.id, label: m.label ?? m.id }));
    } catch {
      return [{ id: "pass-map", label: "Pass map" }];
    }
  })();

  const toggle = <K extends keyof MatchAnalysisSettings>(
    group: K,
    field: keyof MatchAnalysisSettings[K],
    label: string,
  ) => (
    <label key={String(field)} className="flex items-center justify-between rounded border p-2">
      <span className="text-sm">{label}</span>
      <Switch
        checked={Boolean(local[group][field])}
        onCheckedChange={(v) =>
          setLocal({ ...local, [group]: { ...local[group], [field]: v } } as MatchAnalysisSettings)
        }
      />
    </label>
  );

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle className="text-base">Workspace, visualization &amp; analysis defaults</CardTitle>
        <Button size="sm" onClick={() => save.mutate(local)} disabled={save.isPending}>
          {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Save defaults
        </Button>
      </CardHeader>
      <CardContent className="grid gap-6 md:grid-cols-3">
        <div className="space-y-2">
          <Label className="text-muted-foreground text-xs uppercase">Tagging workspace</Label>
          <div className="space-y-1">
            <Label className="text-xs">Player rail default</Label>
            <Select
              value={local.workspace.playerView}
              onValueChange={(v) =>
                setLocal({
                  ...local,
                  workspace: { ...local.workspace, playerView: v as "formation" | "list" },
                })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="formation">Formation</SelectItem>
                <SelectItem value="list">List</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {toggle("workspace", "showHotkeys", "Show shortcut hints")}
          {toggle("workspace", "repeatLastEvent", "Repeat last event after save")}
          {toggle("workspace", "requireOpenPossession", "Require an open sequence")}
        </div>

        <div className="space-y-2">
          <Label className="text-muted-foreground text-xs uppercase">Visualization</Label>
          <div className="space-y-1">
            <Label className="text-xs">Default map</Label>
            <Select
              value={local.visualization.defaultMapId}
              onValueChange={(v) =>
                setLocal({
                  ...local,
                  visualization: { ...local.visualization, defaultMapId: v },
                })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {maps.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {toggle("visualization", "heatmapsOn", "Heatmaps on by default")}
          {toggle("visualization", "showPlayerNumbers", "Show player numbers")}
        </div>

        <div className="space-y-2">
          <Label className="text-muted-foreground text-xs uppercase">Analysis preferences</Label>
          <div className="space-y-1">
            <Label className="text-xs">Default period</Label>
            <Select
              value={local.preferences.defaultPeriod}
              onValueChange={(v) =>
                setLocal({
                  ...local,
                  preferences: {
                    ...local.preferences,
                    defaultPeriod: v as "all" | "first_half" | "second_half",
                  },
                })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Full match</SelectItem>
                <SelectItem value="first_half">First half</SelectItem>
                <SelectItem value="second_half">Second half</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {toggle("preferences", "per90ByDefault", "Per 90 by default")}
        </div>
      </CardContent>
    </Card>
  );
}
