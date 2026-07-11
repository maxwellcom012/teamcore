import { createFileRoute, Outlet } from "@tanstack/react-router";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/corrective-programs")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      module: "corrective",
      permission: ["corrective.view", "corrective.manage"],
    }),
  component: () => <Outlet />,
});
