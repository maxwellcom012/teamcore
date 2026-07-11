import { createFileRoute, Outlet } from "@tanstack/react-router";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/training-load")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      module: "srpe",
      permission: ["srpe.view", "srpe.manage", "srpe.submit", "load.view"],
    }),
  component: () => <Outlet />,
});
