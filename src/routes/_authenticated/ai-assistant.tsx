import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import {
  Sparkles,
  RefreshCw,
  CheckCircle2,
  Clock,
  ShieldAlert,
  AlertTriangle,
  Info,
} from "lucide-react";

import {
  listAiAlerts,
  updateAiAlertStatus,
  runAiAssistantScanNow,
} from "@/lib/ai-assistant.functions";
import {
  CATEGORY_LABELS,
  type AiAlert,
  type AiAlertSeverity,
  type AiAlertStatus,
} from "@/lib/ai-assistant.shared";
import { IntelligenceTabs } from "@/components/layout/intelligence-tabs";
import { usePermissions } from "@/hooks/use-permissions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/ai-assistant")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      module: "ai_assistant",
      permission: ["ai.view", "ai.manage"],
    }),
  head: () => ({
    meta: [
      { title: "AI Assistant · Shabana FC" },
      {
        name: "description",
        content:
          "AI-powered risk alerts for load, monotony, absences, wellness and corrective compliance.",
      },
    ],
  }),
  component: AiAssistantPage,
});

const severityMeta: Record<
  AiAlertSeverity,
  { label: string; className: string; Icon: typeof Info }
> = {
  info: { label: "Info", className: "bg-sky-500/15 text-sky-600 border-sky-500/30", Icon: Info },
  warning: {
    label: "Warning",
    className: "bg-amber-500/15 text-amber-700 border-amber-500/30",
    Icon: AlertTriangle,
  },
  critical: {
    label: "Critical",
    className: "bg-red-500/15 text-red-700 border-red-500/30",
    Icon: ShieldAlert,
  },
};

function AiAssistantPage() {
  const { hasPermission, isModuleActive } = usePermissions();
  const canManage = hasPermission("ai.manage");
  const active = isModuleActive("ai_assistant");
  const [tab, setTab] = useState<AiAlertStatus | "all">("open");
  const qc = useQueryClient();

  const list = useServerFn(listAiAlerts);
  const update = useServerFn(updateAiAlertStatus);
  const runScan = useServerFn(runAiAssistantScanNow);

  const { data: alerts, isLoading } = useQuery({
    queryKey: ["ai-assistant", "alerts", tab],
    queryFn: () => list({ data: { status: tab } }),
    enabled: active,
    staleTime: 30_000,
  });

  const scanMut = useMutation({
    mutationFn: () => runScan({}),
    onSuccess: (r) => {
      toast.success(
        `Scan complete · ${r.created} new alert${r.created === 1 ? "" : "s"}${r.pushed ? `, ${r.pushed} pushed` : ""}`,
      );
      qc.invalidateQueries({ queryKey: ["ai-assistant"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const statusMut = useMutation({
    mutationFn: (v: { id: string; action: "acknowledge" | "resolve" | "snooze" }) =>
      update({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ai-assistant"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  if (!active) {
    return (
      <div className="p-6">
        <Card>
          <CardHeader>
            <CardTitle>AI Assistant is disabled</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Enable the AI Assistant module from Administration → Modules.
          </CardContent>
        </Card>
      </div>
    );
  }

  const rows = alerts ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <IntelligenceTabs />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="rounded-lg bg-primary/10 p-2 text-primary">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-semibold">AI Assistant</h1>
            <p className="text-xs text-muted-foreground">
              Automated risk alerts across load, wellness, attendance and corrective programs.
            </p>
          </div>
        </div>
        {canManage && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => scanMut.mutate()}
            disabled={scanMut.isPending}
          >
            <RefreshCw className={`h-4 w-4 ${scanMut.isPending ? "animate-spin" : ""}`} />
            <span className="ml-2">Run scan now</span>
          </Button>
        )}
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as AiAlertStatus | "all")}>
        <TabsList>
          <TabsTrigger value="open">Open</TabsTrigger>
          <TabsTrigger value="acknowledged">Acknowledged</TabsTrigger>
          <TabsTrigger value="snoozed">Snoozed</TabsTrigger>
          <TabsTrigger value="resolved">Resolved</TabsTrigger>
          <TabsTrigger value="all">All</TabsTrigger>
        </TabsList>
      </Tabs>

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : rows.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted-foreground">
            <CheckCircle2 className="h-8 w-8 text-emerald-500" />
            <span>No alerts in this view.</span>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {rows.map((a) => (
            <AlertCard
              key={a.id}
              a={a}
              canManage={canManage}
              onAction={(action) => statusMut.mutate({ id: a.id, action })}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function AlertCard({
  a,
  canManage,
  onAction,
}: {
  a: AiAlert;
  canManage: boolean;
  onAction: (action: "acknowledge" | "resolve" | "snooze") => void;
}) {
  const meta = severityMeta[a.severity];
  const Icon = meta.Icon;
  return (
    <Card className="overflow-hidden">
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-3">
            <div className={`rounded-md border p-2 ${meta.className}`}>
              <Icon className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold">{a.title}</div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="outline" className={meta.className}>
                  {meta.label}
                </Badge>
                <Badge variant="outline">{CATEGORY_LABELS[a.category]}</Badge>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {new Date(a.created_at).toLocaleString()}
                </span>
                {a.status !== "open" && (
                  <Badge variant="secondary" className="capitalize">
                    {a.status}
                  </Badge>
                )}
              </div>
            </div>
          </div>
          {canManage && a.status === "open" && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => onAction("acknowledge")}>
                Acknowledge
              </Button>
              <Button size="sm" variant="outline" onClick={() => onAction("snooze")}>
                Snooze 24h
              </Button>
              <Button size="sm" onClick={() => onAction("resolve")}>
                Resolve
              </Button>
            </div>
          )}
        </div>
        <p className="text-sm text-foreground/90">{a.summary}</p>
        {a.recommendation && (
          <p className="flex items-start gap-1.5 rounded-md border border-dashed bg-muted/30 p-2 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
            <span>{a.recommendation}</span>
          </p>
        )}

      </CardContent>
    </Card>
  );
}
