import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { meQueryOptions, readOfflineMe } from "@/hooks/use-permissions";
import { WellnessNav } from "@/components/wellness/wellness-nav";

export const Route = createFileRoute("/_authenticated/wellness")({
  beforeLoad: async ({ context }) => {
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    const me = offline
      ? (context.queryClient.getQueryData(meQueryOptions().queryKey) ?? readOfflineMe())
      : await context.queryClient.ensureQueryData(meQueryOptions());
    if (!me) throw redirect({ to: "/dashboard" });
    if (!me.activeModules.includes("wellness")) {
      throw redirect({
        to: "/dashboard",
        search: { moduleDisabled: "wellness" } as never,
      });
    }
    const staffAccess = me.permissionKeys.some((key) =>
      ["wellness.view", "wellness.manage"].includes(key),
    );
    if (!staffAccess && !me.player) {
      throw redirect({
        to: "/dashboard",
        search: { forbidden: 1 } as never,
      });
    }
    return me;
  },
  component: () => (
    <div className="flex flex-col gap-4">
      <WellnessNav />
      <Outlet />
    </div>
  ),
});
