import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";

import { ErrorState } from "@/components/common/error-state";
import { LoadingRows } from "@/components/common/loading-state";
import { MeetingsView } from "@/components/telestration/meetings-view";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/meetings")({
  head: () => ({
    meta: [
      { title: "Tactical Meetings — SHABANA FC" },
      {
        name: "description",
        content:
          "Build tactical meeting decks from tagged match moments and present them full screen with their drawings.",
      },
      { property: "og:title", content: "Tactical Meetings — SHABANA FC" },
      {
        property: "og:description",
        content:
          "Build tactical meeting decks from tagged match moments and present them full screen with their drawings.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MeetingsPage,
});

function MeetingsPage() {
  const { hasPermission, isModuleActive, isLoading } = usePermissions();
  const isChild = useRouterState({
    select: (s) => s.location.pathname.replace(/\/+$/, "") !== "/meetings",
  });

  if (isChild) return <Outlet />;
  if (isLoading) return <LoadingRows rows={6} />;
  if (!isModuleActive("telestration")) {
    return (
      <ErrorState
        message="The Telestration & Meetings module is not enabled for this club."
        reset={() => window.history.back()}
      />
    );
  }
  if (!hasPermission("telestration.view")) {
    return (
      <ErrorState
        message="You do not have permission to open tactical meetings."
        reset={() => window.history.back()}
      />
    );
  }
  return <MeetingsView />;
}
