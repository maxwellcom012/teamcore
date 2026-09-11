import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/common/page-header";
import { TeamNav } from "@/components/team-profile";
import { TeamSetPiecesView } from "@/components/team-set-pieces";

export const Route = createFileRoute("/_authenticated/team/set-pieces")({
  component: TeamSetPiecesPage,
  head: () => ({
    meta: [
      { title: "Team Set Pieces & Goalkeeper — SHABANA FC" },
      {
        name: "description",
        content:
          "Corners, free kicks, throw-ins, goal kicks and penalties for and against, plus saves, save locations and goalkeeper distribution, built only from tagged events.",
      },
      { property: "og:title", content: "Team Set Pieces & Goalkeeper — SHABANA FC" },
      {
        property: "og:description",
        content:
          "Own-team set-piece and goalkeeper analysis with honest reporting of anything the tagging taxonomy does not carry.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function TeamSetPiecesPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Squad"
        title="Set Pieces & Goalkeeper"
        description="Every restart for and against us, and every tagged piece of goalkeeper work."
      />
      <TeamNav />
      <TeamSetPiecesView />
    </div>
  );
}
