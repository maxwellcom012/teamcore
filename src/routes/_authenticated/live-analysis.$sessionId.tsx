import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { LiveAnalysisWorkspace } from "@/components/live-analysis/live-analysis-workspace";
import { getLiveSession } from "@/lib/live-analysis/live-analysis.functions";
import { listPlayers } from "@/lib/players.functions";
import { qk } from "@/lib/query-keys";
import { isLocalSessionId, localSessionPayload } from "@/lib/live-analysis/local-sessions";
import { usePermissions } from "@/hooks/use-permissions";
import type { RosterPlayer } from "@/components/matches/squad-picker";

export const Route = createFileRoute("/_authenticated/live-analysis/$sessionId")({
  head: () => ({
    meta: [
      { title: "Live Session | SHABANA FC" },
      {
        name: "description",
        content:
          "Run a live tactical observation session with an authoritative clock, build-up sequences and channel tagging.",
      },
      { property: "og:title", content: "Live Session | SHABANA FC" },
      {
        property: "og:description",
        content: "Live tactical tagging workspace for SHABANA FC analysts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LiveSessionPage,
});

function LiveSessionPage() {
  const { sessionId } = Route.useParams();
  const { hasPermission } = usePermissions();
  const canTag = hasPermission("match_analysis.tag") || hasPermission("match_analysis.manage");

  const sessionQ = useQuery({
    queryKey: ["live-analysis", "session-head", sessionId],
    networkMode: isLocalSessionId(sessionId) ? "always" : "online",
    queryFn: async () =>
      isLocalSessionId(sessionId)
        ? localSessionPayload(sessionId)
        : getLiveSession({ data: { sessionId } }),
    staleTime: 0,
  });
  const rosterQ = useQuery({
    queryKey: qk.players.list({ status: "active" }),
    queryFn: () => listPlayers({ data: { status: "active", page: 1, pageSize: 200 } }),
  });

  if (!canTag) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        You do not have permission to run live game analysis.
      </div>
    );
  }
  if (!sessionQ.data || !rosterQ.data) {
    return <div className="p-6 text-sm text-muted-foreground">Loading live session…</div>;
  }

  const session = sessionQ.data.session;
  const roster = (rosterQ.data.rows ?? []) as RosterPlayer[];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Live Game Analysis"
        title={`vs ${session.opponent}`}
        description={`${session.session_date}${session.competition ? ` · ${session.competition}` : ""}`}
        actions={
          <Button asChild size="sm" variant="outline">
            <Link to="/live-analysis">All sessions</Link>
          </Button>
        }
      />
      <LiveAnalysisWorkspace sessionId={sessionId} roster={roster} />
    </div>
  );
}
