import { Link, useRouterState } from "@tanstack/react-router";
import {
  PenTool,
  Radio,

  LayoutDashboard,
  Users,
  CalendarCheck,
  HeartPulse,
  Dumbbell,
  Bell,
  Trophy,
  Shield,
  Settings,
  ScrollText,
  Blocks,
  ShieldCheck,
  Activity,
  Bandage,
  Sparkles,
  FileText,
  CalendarClock,
  Megaphone,
  Smartphone,
  ClipboardList,
} from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { usePermissions } from "@/hooks/use-permissions";
import { useClubBranding } from "@/hooks/use-club-branding";

type NavItem = {
  title: string;
  url: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string | string[];
  module?: string;
  hideIfAnyPermission?: string[];
};

const overview: NavItem[] = [{ title: "Dashboard", url: "/dashboard", icon: LayoutDashboard }];

const squad: NavItem[] = [
  { title: "Players", url: "/players", icon: Users, permission: "players.view" },
  
  
  { title: "Team Profile", url: "/team/profile", icon: Trophy, permission: "players.view" },
  { title: "My Stats", url: "/my-stats", icon: Activity, permission: "stats.view" },
  
  
  {
    title: "Attendance",
    url: "/attendance",
    icon: CalendarCheck,
    permission: "attendance.view",
    module: "attendance",
  },
  {
    title: "Training Load",
    url: "/training-load",
    icon: Activity,
    permission: ["srpe.view", "srpe.manage", "srpe.submit", "load.view"],
    module: "srpe",
  },
  {
    title: "Squad Intelligence",
    url: "/squad-intelligence",
    icon: Sparkles,
    permission: ["players.view", "players.manage", "availability.view", "availability.manage"],
  },
  {
    title: "Live Game Analysis",
    url: "/live-analysis",
    icon: Radio,
    permission: ["match_analysis.tag", "match_analysis.manage", "match_analysis.view"],
  },
  {
    title: "Matches",
    url: "/matches",
    icon: ClipboardList,
    permission: [
      "match_analysis.view",
      "match_analysis.manage",
      "match_analysis.tag",
      "match_analysis.review",
    ],
    module: "match_analysis",
  },
  {
    title: "Tactical Meetings",
    url: "/meetings",
    icon: PenTool,
    permission: ["telestration.view", "telestration.manage"],
    module: "telestration",
  },
];


const wellbeing: NavItem[] = [
  {
    title: "Injuries",
    url: "/injuries",
    icon: Bandage,
    permission: ["injuries.view", "injuries.manage"],
    module: "injuries",
  },
  {
    title: "Wellness",
    url: "/wellness",
    icon: HeartPulse,
    permission: ["wellness.view", "wellness.manage", "wellness.submit"],
    module: "wellness",
  },
  {
    title: "Corrective Programs",
    url: "/corrective-programs",
    icon: Dumbbell,
    permission: "corrective.view",
    module: "corrective",
  },
  {
    title: "My Correctives",
    url: "/my-correctives",
    icon: Dumbbell,
    permission: ["corrective.view", "corrective.complete", "corrective.manage"],
    module: "corrective",
    hideIfAnyPermission: ["corrective.view", "corrective.manage"],
  },
];

const comms: NavItem[] = [
  {
    title: "Inbox",
    url: "/notifications",
    icon: Bell,
    permission: ["notifications.view", "notifications.manage"],
  },
  {
    title: "Templates",
    url: "/notifications/templates",
    icon: FileText,
    permission: ["notifications.view", "notifications.manage"],
  },
  {
    title: "Schedules",
    url: "/notifications/schedules",
    icon: CalendarClock,
    permission: ["notifications.view", "notifications.manage"],
  },
  {
    title: "Admin",
    url: "/notifications/admin",
    icon: LayoutDashboard,
    permission: ["notifications.view", "notifications.manage"],
  },
  {
    title: "Announcements",
    url: "/announcements",
    icon: Megaphone,
    permission: ["notifications.view", "notifications.manage"],
  },
];

