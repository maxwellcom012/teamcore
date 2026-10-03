import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Loader2, Save, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/error-state";
import { LoadingRows } from "@/components/common/loading-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { getSiteSettings, updateSiteSetting, type SiteSetting } from "@/lib/settings.functions";
import { getWellnessWindow, setWellnessWindow } from "@/lib/wellness.functions";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/wellness/settings")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      module: "wellness",
      permission: ["wellness.manage", "settings.manage"],
    }),
  component: WellnessSettingsPage,
  errorComponent: ({ error, reset }) => <ErrorState message={(error as Error).message} reset={reset} />,
});

type ScoringConfig = {
  formula?: string;
  version?: string;
  normalize_to?: number;
  thresholds?: { green?: number; amber?: number };
};

function coerce(v: unknown): ScoringConfig {
  if (v && typeof v === "object") return v as ScoringConfig;
  return {};
}

function WellnessSettingsPage() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: qk.settings.site,
    queryFn: () => getSiteSettings(),
  });

  const setting: SiteSetting | undefined = useMemo(
    () => data?.find((s) => s.category === "system" && s.key === "wellness_scoring"),
    [data],
  );

  const config = useMemo(() => coerce(setting?.value), [setting]);
  const [green, setGreen] = useState<number>(config.thresholds?.green ?? 75);
  const [amber, setAmber] = useState<number>(config.thresholds?.amber ?? 50);
  const [rawText, setRawText] = useState<string>("");
  const [rawError, setRawError] = useState<string | null>(null);

  useEffect(() => {
    setGreen(config.thresholds?.green ?? 75);
    setAmber(config.thresholds?.amber ?? 50);
    setRawText(JSON.stringify(setting?.value ?? {}, null, 2));
  }, [setting?.id, setting?.value, config.thresholds?.green, config.thresholds?.amber]);

  const save = useMutation({
    mutationFn: (payload: unknown) =>
      updateSiteSetting({ data: { id: setting!.id, value: payload } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.settings.site });
      toast.success("Wellness thresholds updated");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  function saveGuided() {
    if (amber >= green) {
      toast.error("Green threshold must be higher than amber.");
      return;
    }
    if (green > 100 || amber < 0) {
      toast.error("Thresholds must be between 0 and 100.");
      return;
    }
    save.mutate({
      ...config,
      thresholds: { ...(config.thresholds ?? {}), green, amber },
    });
  }

  function saveRaw() {
    try {
      const parsed = JSON.parse(rawText);
      setRawError(null);
      save.mutate(parsed);
    } catch (e) {
      setRawError((e as Error).message);
    }
  }

  if (isLoading) return <LoadingRows />;
  if (error) return <ErrorState message={(error as Error).message} />;
  if (!setting) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          eyebrow="Wellness"
          title="Wellness settings"
          description="Configure how wellness submissions are scored."
        />
        <ErrorState message="Wellness scoring is not initialized yet." />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Wellness"
        title="Wellness settings"
        description="Tune how daily wellness scores are colored so coaches can react quickly."
      />

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-display">Score thresholds</CardTitle>
          <CardDescription>
            Set the score boundaries used to color a player&rsquo;s daily wellness result.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Green threshold</Label>
              <Input
                type="number"
                min={0}
                max={100}
                value={green}
                onChange={(e) => setGreen(Number(e.target.value))}
              />
              <p className="text-xs text-muted-foreground">
                Scores at or above this value are considered healthy.
              </p>
            </div>
            <div className="space-y-2">
              <Label>Amber threshold</Label>
              <Input
                type="number"
                min={0}
                max={100}
                value={amber}
                onChange={(e) => setAmber(Number(e.target.value))}
              />
              <p className="text-xs text-muted-foreground">
                Scores between amber and green are cautionary; below amber is red.
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-border p-4">
            <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Live preview
            </p>
            <div className="grid grid-cols-3 gap-3">
              <PreviewSwatch
                label="Green"
                helper={`≥ ${green}`}
                score={Math.min(100, Math.max(green, green + 10))}
                tone="green"
              />
              <PreviewSwatch
                label="Amber"
                helper={`${amber} – ${green - 1}`}
                score={Math.round((amber + green) / 2)}
                tone="amber"
              />
              <PreviewSwatch
                label="Red"
                helper={`< ${amber}`}
                score={Math.max(0, amber - 10)}
                tone="red"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button onClick={saveGuided} disabled={save.isPending}>
              {save.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              Save thresholds
            </Button>
          </div>
        </CardContent>
      </Card>

      <WellnessWindowCard />



      <Accordion type="single" collapsible>
        <AccordionItem value="advanced" className="rounded-lg border border-border">
          <AccordionTrigger className="px-4 text-sm">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-muted-foreground" />
              Advanced configuration
              <Badge variant="outline" className="ml-2 text-[10px] uppercase">
                Developer
              </Badge>
            </div>
          </AccordionTrigger>
          <AccordionContent className="px-4 pb-4">
            <p className="mb-2 text-xs text-muted-foreground">
              Raw scoring configuration. Edit only if instructed by support &mdash; incorrect values
              may break wellness scoring.
            </p>
            <Textarea
              rows={10}
              className="font-mono text-xs"
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
            />
            {rawError && <p className="mt-1 text-xs text-destructive">{rawError}</p>}
            <div className="mt-3 flex justify-end">
              <Button variant="outline" onClick={saveRaw} disabled={save.isPending}>
                Save raw JSON
              </Button>
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}

function PreviewSwatch({
  label,
  helper,
  score,
  tone,
}: {
  label: string;
  helper: string;
  score: number;
  tone: "green" | "amber" | "red";
}) {
  const bg =
    tone === "green"
      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/40"
      : tone === "amber"
        ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40"
        : "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/40";
  return (
    <div className={`rounded-lg border p-3 text-center ${bg}`}>
      <p className="font-display text-2xl font-bold leading-none">{score}</p>
      <p className="mt-1 text-xs font-medium">{label}</p>
      <p className="text-[10px] opacity-70">{helper}</p>
    </div>
  );
}

function WellnessWindowCard() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: qk.wellness.window,
    queryFn: () => getWellnessWindow(),
  });
  const [start, setStart] = useState("06:00");
  const [end, setEnd] = useState("12:00");
  const [intervalMin, setIntervalMin] = useState(10);
  const [maxPerDay, setMaxPerDay] = useState(0);

  useEffect(() => {
    if (!data) return;
    setStart(data.start_time);
    setEnd(data.end_time);
    setIntervalMin(data.reminder_interval_minutes ?? 10);
    setMaxPerDay(data.max_reminders_per_day ?? 0);
  }, [data?.start_time, data?.end_time, data]);

  const save = useMutation({
    mutationFn: () =>
      setWellnessWindow({
        data: {
          start_time: start,
          end_time: end,
          timezone: data?.timezone ?? "UTC",
          reminder_interval_minutes: intervalMin,
          max_reminders_per_day: maxPerDay,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.wellness.window });
      qc.invalidateQueries({ queryKey: qk.wellness.all });
      toast.success("Wellness window updated");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <Card className="shadow-card">
      <CardHeader>
        <CardTitle className="font-display">Daily survey window</CardTitle>
        <CardDescription>
          Players can only submit the wellness survey between these times each day.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Opens at</Label>
            <Input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Closes at</Label>
            <Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
        </div>
        <div className="grid gap-4 border-t border-border pt-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Reminder interval (minutes)</Label>
            <Input
              type="number"
              min={5}
              max={180}
              value={intervalMin}
              onChange={(e) => setIntervalMin(Number(e.target.value))}
            />
            <p className="text-xs text-muted-foreground">
              Players who haven&apos;t submitted get a push at most this often.
            </p>
          </div>
          <div className="space-y-2">
            <Label>Max reminders per day</Label>
            <Input
              type="number"
              min={0}
              max={50}
              value={maxPerDay}
              onChange={(e) => setMaxPerDay(Number(e.target.value))}
            />
            <p className="text-xs text-muted-foreground">0 = unlimited while the window is open.</p>
          </div>
        </div>
        <div className="flex justify-end">
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            Save window
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
