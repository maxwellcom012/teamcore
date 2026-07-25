import { createFileRoute, Outlet } from "@tanstack/react-router";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/matches")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      module: "match_analysis",
      permission: [
        "match_analysis.view",
        "match_analysis.manage",
        "match_analysis.tag",
        "match_analysis.review",
      ],
    }),
  component: () => <Outlet />,
});
