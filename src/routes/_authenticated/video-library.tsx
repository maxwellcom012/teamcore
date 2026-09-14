import { createFileRoute } from "@tanstack/react-router";

import { ErrorState } from "@/components/common/error-state";
import { LoadingRows } from "@/components/common/loading-state";
import { VideoLibraryView } from "@/components/video-library/video-library-view";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/video-library")({
  head: () => ({
    meta: [
      { title: "Video Library — SHABANA FC" },
      {
        name: "description",
        content:
          "Clip playlists across every analysed match, with folder downloads of tagged moments.",
      },
      { property: "og:title", content: "Video Library — SHABANA FC" },
      {
        property: "og:description",
        content:
          "Clip playlists across every analysed match, with folder downloads of tagged moments.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VideoLibraryPage,
});

function VideoLibraryPage() {
  const { hasPermission, isLoading } = usePermissions();
  if (isLoading) return <LoadingRows rows={6} />;
  if (!hasPermission("video_library.view")) {
    return (
      <ErrorState
        message="You do not have permission to open the Video Library."
        reset={() => window.history.back()}
      />
    );
  }
  return <VideoLibraryView />;
}