const admin: NavItem[] = [
  { title: "Users", url: "/users", icon: Shield, permission: "users.view" },
  { title: "Roles", url: "/roles", icon: ShieldCheck, permission: "roles.manage" },
  { title: "Club Settings", url: "/site-settings", icon: Settings, permission: "settings.manage" },
  {
    title: "Wellness Settings",
    url: "/wellness/settings",
    icon: HeartPulse,
    permission: ["wellness.manage", "settings.manage"],
    module: "wellness",
  },
  {
    title: "Training Load Settings",
    url: "/training-load/settings",
    icon: Dumbbell,
    permission: ["srpe.manage", "settings.manage"],
    module: "srpe",
  },
  { title: "Mobile App", url: "/mobile-app", icon: Smartphone, permission: "settings.manage" },
  { title: "Modules", url: "/module-settings", icon: Blocks, permission: "settings.manage" },
  {
    title: "Match Analysis Settings",
    url: "/settings/match-analysis",
    icon: ClipboardList,
    permission: ["match_analysis.settings", "settings.manage"],
    module: "match_analysis",
  },
  { title: "Seasons", url: "/seasons", icon: Trophy, permission: "seasons.view" },
  {
    title: "Sync",
    url: "/sync",
    icon: Activity,
    permission: ["notifications.view", "notifications.manage"],
  },
  { title: "Audit Logs", url: "/audit-logs", icon: ScrollText, permission: "audit.view" },
];

function Group({
  label,
  items,
  currentPath,
  hasPermission,
  isModuleActive,
  onNavigate,
}: {
  label: string;
  items: NavItem[];
  currentPath: string;
  hasPermission: (k: string) => boolean;
  isModuleActive: (m: string) => boolean;
  onNavigate?: () => void;
}) {
  const visible = items.filter((it) => {
    if (it.hideIfAnyPermission && it.hideIfAnyPermission.some(hasPermission)) return false;
    if (it.permission) {
      const req = Array.isArray(it.permission) ? it.permission : [it.permission];
      if (!req.some(hasPermission)) return false;
    }
    if (it.module && !isModuleActive(it.module)) return false;
    return true;
  });

  if (!visible.length) return null;
  const isActive = (p: string) => currentPath === p || currentPath.startsWith(p + "/");
  return (
    <SidebarGroup>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {visible.map((item) => (
            <SidebarMenuItem key={item.url}>
              <SidebarMenuButton asChild isActive={isActive(item.url)} tooltip={item.title}>
                <Link
                  to={item.url}
                  preload="render"
                  onClick={onNavigate}
                  className="flex items-center gap-2"
                >
                  <item.icon className="h-4 w-4" />
                  <span>{item.title}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

export function AppSidebar() {
  const { state, isMobile, setOpenMobile } = useSidebar();
  const collapsed = state === "collapsed";
  const currentPath = useRouterState({ select: (r) => r.location.pathname });
  const { hasPermission, isModuleActive } = usePermissions();
  const branding = useClubBranding();
  // On phones the sidebar is a sheet — dismiss it as soon as a link is tapped.
  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  const badge = (branding.name || "TC")
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 3)
    .toUpperCase();

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex items-center gap-2 px-2 py-1.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-pitch shadow-glow">
            {branding.logoUrl ? (
              <img
                src={branding.logoUrl}
                alt={branding.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="font-display text-sm font-bold text-primary-foreground">
                {badge}
              </span>
            )}
          </div>
          {!collapsed && (
            <div className="flex flex-col leading-tight">
              <span className="font-display text-sm font-semibold text-sidebar-foreground">
                {branding.name}
              </span>
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                {branding.tagline}
              </span>
            </div>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent>
        <Group
          label="Overview"
          items={overview}
          currentPath={currentPath}
          hasPermission={hasPermission}
          isModuleActive={isModuleActive}
          onNavigate={closeOnMobile}
        />
        <Group
          label="Squad"
          items={squad}
          currentPath={currentPath}
          hasPermission={hasPermission}
          isModuleActive={isModuleActive}
          onNavigate={closeOnMobile}
        />
        <Group
          label="Wellbeing"
          items={wellbeing}
          currentPath={currentPath}
          hasPermission={hasPermission}
          isModuleActive={isModuleActive}
          onNavigate={closeOnMobile}
        />
        <Group
          label="Comms"
          items={comms}
          currentPath={currentPath}
          hasPermission={hasPermission}
          isModuleActive={isModuleActive}
          onNavigate={closeOnMobile}
        />
        <Group
          label="Administration"
          items={admin}
          currentPath={currentPath}
          hasPermission={hasPermission}
          isModuleActive={isModuleActive}
          onNavigate={closeOnMobile}
        />
      </SidebarContent>
    </Sidebar>
  );
}

// re-export for backward compat with existing app-shell import
export const _sidebarActivityIcon = Activity;
