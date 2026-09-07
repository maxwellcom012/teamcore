import { createFileRoute } from "@tanstack/react-router";
import { MatchVideoStep } from "@/components/matches/match-video-step";

export const Route = createFileRoute("/_authenticated/matches/$id/video")({
  component: MatchVideoPage,
});

function MatchVideoPage() {
  const { id } = Route.useParams();
  return <MatchVideoStep matchId={id} />;
}
