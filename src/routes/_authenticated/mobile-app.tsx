import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/error-state";
import { guardRoute } from "@/lib/module-guard";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/mobile-app")({
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "settings.manage" }),
  component: MobileAppLayout,
  errorComponent: ({ error, reset }) => <ErrorState message={(error as Error).message} reset={reset} />,
});

function MobileAppLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const tabs: { to: string; label: string; exact?: boolean }[] = [
    { to: "/mobile-app", label: "Status", exact: true },
    { to: "/mobile-app/devices", label: "Devices" },
    { to: "/mobile-app/coverage", label: "Player coverage" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Administration"
        title="Mobile app"
        description="Manage how the club app behaves when installed on players' and staff phones."
      />

      <div className="flex flex-wrap gap-1 border-b border-border">
        {tabs.map((t) => {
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

      <Outlet />
    </div>
  );
}
