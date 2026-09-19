import { createFileRoute, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { ErrorState } from "@/components/common/error-state";
import { LoadingRows } from "@/components/common/loading-state";
import { DeckPresenter, buildSlideViews } from "@/components/telestration/deck-presenter";
import { getDeck as getDeckFn } from "@/lib/telestration.functions";
import { usePermissions } from "@/hooks/use-permissions";
import { qk } from "@/lib/query-keys";
import type { VideoSourceRow } from "@/lib/matches/video-sync";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

export const Route = createFileRoute("/_authenticated/meetings/$id/present")({
  head: () => ({
    meta: [
      { title: "Present Tactical Meeting — SHABANA FC" },
      {
        name: "description",
        content: "Full screen presentation of tagged match moments with their tactical drawings.",
      },
      { property: "og:title", content: "Present Tactical Meeting — SHABANA FC" },
      {
        property: "og:description",
        content: "Full screen presentation of tagged match moments with their tactical drawings.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PresentPage,
});

function PresentPage() {
  const { id } = useParams({ from: "/_authenticated/meetings/$id/present" });
  const { hasPermission, isLoading } = usePermissions();
  const getDeck = useServerFn(getDeckFn);

  const deckQ = useQuery({
    queryKey: qk.telestration.deck(id),
    queryFn: () => getDeck({ data: { id } }),
  });

  if (isLoading || deckQ.isLoading) return <LoadingRows rows={6} />;
  if (!hasPermission("telestration.view")) {
    return (
      <ErrorState
        message="You do not have permission to present tactical meetings."
        reset={() => window.history.back()}
      />
    );
  }
  if (deckQ.isError) {
    return <ErrorState message="This meeting could not be loaded." reset={() => deckQ.refetch()} />;
  }
  if (!deckQ.data) {
    return (
      <ErrorState
        message="This meeting could not be found. It may have been deleted."
        reset={() => window.history.back()}
      />
    );
  }

  const data = deckQ.data;
  const slides = buildSlideViews(
    data.slides,
    data.events as unknown as OverlayEvent[],
    data.annotations,
    data.matches,
  );

  return (
    <DeckPresenter
      title={data.deck.title}
      slides={slides}
      sources={data.sources as unknown as VideoSourceRow[]}
    />
  );
}
