import { createFileRoute, Outlet } from "@tanstack/react-router";
import { guardRoute } from "@/lib/guard-route";

export const Route = createFileRoute("/_authenticated/matches")({
  beforeLoad: ({ context }) =>
    guardRoute(context, {
      permission: ["match_analysis.view", "match_analysis.manage", "match_analysis.tag", "match_analysis.review"],
      module: "match_analysis",
    }),
  component: () => <Outlet />,
});
