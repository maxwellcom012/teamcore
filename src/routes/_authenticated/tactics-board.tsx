import { createFileRoute } from "@tanstack/react-router";
import { ClientOnly } from "@tanstack/react-router";
import { guardRoute } from "@/lib/module-guard";
import { TacticsStudio } from "@/components/tactics-board/tactics-studio";

export const Route = createFileRoute("/_authenticated/tactics-board")({
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, module: "telestration", permission: ["telestration.view", "telestration.manage"] }),
  head: () => ({
    meta: [
      { title: "Tactics Board & Drill Studio · Shabana FC" },
      { name: "description", content: "Build animated tactical boards and training drills with players, equipment, curved runs, camera zoom and 2D/3D views." },
      { property: "og:title", content: "Tactics Board & Drill Studio · Shabana FC" },
      { property: "og:description", content: "Animated tactical boards and training drills for coaching sessions." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Tactics Board</h1>
        <p className="text-sm text-muted-foreground">Place players and equipment, draw runs and passes, add stages and play the animation.</p>
      </div>
      <ClientOnly fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
        <TacticsStudio />
      </ClientOnly>
    </div>
  ),
});
