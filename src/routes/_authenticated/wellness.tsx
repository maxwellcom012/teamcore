import { createFileRoute, Outlet } from "@tanstack/react-router";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/wellness")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      module: "wellness",
      permission: ["wellness.view", "wellness.manage", "wellness.submit"],
    }),
  component: () => <Outlet />,
});
