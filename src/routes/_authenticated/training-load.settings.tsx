import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/error-state";
import { LoadingRows } from "@/components/common/loading-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSiteSettings, updateSiteSetting, type SiteSetting } from "@/lib/settings.functions";
import { getSrpeWindow, setSrpeWindow } from "@/lib/srpe.functions";

import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/training-load/settings")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      module: "srpe",
      permission: ["srpe.manage", "settings.manage"],
    }),
  component: TrainingLoadSettingsPage,
  errorComponent: ({ error, reset }) => <ErrorState message={(error as Error).message} reset={reset} />,
});

function TrainingLoadSettingsPage() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: qk.settings.site,
    queryFn: () => getSiteSettings(),
  });

  const editSetting = useMemo(
    () => data?.find((s) => s.category === "system" && s.key === "training_load_edit_window_hours"),
    [data],
  );
  const submitSetting = useMemo(
    () => data?.find((s) => s.category === "system" && s.key === "training_load_submission_days"),
    [data],
  );

  const [editHours, setEditHours] = useState<number>(24);
  const [submitDays, setSubmitDays] = useState<number>(7);

  useEffect(() => {
    const v = (editSetting?.value as { hours?: number } | null)?.hours;
    if (typeof v === "number") setEditHours(v);
  }, [editSetting?.id, editSetting?.value]);

  useEffect(() => {
    const v = (submitSetting?.value as { days?: number } | null)?.days;
    if (typeof v === "number") setSubmitDays(v);
  }, [submitSetting?.id, submitSetting?.value]);

  const save = useMutation({
    mutationFn: (payload: { id: string; value: unknown }) => updateSiteSetting({ data: payload }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.settings.site });
      qc.invalidateQueries({ queryKey: qk.settings.trainingLoad });
      qc.invalidateQueries({ queryKey: qk.srpe.all });
      toast.success("Training load settings updated");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  if (isLoading) return <LoadingRows />;
  if (error) return <ErrorState message={(error as Error).message} />;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Training Load"
        title="Training load settings"
        description="Control how long players have to submit and edit their session RPE."
      />

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-display">Player submission rules</CardTitle>
          <CardDescription>
            These windows apply to every player submitting session RPE.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div className="grid gap-4 md:grid-cols-2">
            <FieldRow
              label="RPE edit window"
              suffix="hours"
              value={editHours}
              min={0}
              max={168}
              onChange={setEditHours}
              onSave={() =>
                editSetting && save.mutate({ id: editSetting.id, value: { hours: editHours } })
              }
              disabled={!editSetting || save.isPending}
              saving={save.isPending}
              help="Players may edit their RPE submission within this many hours of first saving it."
            />
            <FieldRow
              label="RPE submission window"
              suffix="days"
              value={submitDays}
              min={1}
              max={90}
              onChange={setSubmitDays}
              onSave={() =>
                submitSetting && save.mutate({ id: submitSetting.id, value: { days: submitDays } })
              }
              disabled={!submitSetting || save.isPending}
              saving={save.isPending}
              help="Players may submit RPE for sessions up to this many days old."
            />
          </div>
        </CardContent>
      </Card>

      <SrpeWindowCard />
    </div>
  );
}

