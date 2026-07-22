import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { SquadIntelligence } from "@/lib/intelligence.functions";
import {
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import {
  Activity,
  AlertTriangle,
  Bandage,
  Dumbbell,
  HeartPulse,
  Info,
  Sparkles,
  Users,
} from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { IntelligenceTabs } from "@/components/layout/intelligence-tabs";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";
import { getSquadIntelligence } from "@/lib/intelligence.functions";
import type { SquadInsight, SquadInsightSeverity } from "@/lib/intelligence.shared";
import { AvailabilityCategoryBadge } from "@/components/intelligence/availability-category-badge";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/squad-intelligence")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      permission: ["players.view", "players.manage", "availability.view", "availability.manage"],
    }),
  component: SquadIntelligencePage,
});

const SEVERITY_META: Record<
  SquadInsightSeverity,
  { label: string; className: string; icon: typeof Info }
> = {
  critical: {
    label: "Critical",
    className: "bg-destructive text-destructive-foreground border-transparent",
    icon: AlertTriangle,
  },
  warning: {
    label: "Warning",
    className: "bg-amber-500/15 text-amber-700 border border-amber-500/30",
    icon: AlertTriangle,
  },
  info: {
    label: "Info",
    className: "bg-sky-500/15 text-sky-700 border border-sky-500/30",
    icon: Info,
  },
};

function InsightRow({ insight }: { insight: SquadInsight }) {
  const meta = SEVERITY_META[insight.severity];
  const Icon = meta.icon;
  return (
    <div className="flex items-start gap-3 rounded-md border border-border/60 bg-background/60 p-3">
      <Icon className="mt-0.5 h-4 w-4 text-muted-foreground" />
      <div className="flex flex-1 flex-col gap-1">
        <div className="flex items-center gap-2">
          <Badge className={meta.className}>{meta.label}</Badge>
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
            {insight.category}
          </span>
        </div>
        <p className="text-sm">{insight.message}</p>
      </div>
    </div>
  );
}

function StatTile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-border bg-card px-4 py-3">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
    </div>
  );
}

