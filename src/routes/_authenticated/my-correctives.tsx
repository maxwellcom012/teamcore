import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { meQueryOptions, readOfflineMe } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/my-correctives")({
  beforeLoad: async ({ context }) => {
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    const me = offline
      ? (context.queryClient.getQueryData(meQueryOptions().queryKey) ?? readOfflineMe())
      : await context.queryClient.ensureQueryData(meQueryOptions());
    if (!me) throw redirect({ to: "/dashboard" });
    if (!me.activeModules.includes("corrective")) {
      throw redirect({ to: "/dashboard", search: { moduleDisabled: "corrective" } as never });
    }
    if (!me.player) {
      throw redirect({ to: "/dashboard", search: { forbidden: 1 } as never });
    }
    const isStaff = me.permissionKeys.some((k) =>
      ["corrective.view", "corrective.manage"].includes(k),
    );
    if (isStaff) {
      throw redirect({ to: "/corrective-programs", search: {} as never });
    }
    return me;

  },
  component: () => <Outlet />,
});
