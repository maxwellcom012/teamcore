import { createFileRoute } from "@tanstack/react-router";
import { VideoLibraryView } from "@/components/video-library/video-library-view";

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
  return <VideoLibraryView />;
}
