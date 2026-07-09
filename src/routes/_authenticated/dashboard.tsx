import { createFileRoute } from "@tanstack/react-router";
import { Users, CalendarCheck, HeartPulse, Bell } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: DashboardPage,
});

const stats = [
  { label: "Active players", value: "—", icon: Users, hint: "Squad size" },
  { label: "Attendance (7d)", value: "—", icon: CalendarCheck, hint: "Sessions logged" },
  { label: "Wellness alerts", value: "—", icon: HeartPulse, hint: "Requires review" },
  { label: "Notifications", value: "—", icon: Bell, hint: "Unread" },
];

function DashboardPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <span className="text-xs font-semibold uppercase tracking-wider text-primary">
          Overview
        </span>
        <h1 className="font-display text-2xl font-bold tracking-tight md:text-3xl">
          Dashboard
        </h1>
        <p className="text-sm text-muted-foreground">
          Snapshot of your club's day-to-day operations.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="shadow-card">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {s.label}
              </CardTitle>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent">
                <s.icon className="h-4 w-4 text-primary" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="font-display text-3xl font-bold">{s.value}</div>
              <p className="mt-1 text-xs text-muted-foreground">{s.hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2 shadow-card">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="font-display">Recent activity</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                Training, matches, wellness check-ins.
              </p>
            </div>
            <Badge variant="secondary">Live soon</Badge>
          </CardHeader>
          <CardContent>
            <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted-foreground">
              Activity feed will appear here
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="font-display">Squad availability</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              Fit, injured and doubtful players.
            </p>
          </CardHeader>
          <CardContent>
            <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted-foreground">
              Availability breakdown
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
