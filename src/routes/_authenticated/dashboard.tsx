import { useEffect } from "react";
import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Users,
  CalendarCheck,
  HeartPulse,
  Bell,
  Activity,
  Bandage,
  Dumbbell,
  ArrowUpRight,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { formatDistanceToNow } from "date-fns";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LoadingRows } from "@/components/common/loading-state";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { cn } from "@/lib/utils";
import { getDashboardOverview } from "@/lib/dashboard.functions";
import { getMyTodaySubmission } from "@/lib/wellness.functions";
import { getMySrpeQueue } from "@/lib/srpe.functions";
import { getMyCorrectiveQueue } from "@/lib/corrective.functions";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";
import { AiAlertsWidget } from "@/components/ai-assistant/ai-alerts-widget";
import { AnimatedSlogan } from "@/components/common/animated-slogan";
import { useClubBranding } from "@/hooks/use-club-branding";

const dashboardSearchSchema = z.object({
  forbidden: z.union([z.literal(1), z.literal("1"), z.boolean()]).optional(),
  moduleDisabled: z.string().optional(),
});

export const Route = createFileRoute("/_authenticated/dashboard")({
  validateSearch: dashboardSearchSchema,
  component: DashboardPage,
});

const MODULE_LABELS: Record<string, string> = {
  attendance: "Attendance",
  wellness: "Wellness",
  corrective: "Corrective Programs",
  srpe: "sRPE",
  gps: "GPS",
  training_load: "Training Load",
  injuries: "Injuries",
};

