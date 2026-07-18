import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  Bandage,
  Dumbbell,
  Flag,
  ShieldCheck,
  Clock,
} from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { qk } from "@/lib/query-keys";
import {
  getPlayerIntelligence,
  getPlayerTimeline,
  getPlayerWellnessIntelligence,
} from "@/lib/intelligence.functions";
import { AvailabilityCategoryBadge } from "@/components/intelligence/availability-category-badge";
import { RiskIndicatorBadge } from "@/components/intelligence/risk-indicator-badge";
import { PlayerTimeline } from "@/components/intelligence/player-timeline";
import { WellnessIntelligenceSection } from "@/components/intelligence/wellness-intelligence-section";
import { WellnessComplianceCard } from "@/components/intelligence/wellness-compliance-card";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/players/$id/intelligence")({
  component: PlayerIntelligencePage,
});

function PlayerIntelligencePage() {
  const { id } = Route.useParams();
  const { isModuleActive } = usePermissions();
  const injuriesActive = isModuleActive("injuries");
  const intel = useQuery({
    queryKey: qk.intelligence.player(id),
    queryFn: () => getPlayerIntelligence({ data: { playerId: id } }),
  });
  const tl = useQuery({
    queryKey: qk.intelligence.timeline(id),
    queryFn: () => getPlayerTimeline({ data: { playerId: id, limit: 60 } }),
  });
  const wi = useQuery({
    queryKey: qk.intelligence.wellnessPlayer(id),
    queryFn: () => getPlayerWellnessIntelligence({ data: { playerId: id } }),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Squad · Intelligence"
        title={intel.data?.player_name ?? "Player intelligence"}
        description="Read-only performance intelligence. All indicators are advisory."
        actions={
          <div className="flex gap-2">
            <Button asChild size="sm" variant="outline">
              <Link to="/players/$id" params={{ id }}>Profile</Link>
            </Button>
            <Button asChild size="sm" variant="ghost">
              <Link to="/availability-dashboard">Squad availability</Link>
            </Button>
          </div>
        }
      />

      <TabBar id={id} active="intelligence" />

      {intel.isLoading ? (
        <LoadingRows rows={6} />
      ) : intel.error ? (
        <ErrorState message={(intel.error as Error).message} reset={() => intel.refetch()} />
      ) : !intel.data ? null : (
        <>
          {/* Availability header */}
          <Card>
            <CardContent className="flex flex-wrap items-center gap-4 py-4">
              <div className="flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Availability
                </span>
                <div className="flex items-center gap-2">
                  <AvailabilityCategoryBadge
                    category={intel.data.availability.category}
                    score={intel.data.availability.score}
                  />
                  <span className="text-xs text-muted-foreground">
                    Score (advisory): {intel.data.availability.score}/100
                  </span>
                </div>
                <span className="text-xs text-muted-foreground">
                  {intel.data.availability.primary_reason}
                </span>
              </div>
              <div className="ml-auto flex flex-wrap gap-2">
                {intel.data.risk_indicators.length === 0 ? (
                  <span className="text-xs text-muted-foreground">No active risk indicators</span>
                ) : (
                  intel.data.risk_indicators.map((i) => (
                    <RiskIndicatorBadge key={i.key} indicator={i} />
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          {/* KPI grid */}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <SectionCard title="Training Load" icon={Activity}>
              <KV label="Acute (7d)" value={intel.data.training_load.acute} />
              <KV label="Chronic (28d)" value={intel.data.training_load.chronic} />
              <KV
                label="ACWR"
                value={intel.data.training_load.acwr ?? "—"}
                tone={
                  intel.data.training_load.acwr !== null &&
                  intel.data.training_load.acwr > 1.5
                    ? "warn"
                    : undefined
                }
              />
              <KV
                label="Monotony"
                value={intel.data.training_load.monotony ?? "—"}
                tone={
                  intel.data.training_load.monotony !== null &&
                  intel.data.training_load.monotony > 2
                    ? "warn"
                    : undefined
                }
              />
              <KV label="Strain" value={intel.data.training_load.strain ?? "—"} />
              <KV
                label="Risk"
                value={intel.data.training_load.risk_level}
                tone={
                  intel.data.training_load.risk_level === "high"
                    ? "danger"
                    : intel.data.training_load.risk_level === "moderate"
                      ? "warn"
                      : undefined
                }
              />
            </SectionCard>




            {injuriesActive && (
              <SectionCard title="Medical" icon={Bandage}>
                <KV
                  label="Active injury"
                  value={intel.data.injury.active_injury?.injury_type ?? "None"}
                  tone={intel.data.injury.active_injury ? "danger" : undefined}
                />
                <KV
                  label="Recovering"
                  value={intel.data.injury.recovering_injury?.injury_type ?? "—"}
                />
                <KV label="History count" value={intel.data.injury.injury_history_count} />
                {intel.data.injury.active_injury?.expected_return_date && (
                  <KV
                    label="Expected return"
                    value={intel.data.injury.active_injury.expected_return_date}
                  />
                )}
              </SectionCard>
            )}

            <SectionCard title="Correctives" icon={Dumbbell}>
              <KV label="Active assignments" value={intel.data.corrective.active_assignments} />
              <KV label="Completion" value={`${intel.data.corrective.completion_pct}%`} />
              <KV label="Adherence" value={`${intel.data.corrective.adherence_pct}%`} />
              <KV
                label="Compliance risk"
                value={intel.data.corrective.compliance_risk ?? "—"}
                tone={intel.data.corrective.compliance_risk === "high" ? "danger" : undefined}
              />
            </SectionCard>

            <SectionCard title="RTP Readiness" icon={ShieldCheck}>
              <KV
                label="Level"
                value={intel.data.rtp.readiness_level ?? "—"}
                tone={
                  intel.data.rtp.readiness_level === "not_ready"
                    ? "danger"
                    : intel.data.rtp.readiness_level === "monitor"
                      ? "warn"
                      : undefined
                }
              />
              <KV label="Score" value={intel.data.rtp.readiness_score ?? "—"} />
              <p className="mt-2 text-[11px] italic text-muted-foreground">
                Decision-support only. Medical staff retain final authority.
              </p>
            </SectionCard>

            <SectionCard title="Availability details" icon={Flag}>
              <KV label="Current state" value={intel.data.availability.status ?? "—"} />
              <KV label="Source" value={intel.data.availability.source ?? "—"} />
              <KV
                label="Since"
                value={
                  intel.data.availability.since
                    ? intel.data.availability.since.slice(0, 10)
                    : "—"
                }
              />
            </SectionCard>
          </div>

          <WellnessIntelligenceSection
            data={wi.data}
            isLoading={wi.isLoading}
            error={wi.error as Error | null}
          />

          <WellnessComplianceCard playerId={id} />




          <Card>
            <CardHeader className="flex-row items-center gap-2">
              <Clock className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-sm">Timeline</CardTitle>
            </CardHeader>
            <CardContent>
              {tl.isLoading ? (
                <LoadingRows rows={4} />
              ) : tl.error ? (
                <ErrorState message={(tl.error as Error).message} reset={() => tl.refetch()} />
              ) : (
                <PlayerTimeline events={tl.data ?? []} />
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function TabBar({ id, active }: { id: string; active: "profile" | "intelligence" }) {
  const base = "rounded-md px-3 py-1.5 text-sm";
  return (
    <div className="flex gap-1 rounded-lg bg-muted/50 p-1">
      <Link
        to="/players/$id"
        params={{ id }}
        className={`${base} ${active === "profile" ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
      >
        Profile
      </Link>
      <Link
        to="/players/$id/intelligence"
        params={{ id }}
        className={`${base} ${active === "intelligence" ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
      >
        Intelligence
      </Link>
    </div>
  );
}

function SectionCard({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: typeof Activity;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-center gap-2">
        <Icon className="h-4 w-4 text-primary" />
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm">{children}</CardContent>
    </Card>
  );
}

function KV({
  label,
  value,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  tone?: "warn" | "danger";
}) {
  const cls =
    tone === "danger"
      ? "text-destructive font-medium"
      : tone === "warn"
        ? "text-amber-600 font-medium"
        : "text-foreground";
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-xs uppercase tracking-wider text-muted-foreground">{label}</span>
      <span className={`text-sm ${cls}`}>{value}</span>
    </div>
  );
}
