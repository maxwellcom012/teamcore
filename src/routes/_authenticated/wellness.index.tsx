import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { HeartPulse, ClipboardList, LineChart, ListChecks, Users } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/wellness/")({
  component: WellnessIndex,
});

function WellnessIndex() {
  const { hasPermission, hasAnyPermission, isLoading } = usePermissions();
  if (isLoading) return null;

  const canView = hasAnyPermission(["wellness.view", "wellness.manage"]);
  const canSubmit = hasPermission("wellness.submit");

  // Staff → dashboard, Players → today
  if (canView) return <Navigate to="/wellness/dashboard" replace />;
  if (canSubmit) return <Navigate to="/wellness/today" replace />;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Performance"
        title="Wellness"
        description="Daily wellness check-ins and team insights."
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Tile
          icon={ClipboardList}
          title="Today's check-in"
          description="Fill in your daily wellness form."
          to="/wellness/today"
          disabled={!canSubmit}
        />
        <Tile
          icon={LineChart}
          title="History"
          description="See your submission trends."
          to="/wellness/history"
          disabled={!canSubmit}
        />
        <Tile
          icon={Users}
          title="Team dashboard"
          description="Staff view of team wellness."
          to="/wellness/dashboard"
          disabled={!canView}
        />
        <Tile
          icon={ListChecks}
          title="Questions"
          description="Configure wellness questions."
          to="/wellness/questions"
          disabled={!hasPermission("wellness.manage")}
        />
      </div>
    </div>
  );
}

function Tile({
  icon: Icon,
  title,
  description,
  to,
  disabled,
}: {
  icon: typeof HeartPulse;
  title: string;
  description: string;
  to: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent">
          <Icon className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h3 className="font-semibold">{title}</h3>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
      <Button asChild size="sm" variant="secondary" disabled={disabled}>
        <Link to={disabled ? "/wellness" : (to as "/wellness/today")}>Open</Link>
      </Button>
    </div>
  );
}
