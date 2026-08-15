import { Link, useRouterState } from "@tanstack/react-router";
import { CalendarCheck, BarChart3, Archive } from "lucide-react";
import { usePermissions } from "@/hooks/use-permissions";
import { cn } from "@/lib/utils";

export function AttendanceTabs() {
  const { hasPermission } = usePermissions();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const canDashboard = hasPermission("attendance.view") || hasPermission("attendance.manage");
  const canManage = hasPermission("attendance.manage");

  const tabs = [
    {
      to: "/attendance",
      label: "Sessions",
      icon: CalendarCheck,
      active: pathname === "/attendance",
      visible: true,
    },
    {
      to: "/attendance/dashboard",
      label: "Dashboard",
      icon: BarChart3,
      active: pathname === "/attendance/dashboard",
      visible: canDashboard,
    },
    {
      to: "/attendance/archive",
      label: "Archive",
      icon: Archive,
      active: pathname === "/attendance/archive",
      visible: canManage,
    },
  ].filter((t) => t.visible);


  if (tabs.length < 2) return null;

  return (
    <div className="-mx-1 mb-4 flex gap-1 overflow-x-auto rounded-lg border border-border/60 bg-muted/40 p-1">
      {tabs.map((t) => (
        <Link
          key={t.to}
          to={t.to}
          className={cn(
            "inline-flex shrink-0 items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition",
            t.active
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <t.icon className="h-4 w-4" />
          <span>{t.label}</span>
        </Link>
      ))}
    </div>
  );
}
