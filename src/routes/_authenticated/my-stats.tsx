import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { PlayerProfileStatisticsView } from "@/components/player-profile";
import { MyMatchMaps } from "@/components/player-profile/my-match-maps";
import { MyStatGroupsView } from "@/components/player-profile/my-stat-groups-view";
import { MyIndividualAnalysis } from "@/components/player-profile/my-individual-analysis";
import { MyClipList } from "@/components/player-profile/my-clip-list";
import { MyTeamMatch } from "@/components/player-profile/my-team-match";
import { MultiMatchClipProvider } from "@/components/matches/maps/video/multi-match-clip-provider";
import { listMyVideoSources } from "@/lib/my-analysis.functions";
import { usePermissions } from "@/hooks/use-permissions";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import type { VideoSourceRow } from "@/lib/matches/video-sync";

export const Route = createFileRoute("/_authenticated/my-stats")({
  head: () => ({
    meta: [
      { title: "My Stats | SHABANA FC" },
      {
        name: "description",
        content: "Your personal match statistics, individual analysis and video moments.",
      },
      { property: "og:title", content: "My Stats | SHABANA FC" },
      {
        property: "og:description",
        content: "Your personal match statistics, individual analysis and video moments.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MyStatsPage,
});

type TabKey = "numbers" | "analysis" | "maps" | "team";

function MyStatsPage() {
  const { player, hasPermission, isLoading } = usePermissions();
  const [tab, setTab] = useState<TabKey>("numbers");
  const readSourcesFn = useServerFn(listMyVideoSources);

  const readSources = useMemo(
    () =>
      (matchId: string): Promise<VideoSourceRow[]> =>
        readSourcesFn({ data: { matchId } }) as unknown as Promise<VideoSourceRow[]>,
    [readSourcesFn],
  );

  // The clip overlay only needs a caption; personal clips are all mine.
  const roster = useMemo<Map<string, RosterPlayer>>(() => {
    const map = new Map<string, RosterPlayer>();
    if (player?.id) {
      map.set(player.id, {
        id: player.id,
        full_name: "Me",
        jersey_number: null,
        primary_position: null,
      } as RosterPlayer);
    }
    return map;
  }, [player]);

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
    <MultiMatchClipProvider roster={roster} sourceKey="my-video-sources" readSources={readSources}>
      <div className="flex flex-col gap-6">
        <PageHeader
          eyebrow="My Statistics"
          title="My Stats"
          description="Your own numbers, your own radar, your own maps and video moments."
        />

        <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)} className="w-full">
          <TabsList className="grid h-auto w-full grid-cols-2 sm:grid-cols-4">
            <TabsTrigger value="numbers" className="text-xs sm:text-sm">
              My Numbers
            </TabsTrigger>
            <TabsTrigger value="team" className="text-xs sm:text-sm">
              Team &amp; Video
            </TabsTrigger>
            <TabsTrigger value="analysis" className="text-xs sm:text-sm">
              Individual Analysis
            </TabsTrigger>
            <TabsTrigger value="maps" className="text-xs sm:text-sm">
              Maps &amp; Video
            </TabsTrigger>
          </TabsList>

          <TabsContent value="numbers" className="mt-4 flex min-w-0 flex-col gap-6">
            <MyStatGroupsView />
            <PlayerProfileStatisticsView playerId={player.id} />
          </TabsContent>

          <TabsContent value="analysis" className="mt-4 min-w-0">
            <MyIndividualAnalysis />
          </TabsContent>

          <TabsContent value="maps" className="mt-4 flex min-w-0 flex-col gap-6">
            <MyMatchMaps />
            <MyClipList />
          </TabsContent>
          <TabsContent value="team" className="mt-4">
            <MyTeamMatch />
          </TabsContent>
        </Tabs>
      </div>
    </MultiMatchClipProvider>
  );
}
