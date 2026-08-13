import { Link, useRouterState } from "@tanstack/react-router";
import { Activity, HeartPulse, Sparkles, Users, Wifi } from "lucide-react";
import { usePermissions } from "@/hooks/use-permissions";
import { cn } from "@/lib/utils";

type Tab = {
  to: string;
  label: string;
  icon: typeof Activity;
  match: (path: string) => boolean;
  visible: boolean;
};

export function IntelligenceTabs() {
  const { hasPermission, isModuleActive } = usePermissions();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const canSquad =
    hasPermission("players.view") ||
    hasPermission("players.manage") ||
    hasPermission("availability.view") ||
    hasPermission("availability.manage");
  const canPlayerState =
    isModuleActive("player_state") &&
    (hasPermission("player_state.view") || hasPermission("player_state.manage"));
  const canAi =
    isModuleActive("ai_assistant") && (hasPermission("ai.view") || hasPermission("ai.manage"));

  const tabs: Tab[] = [
    {
      to: "/squad-intelligence",
      label: "Overview",
      icon: Sparkles,
      match: (p: string) => p === "/squad-intelligence",
      visible: canSquad,
    },
    {
      to: "/player-state",
      label: "Player State",
      icon: HeartPulse,
      match: (p: string) => p === "/player-state",
      visible: canPlayerState,
    },
    {
      to: "/availability-dashboard",
      label: "Availability",
      icon: Users,
      match: (p: string) => p === "/availability-dashboard",
      visible: canSquad,
    },
    {
      to: "/player-presence",
      label: "Presence",
      icon: Wifi,
      match: (p: string) => p === "/player-presence",
      visible: canSquad,
    },
    {
      to: "/ai-assistant",
      label: "AI Insights",
      icon: Activity,
      match: (p: string) => p === "/ai-assistant",
      visible: canAi,
    },
  ].filter((t) => t.visible);

  if (tabs.length < 2) return null;

  return (
    <div className="-mx-1 mb-4 flex gap-1 overflow-x-auto rounded-lg border border-border/60 bg-muted/40 p-1">
      {tabs.map((t) => {
        const active = t.match(pathname);
        return (
          <Link
            key={t.to}
            to={t.to}
            className={cn(
              "inline-flex shrink-0 items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition",
              active
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <t.icon className="h-4 w-4" />
            <span>{t.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
