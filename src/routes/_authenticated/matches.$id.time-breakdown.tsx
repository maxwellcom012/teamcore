import { createFileRoute } from "@tanstack/react-router";
import { guardRoute } from "@/lib/module-guard";
import { TimeBreakdownView } from "@/components/match-time-breakdown/time-breakdown-view";

export const Route = createFileRoute("/_authenticated/matches/$id/time-breakdown")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      module: "time_breakdown",
      permission: ["match_analysis.view", "match_analysis.manage"],
    }),
  component: TimeBreakdownPage,
});

function TimeBreakdownPage() {
  const { id } = Route.useParams();
  return <TimeBreakdownView matchId={id} />;
}
