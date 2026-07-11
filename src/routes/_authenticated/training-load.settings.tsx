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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSiteSettings, updateSiteSetting, type SiteSetting } from "@/lib/settings.functions";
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
  errorComponent: ({ error, reset }) => <ErrorState message={error.message} reset={reset} />,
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
                editSetting &&
                save.mutate({ id: editSetting.id, value: { hours: editHours } })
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
                submitSetting &&
                save.mutate({ id: submitSetting.id, value: { days: submitDays } })
              }
              disabled={!submitSetting || save.isPending}
              saving={save.isPending}
              help="Players may submit RPE for sessions up to this many days old."
            />
          </div>
        </CardContent>
      </Card>
    </div>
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
