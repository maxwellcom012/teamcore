import { Link, useRouterState } from "@tanstack/react-router";
import { usePermissions } from "@/hooks/use-permissions";
import { cn } from "@/lib/utils";

export function NotificationsNav() {
  const { hasAnyPermission } = usePermissions();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const canAdmin = hasAnyPermission(["notifications.view", "notifications.manage"]);

  const tabs: { to: string; label: string; show: boolean; exact?: boolean }[] = [
    { to: "/notifications", label: "Inbox", show: true, exact: true },
    { to: "/notifications/templates", label: "Templates", show: canAdmin },
    { to: "/notifications/schedules", label: "Schedules", show: canAdmin },
    { to: "/notifications/admin", label: "Admin", show: canAdmin },
  ];
  const visible = tabs.filter((t) => t.show);
  if (visible.length <= 1) return null;

  return (
    <div className="flex flex-wrap gap-1 border-b border-border">
      {visible.map((t) => {
        const active = t.exact
          ? pathname === t.to
          : pathname === t.to || pathname.startsWith(t.to + "/");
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
