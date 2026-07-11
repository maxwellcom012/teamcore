import { Link, useRouterState } from "@tanstack/react-router";
import { usePermissions } from "@/hooks/use-permissions";
import { cn } from "@/lib/utils";

export function WellnessNav() {
  const { hasAnyPermission, hasPermission, player } = usePermissions();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const canView = hasAnyPermission(["wellness.view", "wellness.manage"]);
  const canManage = hasPermission("wellness.manage");
  const canSubmit = !!player;

  const tabs: { to: string; label: string; show: boolean }[] = [
    { to: "/wellness/dashboard", label: "Dashboard", show: canView },
    { to: "/wellness/today", label: "Today", show: canSubmit },
    { to: "/wellness/history", label: "History", show: canSubmit },
    { to: "/wellness/questions", label: "Questions", show: canManage },
    { to: "/wellness/settings", label: "Settings", show: canManage },
  ];

  const visible = tabs.filter((t) => t.show);
  if (visible.length <= 1) return null;

  return (
    <div className="flex flex-wrap gap-1 border-b border-border">
      {visible.map((t) => {
        const active = pathname === t.to || pathname.startsWith(t.to + "/");
        return (
          <Link
            key={t.to}
            to={t.to}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}