function SquadIntelligencePage() {
  const { isModuleActive } = usePermissions();
  const injuriesActive = isModuleActive("injuries");
  const q = useQuery({
    queryKey: qk.intelligence.squad(),
    queryFn: () => getSquadIntelligence(),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Squad · Intelligence"
        title="Squad performance intelligence"
        description="Read-only, advisory overview of readiness, load, wellness, injury and compliance signals."
      />
      <IntelligenceTabs />


      {q.isLoading ? (
        <LoadingRows rows={6} />
      ) : q.error ? (
        <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
      ) : !q.data ? null : q.data.totals.players === 0 ? (
        <Card>
          <CardContent className="py-8">
            <EmptyState
              icon={Users}
              title="No players"
              description="Add players to see squad intelligence."
            />
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Readiness */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
            <StatTile label="Players" value={q.data.totals.players} />
            <StatTile label="Readiness" value={q.data.readiness.squad_readiness_score} />
            <StatTile
              label="Available"
              value={q.data.totals.available}
            />
            <StatTile label="Monitor" value={q.data.totals.monitor} />
            <StatTile label="Limited" value={q.data.totals.limited} />
            <StatTile label="Unavailable" value={q.data.totals.unavailable} />
          </div>

          {/* Automatic Insights */}
          {q.data.insights.length > 0 && (
            <Card>
              <CardHeader className="flex-row items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                <CardTitle className="text-sm">Automatic insights</CardTitle>
                <span className="ml-auto text-[10px] uppercase tracking-wider text-muted-foreground">
                  Rule-based · advisory only
                </span>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                {q.data.insights.map((i) => (
                  <InsightRow key={i.id} insight={i} />
                ))}
              </CardContent>
            </Card>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Load */}
            <Card>
              <CardHeader className="flex-row items-center gap-2">
                <Activity className="h-4 w-4 text-primary" />
                <CardTitle className="text-sm">Load management</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
                  <StatTile label="Avg ACWR" value={q.data.load.avg_acwr ?? "—"} />
                  <StatTile label="High ACWR" value={q.data.load.high_acwr_players} />
                  <StatTile label="Avg monotony" value={q.data.load.avg_monotony ?? "—"} />
                  <StatTile label="Spike" value={q.data.load.spike_players} />
                </div>
                {q.data.load.top_load_risks.length > 0 ? (
                  <div className="flex flex-col gap-1.5">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Top load risks
                    </div>
                    {q.data.load.top_load_risks.map((r) => (
                      <Link
                        key={r.player_id}
                        to="/players/$id/intelligence"
                        params={{ id: r.player_id }}
                        className="flex items-center justify-between rounded-md border border-border/60 bg-background/60 p-2 text-sm hover:border-primary/40 hover:bg-primary/5"
                      >
                        <span className="truncate">{r.player_name}</span>
                        <span className="text-xs text-muted-foreground">
                          ACWR {r.acwr ?? "—"} · Mono {r.monotony ?? "—"}
                        </span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">No load risks detected.</p>
                )}
              </CardContent>
            </Card>

            {/* Wellness */}
            <Card>
              <CardHeader className="flex-row items-center gap-2">
                <HeartPulse className="h-4 w-4 text-primary" />
                <CardTitle className="text-sm">Wellness concerns</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-2">
                  <StatTile
                    label="Red-flag players (7d)"
                    value={q.data.wellness.red_flag_players_7d}
                  />
                  <StatTile label="Avg red-flag days" value={q.data.wellness.avg_red_flag_days} />
                </div>
                {q.data.wellness.top_wellness_concerns.length > 0 ? (
                  <div className="flex flex-col gap-1.5">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Top wellness concerns
                    </div>
                    {q.data.wellness.top_wellness_concerns.map((r) => (
                      <Link
                        key={r.player_id}
                        to="/players/$id/intelligence"
                        params={{ id: r.player_id }}
                        className="flex items-center justify-between rounded-md border border-border/60 bg-background/60 p-2 text-sm hover:border-primary/40 hover:bg-primary/5"
                      >
                        <span className="truncate">{r.player_name}</span>
                        <span className="text-xs text-muted-foreground">
                          {r.red_flag_days} red-flag day{r.red_flag_days === 1 ? "" : "s"}
                        </span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">No wellness concerns.</p>
                )}
              </CardContent>
            </Card>

            {/* Wellness Risk Overview (Phase 3C) */}
            <WellnessRiskOverviewCard data={q.data.wellness_intelligence} />



            {/* Injuries */}
            {injuriesActive && (
              <Card>
                <CardHeader className="flex-row items-center gap-2">
                  <Bandage className="h-4 w-4 text-primary" />
                  <CardTitle className="text-sm">Injury concentration</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <div className="grid grid-cols-2 gap-2">
                    <StatTile label="Active" value={q.data.injuries.active_players} />
                    <StatTile label="Recovering" value={q.data.injuries.recovering_players} />
                  </div>
                  {Object.keys(q.data.injuries.by_severity).length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(q.data.injuries.by_severity).map(([sev, count]) => (
                        <Badge key={sev} variant="outline" className="text-xs capitalize">
                          {sev.replace(/_/g, " ")}: {count}
                        </Badge>
                      ))}
                    </div>
                  )}
                  {q.data.injuries.concentrated_positions.length > 0 ? (
                    <div className="flex flex-col gap-1.5">
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        Top affected positions
                      </div>
                      {q.data.injuries.concentrated_positions.map((p, idx) => (
                        <div
                          key={`${p.position ?? "unassigned"}-${idx}`}
                          className="flex items-center justify-between rounded-md border border-border/60 bg-background/60 p-2 text-sm"
                        >
                          <span>{p.position ?? "Unassigned"}</span>
                          <span className="text-xs text-muted-foreground">
                            {p.count} player{p.count === 1 ? "" : "s"}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">No injuries currently.</p>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Corrective */}
            <Card>
              <CardHeader className="flex-row items-center gap-2">
                <Dumbbell className="h-4 w-4 text-primary" />
                <CardTitle className="text-sm">Corrective compliance</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="grid grid-cols-3 gap-2">
                  <StatTile
                    label="With active"
                    value={q.data.corrective.players_with_active_assignments}
                  />
                  <StatTile
                    label="Avg completion %"
                    value={q.data.corrective.avg_completion_pct}
                  />
                  <StatTile
                    label="Low compliance"
                    value={q.data.corrective.low_compliance_players}
                  />
                </div>
                {q.data.corrective.top_low_compliance.length > 0 ? (
                  <div className="flex flex-col gap-1.5">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Top low compliance
                    </div>
                    {q.data.corrective.top_low_compliance.map((r) => (
                      <Link
                        key={r.player_id}
                        to="/players/$id/intelligence"
                        params={{ id: r.player_id }}
                        className="flex items-center justify-between rounded-md border border-border/60 bg-background/60 p-2 text-sm hover:border-primary/40 hover:bg-primary/5"
                      >
                        <span className="truncate">{r.player_name}</span>
                        <span className="text-xs text-muted-foreground">
                          {r.completion_pct}% · {r.active} active
                        </span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">No low-compliance players.</p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Availability concerns */}
          <Card>
            <CardHeader className="flex-row items-center gap-2">
              <Activity className="h-4 w-4 text-primary" />
              <CardTitle className="text-sm">Availability concerns</CardTitle>
              <Link
                to="/availability-dashboard"
                className="ml-auto text-xs text-primary hover:underline"
              >
                Open squad availability →
              </Link>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {q.data.availability.top_concerns.length === 0 ? (
                <p className="text-xs text-muted-foreground">All players available.</p>
              ) : (
                q.data.availability.top_concerns.map((r) => (
                  <Link
                    key={r.player_id}
                    to="/players/$id/intelligence"
                    params={{ id: r.player_id }}
                    className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-background/60 p-3 text-sm hover:border-primary/40 hover:bg-primary/5"
                  >
                    <div className="flex flex-col">
                      <span className="font-medium">{r.player_name}</span>
                      <span className="text-xs text-muted-foreground">{r.primary_reason}</span>
                    </div>
                    <AvailabilityCategoryBadge category={r.category} score={r.score} />
                  </Link>
                ))
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

type WellnessIntelBundle = SquadIntelligence["wellness_intelligence"];

const WELLNESS_RISK_ROWS: Array<{
  key: keyof WellnessIntelBundle["affected"];
  countKey: keyof Omit<WellnessIntelBundle, "affected">;
  label: string;
}> = [
  { key: "declining", countKey: "declining_players", label: "Declining wellness trend" },
  { key: "poor_sleep", countKey: "poor_sleep_players", label: "Poor sleep" },
  { key: "high_fatigue", countKey: "high_fatigue_players", label: "High fatigue" },
  { key: "high_soreness", countKey: "high_soreness_players", label: "High muscle soreness" },
  { key: "high_stress", countKey: "high_stress_players", label: "High stress" },
];

function WellnessRiskOverviewCard({ data }: { data: WellnessIntelBundle }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const totalFlagged = WELLNESS_RISK_ROWS.reduce(
    (n, r) => n + (data[r.countKey] as number),
    0,
  );
  return (
    <Card>
      <CardHeader className="flex-row items-center gap-2">
        <AlertTriangle className="h-4 w-4 text-primary" />
        <CardTitle className="text-sm">Wellness risk overview</CardTitle>
        <span className="ml-auto text-[10px] uppercase tracking-wider text-muted-foreground">
          Advisory · last 14d
        </span>
      </CardHeader>
      <CardContent className="flex flex-col gap-1.5">
        {totalFlagged === 0 ? (
          <p className="text-xs text-muted-foreground">
            No wellness risk flags across the squad.
          </p>
        ) : (
          WELLNESS_RISK_ROWS.map((r) => {
            const count = data[r.countKey] as number;
            const players = data.affected[r.key];
            const isOpen = expanded === r.key;
            const disabled = count === 0;
            return (
              <div key={r.key} className="flex flex-col">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => setExpanded(isOpen ? null : r.key)}
                  className={`flex items-center justify-between rounded-md border border-border/60 bg-background/60 p-2 text-sm ${
                    disabled
                      ? "cursor-default opacity-60"
                      : "hover:border-primary/40 hover:bg-primary/5"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {disabled ? (
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50" />
                    ) : isOpen ? (
                      <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                    )}
                    {r.label}
                  </span>
                  <Badge
                    variant="outline"
                    className={
                      count === 0
                        ? ""
                        : count >= 3
                          ? "border-destructive/40 text-destructive"
                          : "border-amber-500/40 text-amber-700"
                    }
                  >
                    {count} player{count === 1 ? "" : "s"}
                  </Badge>
                </button>
                {isOpen && players.length > 0 && (
                  <div className="ml-4 mt-1 flex flex-col gap-1 border-l border-border/40 pl-3">
                    {players.map((p) => (
                      <Link
                        key={p.player_id}
                        to="/players/$id/intelligence"
                        params={{ id: p.player_id }}
                        className="rounded px-2 py-1 text-xs text-muted-foreground hover:bg-primary/5 hover:text-foreground"
                      >
                        {p.player_name}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
        <p className="mt-1 text-[11px] italic text-muted-foreground">
          Rule-based advisory. Availability decisions remain manual.
        </p>
      </CardContent>
    </Card>
  );
}