function SrpeWindowCard() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["settings", "srpe-window"],
    queryFn: () => getSrpeWindow(),
  });
  const [delay, setDelay] = useState<number>(0);
  const [cutoff, setCutoff] = useState<number>(12);
  const [closeMode, setCloseMode] = useState<"fixed_hours" | "end_of_day">("end_of_day");
  const [remEnabled, setRemEnabled] = useState<boolean>(true);
  const [remInterval, setRemInterval] = useState<number>(10);

  useEffect(() => {
    if (!data) return;
    setDelay(data.delay_minutes);
    setCutoff(data.cutoff_hours);
    setCloseMode(data.close_mode);
    setRemEnabled(data.reminder_enabled);
    setRemInterval(data.reminder_interval_minutes);
  }, [data]);

  const save = useMutation({
    mutationFn: () =>
      setSrpeWindow({
        data: {
          delay_minutes: delay,
          cutoff_hours: cutoff,
          close_mode: closeMode,
          reminder_enabled: remEnabled,
          reminder_interval_minutes: remInterval,
        },
      }),

    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["settings", "srpe-window"] });
      qc.invalidateQueries({ queryKey: qk.srpe.all });
      toast.success("sRPE survey window updated");
    },
    onError: (e) => toast.error((e as Error).message),
  });


  return (
    <Card className="shadow-card">
      <CardHeader>
        <CardTitle className="font-display">sRPE survey window</CardTitle>
        <CardDescription>
          Controls when the session RPE survey opens and closes for players, measured from the
          moment the coach ends the live session. Reminders follow the same window.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-border p-3">
          <Label className="text-sm font-medium">Opens after session end</Label>
          <div className="mt-2 flex items-center gap-2">
            <Input
              type="number"
              min={0}
              max={1440}
              value={delay}
              onChange={(e) => setDelay(Number(e.target.value))}
              className="w-32"
            />
            <span className="text-sm text-muted-foreground">minutes</span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Use 0 to open the survey as soon as the session ends.
          </p>
        </div>
        <div className="rounded-lg border border-border p-3">
          <Label className="text-sm font-medium">Closes</Label>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={closeMode === "end_of_day" ? "default" : "outline"}
              onClick={() => setCloseMode("end_of_day")}
            >
              End of session day
            </Button>
            <Button
              type="button"
              size="sm"
              variant={closeMode === "fixed_hours" ? "default" : "outline"}
              onClick={() => setCloseMode("fixed_hours")}
            >
              Fixed hours
            </Button>
          </div>
          {closeMode === "fixed_hours" && (
            <div className="mt-3 flex items-center gap-2">
              <Input
                type="number"
                min={1}
                max={336}
                value={cutoff}
                onChange={(e) => setCutoff(Number(e.target.value))}
                className="w-32"
              />
              <span className="text-sm text-muted-foreground">hours after the session ends</span>
            </div>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            {closeMode === "end_of_day"
              ? "The survey closes at midnight of the session day, so a session never stays open into the next morning."
              : "After this many hours, players can no longer submit RPE for that session — it can stay open into the next day."}
          </p>
        </div>


        <div className="rounded-lg border border-border p-3">
          <div className="flex items-center justify-between gap-2">
            <Label className="text-sm font-medium">Push reminders to players</Label>
            <Switch checked={remEnabled} onCheckedChange={setRemEnabled} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            When on, every player marked present who has not answered the sRPE question yet gets a
            push notification until they submit.
          </p>
        </div>
        <div className="rounded-lg border border-border p-3">
          <Label className="text-sm font-medium">Reminder every</Label>
          <div className="mt-2 flex items-center gap-2">
            <Input
              type="number"
              min={10}
              max={1440}
              step={10}
              value={remInterval}
              onChange={(e) => setRemInterval(Number(e.target.value))}
              className="w-32"
              disabled={!remEnabled}
            />
            <span className="text-sm text-muted-foreground">minutes</span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Minimum 10 minutes (reminders are checked every 10 minutes).
          </p>
        </div>

        <div className="md:col-span-2 flex justify-end">
          <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending}>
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


function FieldRow({
  label,
  suffix,
  value,
  min,
  max,
  onChange,
  onSave,
  disabled,
  saving,
  help,
}: {
  label: string;
  suffix: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  onSave: () => void;
  disabled: boolean;
  saving: boolean;
  help: string;
}) {
  return (
    <div className="rounded-lg border border-border p-3">
      <Label className="text-sm font-medium">{label}</Label>
      <div className="mt-2 flex items-center gap-2">
        <Input
          type="number"
          min={min}
          max={max}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-32"
        />
        <span className="text-sm text-muted-foreground">{suffix}</span>
        <Button size="sm" className="ml-auto" onClick={onSave} disabled={disabled}>
          {saving ? (
            <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
          ) : (
            <Save className="mr-1 h-3.5 w-3.5" />
          )}
          Save
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{help}</p>
    </div>
  );
}
