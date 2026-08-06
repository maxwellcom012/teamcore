import { createFileRoute, Navigate } from "@tanstack/react-router";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { PlayerProfileStatisticsView } from "@/components/player-profile";
import { MyMatchMaps } from "@/components/player-profile/my-match-maps";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/my-stats")({
  component: MyStatsPage,
});

function MyStatsPage() {
  const { player, hasPermission, isLoading } = usePermissions();

  if (isLoading) return <LoadingRows rows={6} />;

  if (!hasPermission("stats.view") && !hasPermission("stats.manage")) {
    return (
      <ErrorState
        message="You do not have permission to view statistics."
        reset={() => window.history.back()}
      />
    );
  }

  if (!player?.id) {
    // Non-player accounts (admin/coach/analyst) don't have personal stats;
    // send them to the full statistics center instead.
    return <Navigate to="/matches/statistics" />;
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="My Statistics"
        title="My Stats"
        description="Your appearances, output, and per-90 metrics across all competitions."
      />
      <PlayerProfileStatisticsView playerId={player.id} />
      <MyMatchMaps />
    </div>
  );
}
