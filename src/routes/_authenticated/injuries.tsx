import { createFileRoute, Outlet } from "@tanstack/react-router";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/injuries")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      module: "injuries",
      permission: ["injuries.view", "injuries.manage"],
    }),
  component: () => <Outlet />,
});
