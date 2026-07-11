import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { meQueryOptions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/my-correctives")({
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(meQueryOptions());
    if (!me.activeModules.includes("corrective")) {
      throw redirect({ to: "/dashboard", search: { moduleDisabled: "corrective" } as never });
    }
    const staff = me.permissionKeys.some((k) =>
      ["corrective.view", "corrective.manage", "corrective.complete"].includes(k),
    );
    if (!staff && !me.player) {
      throw redirect({ to: "/dashboard", search: { forbidden: 1 } as never });
    }
    return me;
  },
  component: () => <Outlet />,
});
