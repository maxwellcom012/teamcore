import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { ClipboardList, LineChart, ListChecks, Users } from "lucide-react";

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
  const canManage = hasPermission("wellness.manage");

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
        <Card icon={ClipboardList} title="Today" description="Submit today's check-in.">
          <Button asChild size="sm" disabled={!canSubmit}>
            <Link to="/wellness/today">Open</Link>
          </Button>
        </Card>
        <Card icon={LineChart} title="My history" description="See your submission history.">
          <Button asChild size="sm" disabled={!canSubmit}>
            <Link to="/wellness/history">Open</Link>
          </Button>
        </Card>
        <Card icon={Users} title="Team dashboard" description="Staff-only overview.">
          <Button asChild size="sm" disabled={!canView}>
            <Link to="/wellness/dashboard">Open</Link>
          </Button>
        </Card>
        <Card icon={ListChecks} title="Questions" description="Manage questions.">
          <Button asChild size="sm" disabled={!canManage}>
            <Link to="/wellness/questions">Open</Link>
          </Button>
        </Card>
      </div>
    </div>
  );
}

function Card({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: typeof ClipboardList;
  title: string;
  description: string;
  children: React.ReactNode;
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
      {children}
    </div>
  );
}