function DashboardPage() {
  const search = useSearch({ from: "/_authenticated/dashboard" });
  const navigate = useNavigate();
  const {
    hasRole,
    hasPermission,
    hasAnyPermission,
    isLoading: permsLoading,
    profile,
    roleKeys,
    isModuleActive,
  } = usePermissions();
  const injuriesActive = isModuleActive("injuries");

  useEffect(() => {
    if (!search.forbidden && !search.moduleDisabled) return;
    if (search.moduleDisabled) {
      const label = MODULE_LABELS[search.moduleDisabled] ?? search.moduleDisabled;
      toast.info(`${label} is currently disabled`, {
        description: "Ask an administrator to enable this module in Module Settings.",
      });
    } else if (search.forbidden) {
      toast.error("You don't have permission to view that page");
    }
    navigate({ to: "/dashboard", search: {}, replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A player may legitimately hold personal view/submit permissions. Those
  // permissions must not promote the account to the staff dashboard.
  const isPlayerOnly = hasRole("player") && roleKeys.every((role) => role === "player");
  const canViewPlayers = hasAnyPermission(["players.view", "players.manage"]);
  const canViewAvailability = hasAnyPermission(["availability.view", "availability.manage"]);
  const canViewAttendance = hasAnyPermission(["attendance.view", "attendance.manage"]);
  const canViewWellness =
    isModuleActive("wellness") && hasAnyPermission(["wellness.view", "wellness.manage"]);
  const canViewNotifications = hasAnyPermission(["notifications.view", "notifications.manage"]);
  const canViewInjuries = hasAnyPermission(["injuries.view", "injuries.manage"]);
  const canViewCorrectives = hasAnyPermission(["corrective.view", "corrective.manage"]);
  const canViewRecentActivity =
    canViewAttendance || canViewWellness || canViewInjuries || canViewCorrectives;

  const { data, isLoading, error } = useQuery({
    queryKey: qk.dashboard.overview(),
    queryFn: () => getDashboardOverview(),
    staleTime: 60_000,
    enabled: !permsLoading && !isPlayerOnly,
  });

  if (permsLoading) {
    return <LoadingRows />;
  }
  if (isPlayerOnly) {
    const firstName =
      (profile?.display_name || profile?.full_name || profile?.email || "")
        .trim()
        .split(/\s+/)[0] || null;
    return (
      <PlayerDashboard
        firstName={firstName}
        hasPermission={hasPermission}
        canViewNotifications={canViewNotifications}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <span className="text-xs font-semibold uppercase tracking-wider text-primary">
          Overview
        </span>
        <h1 className="font-display text-2xl font-bold tracking-tight md:text-3xl">Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Snapshot of your club&rsquo;s day-to-day operations.
        </p>
      </div>

      <AiAlertsWidget />

      {isLoading ? (
        <LoadingRows />
      ) : error ? (
        <ErrorState message={(error as Error).message} />
      ) : data ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {canViewPlayers && canViewAvailability && (
              <StatCard
                label="Available players"
                value={`${data.players.available}/${data.players.total}`}
                hint={`${data.players.unavailable} unavailable`}
                icon={Users}
                to="/players"
              />
            )}
            {canViewAttendance && (
              <StatCard
                label="Latest session"
                value={
                  data.attendance.latest_session_rate == null
                    ? "—"
                    : `${data.attendance.latest_session_rate}%`
                }
                hint="Attendance rate"
                icon={CalendarCheck}
                to="/attendance"
              />
            )}
            {canViewWellness && (
              <StatCard
                label="Wellness today"
                value={`${data.wellness.completion_rate_today}%`}
                hint={`${data.wellness.submitted_today} submitted`}
                icon={HeartPulse}
                to="/wellness/dashboard"
              />
            )}
            {canViewNotifications && (
              <StatCard
                label="Unread notifications"
                value={String(data.notifications.unread_count)}
                hint="Inbox"
                icon={Bell}
                to="/notifications"
              />
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {injuriesActive && canViewInjuries && (
              <StatCard
                label="Active injuries"
                value={String(data.injuries.active)}
                hint={`${data.injuries.recovering} recovering`}
                icon={Bandage}
                to="/injuries"
              />
            )}
            {canViewCorrectives && (
              <StatCard
                label="Corrective assignments"
                value={String(data.corrective.active_assignments)}
                hint={`${data.corrective.overdue_assignments} overdue`}
                icon={Dumbbell}
                to="/corrective-programs"
              />
            )}
            {canViewPlayers && (
              <StatCard
                label="Squad size"
                value={String(data.players.total)}
                hint="Active players"
                icon={Activity}
                to="/players"
              />
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {canViewRecentActivity && <Card className="lg:col-span-2 shadow-card">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="font-display">Recent activity</CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Injuries, sessions, correctives and announcements.
                  </p>
                </div>
                <Badge variant="secondary">Last 10</Badge>
              </CardHeader>
              <CardContent>
                {data.recent_activity.length === 0 ? (
                  <EmptyState
                    icon={Activity}
                    title="Nothing to show yet"
                    description="Activity from across the platform will appear here."
                  />
                ) : (
                  <ul className="flex flex-col divide-y divide-border">
                    {data.recent_activity.map((a, i) => (
                      <li key={`${a.type}-${i}`} className="flex items-start gap-3 py-3">
                        <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" />
                        <div className="flex-1">
                          <p className="text-sm font-medium">{a.title}</p>
                          {a.detail && <p className="text-xs text-muted-foreground">{a.detail}</p>}
                        </div>
                        <span className="whitespace-nowrap text-xs text-muted-foreground">
                          {formatDistanceToNow(new Date(a.at), { addSuffix: true })}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>}

            {canViewAvailability && <Card className="shadow-card">
              <CardHeader>
                <CardTitle className="font-display">Squad availability</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">
                  Current in-force availability across the roster.
                </p>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <AvailabilityRow
                  label="Available"
                  value={data.players.available}
                  total={data.players.total}
                  tone="green"
                />
                <AvailabilityRow
                  label="Unavailable"
                  value={data.players.unavailable}
                  total={data.players.total}
                  tone="red"
                />
                <AvailabilityRow
                  label="Not set"
                  value={Math.max(
                    0,
                    data.players.total - data.players.available - data.players.unavailable,
                  )}
                  total={data.players.total}
                  tone="muted"
                />
              </CardContent>
            </Card>}
          </div>
        </>
      ) : null}
    </div>
  );
}

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  to,
}: {
  label: string;
  value: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  to: string;
}) {
  return (
    <Card className="shadow-card">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent">
          <Icon className="h-4 w-4 text-primary" />
        </div>
      </CardHeader>
      <CardContent>
        <div className="font-display text-3xl font-bold">{value}</div>
        <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
          <span>{hint}</span>
          <Link to={to} className="inline-flex items-center gap-0.5 hover:text-foreground">
            View <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

function AvailabilityRow({
  label,
  value,
  total,
  tone,
}: {
  label: string;
  value: number;
  total: number;
  tone: "green" | "red" | "muted";
}) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  const bar =
    tone === "green" ? "bg-emerald-500" : tone === "red" ? "bg-red-500" : "bg-muted-foreground/40";
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground">
          {value} · {pct}%
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div className={`h-full ${bar}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function PlayerDashboard({
  firstName,
  hasPermission,
  canViewNotifications,
}: {
  firstName: string | null;
  hasPermission: (key: string) => boolean;
  canViewNotifications: boolean;
}) {
  const branding = useClubBranding();
  // Include today's local date in the query key so a persisted cache from
  // yesterday can't mask a fresh "not submitted yet" state after midnight,
  // and force a refetch on every mount / focus / reconnect so the dashboard
  // reflects the latest server state instead of stale PWA cache.
  const today = new Date().toISOString().slice(0, 10);
  const { isModuleActive } = usePermissions();
  const canUseWellness =
    isModuleActive("wellness") &&
    (hasPermission("wellness.submit") ||
    hasPermission("wellness.view") ||
    hasPermission("wellness.manage"));
  const canUseSrpe =
    isModuleActive("srpe") &&
    (hasPermission("srpe.submit") ||
    hasPermission("srpe.view") ||
    hasPermission("srpe.manage") ||
    hasPermission("load.view"));
  const canUseCorrectives =
    isModuleActive("corrective") &&
    (hasPermission("corrective.view") ||
    hasPermission("corrective.complete") ||
    hasPermission("corrective.manage"));
  const wellness = useQuery({
    queryKey: [...qk.wellness.today, today] as const,
    queryFn: () => getMyTodaySubmission(),
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    enabled: canUseWellness,
  });
  const srpe = useQuery({
    queryKey: [...qk.srpe.myQueue, today] as const,
    queryFn: () => getMySrpeQueue(),
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    enabled: canUseSrpe,
  });
  const correctives = useQuery({
    queryKey: [...qk.corrective.myQueue, today] as const,
    queryFn: () => getMyCorrectiveQueue(),
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    enabled: canUseCorrectives,
  });

  // Pending = server responded and there is still something to do today.
  const wellnessPending = wellness.isSuccess && wellness.data == null;
  const srpePending = srpe.isSuccess && (srpe.data?.items ?? []).some((i) => !i.submitted);
  const correctivesPending = correctives.isSuccess && (correctives.data ?? []).length > 0;

  type Tile = {
    key: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    to: string;
    pending: boolean;
    pendingText: string;
    pendingCta: string;
    doneText: string;
    doneCta: string;
    doneTo: string;
  };

  const tiles: Tile[] = [
    {
      key: "wellness",
      label: "Wellness today",
      icon: HeartPulse,
      to: "/wellness/today",
      pending: wellnessPending,
      pendingText: "You haven't completed today's check-in — tap to answer now.",
      pendingCta: "Answer now",
      doneText: "Today's check-in submitted ✓ — view results",
      doneCta: "View",
      doneTo: "/wellness/history",
    },
    {
      key: "srpe",
      label: "Training load",
      icon: Activity,
      to: "/training-load/submit",
      pending: srpePending,
      pendingText: "You haven't rated today's session — add your sRPE.",
      pendingCta: "Rate now",
      doneText: "Today's rating recorded ✓ — view training load",
      doneCta: "View",
      doneTo: "/training-load",
    },
    {
      key: "correctives",
      label: "My correctives",
      icon: Dumbbell,
      to: "/my-correctives",
      pending: correctivesPending,
      pendingText: "You have a corrective program to complete — continue today's exercises.",
      pendingCta: "Continue",
      doneText: "Exercises completed ✓ — view history",
      doneCta: "View",
      doneTo: "/my-correctives/history",
    },
  ].filter((tile) => {
    if (tile.key === "wellness") return canUseWellness;
    if (tile.key === "srpe") return canUseSrpe;
    if (tile.key === "correctives") return canUseCorrectives;
    return true;
  });

  const notifications: Tile = {
    key: "notifications",
    label: "Notifications",
    icon: Bell,
    to: "/notifications",
    pending: false,
    pendingText: "",
    pendingCta: "",
    doneText: "Announcements and updates",
    doneCta: "Open",
    doneTo: "/notifications",
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <span className="text-xs font-semibold uppercase tracking-wider text-primary">
          Overview
        </span>
        <h1 className="font-display text-2xl font-bold tracking-tight md:text-3xl">
          {firstName ? `Welcome back, ${firstName}` : "Welcome back"}
        </h1>
        <p className="text-sm text-muted-foreground">
          Your personal dashboard — check in, review your program, and stay up to date.
        </p>
        <div className="mt-2 flex items-center gap-2">
          <span className="h-px w-8 bg-gradient-brand" />
          <AnimatedSlogan className="text-xs tracking-[0.35em]">
            {branding.slogan}
          </AnimatedSlogan>
          <span className="h-px flex-1 bg-gradient-brand opacity-40" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {[...tiles, ...(canViewNotifications ? [notifications] : [])].map((t) => {
          const to = t.pending ? t.to : t.doneTo;
          const text = t.pending ? t.pendingText : t.doneText;
          const cta = t.pending ? t.pendingCta : t.doneCta;
          return (
            <Link
              key={t.key}
              to={to}
              className="group block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Card
                className={cn(
                  "relative overflow-hidden shadow-card transition-all duration-150",
                  "cursor-pointer select-none",
                  "group-hover:-translate-y-0.5 group-hover:shadow-lg",
                  "group-active:scale-[0.98] group-active:shadow-sm group-active:brightness-95",
                  "group-active:backdrop-blur-sm",
                  t.pending &&
                    "ring-2 ring-primary/70 shadow-glow before:pointer-events-none before:absolute before:inset-0 before:rounded-[inherit] before:bg-primary/[0.04]",
                )}
              >
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    {t.label}
                  </CardTitle>
                  <div
                    className={cn(
                      "relative flex h-9 w-9 items-center justify-center rounded-lg bg-accent transition-transform group-active:scale-90",
                      t.pending && "animate-pulse",
                    )}
                  >
                    <t.icon className="h-4 w-4 text-primary" />
                    {t.pending && (
                      <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-destructive ring-2 ring-background" />
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  <p
                    className={cn(
                      "text-sm",
                      t.pending ? "font-medium text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {text}
                  </p>
                  <div className="mt-3">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition-colors",
                        t.pending
                          ? "bg-primary text-primary-foreground group-hover:bg-primary/90"
                          : "text-muted-foreground group-hover:text-foreground",
                      )}
                    >
                      {cta} <ArrowUpRight className="h-3 w-3" />
                    </span>
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
