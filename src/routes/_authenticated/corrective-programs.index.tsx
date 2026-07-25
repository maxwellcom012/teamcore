import { createFileRoute, Link } from "@tanstack/react-router";
import { Dumbbell, ListChecks, Library, LayoutDashboard, ClipboardList } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { Card, CardContent } from "@/components/ui/card";

export const Route = createFileRoute("/_authenticated/corrective-programs/")({
  component: CorrectiveHome,
});

const tiles = [
  {
    to: "/corrective-programs/exercises",
    icon: Library,
    title: "Exercise library",
    desc: "Reusable corrective exercises with defaults, tags and media.",
  },
  {
    to: "/corrective-programs/programs",
    icon: ListChecks,
    title: "Programs",
    desc: "Multi-week programs built from exercises.",
  },
  {
    to: "/corrective-programs/assignments",
    icon: ClipboardList,
    title: "Assignments",
    desc: "Monitor player assignments and progress.",
  },
  {
    to: "/corrective-programs/dashboard",
    icon: LayoutDashboard,
    title: "Team dashboard",
    desc: "Compliance, adherence and risk overview.",
  },
] as const;

function CorrectiveHome() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Rehab"
        title="Corrective programs"
        description="Design, assign and monitor corrective and rehab work — with compliance risk and RTP readiness."
      />
      <div className="grid gap-4 md:grid-cols-2">
        {tiles.map((t) => (
          <Link key={t.to} to={t.to} className="group">
            <Card className="transition hover:border-primary/40">
              <CardContent className="flex items-start gap-3 py-5">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-accent">
                  <t.icon className="h-5 w-5 text-primary" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-1.5 font-medium">
                    <Dumbbell className="hidden h-4 w-4 text-muted-foreground group-hover:inline" />
                    {t.title}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{t.desc}</p>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
