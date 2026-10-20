import { Link, useMatches, useNavigate } from "@tanstack/react-router";
import { LogOut, User as UserIcon, Bell, Film } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "./app-sidebar";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { CurrentSeasonBadge } from "@/components/common/current-season-badge";
import { usePermissions } from "@/hooks/use-permissions";
import { getAvatarSignedUrl } from "@/lib/profile.functions";
import { qk } from "@/lib/query-keys";
import { useMyNotifications } from "@/hooks/use-live-notifications";
import { sendReloginPush } from "@/lib/push.functions";
import { SyncStatusBadge } from "./sync-status-badge";
import { PullToRefresh } from "./pull-to-refresh";
import { SessionTimerDock } from "@/components/attendance/session-timer-dock";
import { useExportQueue } from "@/components/video-library/use-playlists";
import { cn } from "@/lib/utils";
import { useActivityTracking } from "@/hooks/use-activity-tracking";
import { activityTracker } from "@/lib/activity/tracker";
import { UrgentAlert } from "@/components/notifications/urgent-alert";

export function AppShell({ children }: { children: React.ReactNode }) {
  const matches = useMatches();
  const tagging = matches.some((match) => match.routeId.endsWith("matches/$id/tag"));
  const analysisWorkspace = matches.some((match) =>
    [
      "matches/$id/visualization",
      "matches/$id/sequences",
      "matches/$id/analysis",
      "matches/$id/time-breakdown",
      "matches/statistics",
      "matches/data-quality",
      "/team/",
      "player-analysis",
      "players/compare",
    ].some((segment) => match.routeId.includes(segment)),
  );
  return (
    <SidebarProvider>
      <div className="flex h-[100dvh] min-h-screen w-full overflow-hidden bg-background">
        <AppSidebar />
        <div className="flex min-h-0 flex-1 flex-col min-w-0">
          <TopBar />
          <PullToRefresh className="flex-1">
            <main>
              <div
                className={cn(
                  "mx-auto w-full pb-28",
                  tagging
                    ? "max-w-none p-2 md:p-3"
                    : analysisWorkspace
                      ? "max-w-[1800px] p-3 sm:p-4 md:p-5 lg:p-6"
                      : "max-w-7xl p-3 sm:p-4 md:p-6 lg:p-8",
                )}
              >
                {children}
              </div>
            </main>
          </PullToRefresh>
        </div>
        <SessionTimerDock />
        <UrgentAlert />
      </div>
    </SidebarProvider>
  );
}

function TopBar() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { profile, roleKeys, hasPermission } = usePermissions();
  // Mounted app-wide so a clip export keeps running while the analyst works
  // elsewhere, and resumes by itself after the app is reopened.
  useExportQueue();
  useActivityTracking();

  const { data: signed } = useQuery({
    queryKey: qk.avatar(profile?.avatar_url ?? null),
    queryFn: () => getAvatarSignedUrl({ data: { path: profile?.avatar_url ?? null } }),
    enabled: !!profile?.avatar_url,
    staleTime: 30 * 60_000,
  });

  // Live inbox: new alerts land in the bell without a page reload.
  const { unreadCount } = useMyNotifications(!!profile, true);
  const hasUnreadNotifications = unreadCount > 0;

  const initials = (profile?.display_name || profile?.full_name || profile?.email || "?")
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  async function signOut() {
    await qc.cancelQueries();
    // Fire the "please sign back in" push while we still have a session.
    try {
      await sendReloginPush();
    } catch {
      /* best-effort */
    }
    try {
      await activityTracker.logout();
    } catch {
      /* best-effort */
    }
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <header
      className="sticky top-0 z-30 flex items-center gap-2 border-b border-border bg-background/90 px-3 backdrop-blur md:px-6"
      style={{
        paddingTop: "max(0.5rem, env(safe-area-inset-top))",
        paddingLeft: "max(0.75rem, env(safe-area-inset-left))",
        paddingRight: "max(0.75rem, env(safe-area-inset-right))",
        minHeight: "calc(3.5rem + env(safe-area-inset-top))",
      }}
    >
      <SidebarTrigger className="shrink-0" />
      <div className="flex-1" />

      <CurrentSeasonBadge />
      <SyncStatusBadge />

      {hasPermission("video_library.view") && (
        <Button asChild variant="ghost" size="icon" aria-label="Video Library" title="Video Library">
          <Link to="/video-library">
            <Film className="h-5 w-5" />
          </Link>
        </Button>
      )}

      <Button
        asChild
        variant="ghost"
        size="icon"
        aria-label={
          hasUnreadNotifications ? `Notifications, ${unreadCount} unread` : "Notifications"
        }
        className="relative"
      >
        <Link to="/notifications">
          <Bell className="h-5 w-5" />
          {hasUnreadNotifications && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-none text-destructive-foreground">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Link>
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="flex items-center gap-2 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Avatar className="h-9 w-9 aspect-square shrink-0 overflow-hidden border border-border">
              {signed?.url ? (
                <AvatarImage
                  src={signed.url}
                  alt="Profile"
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              ) : null}
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel className="flex flex-col">
            <span className="text-sm font-medium">
              {profile?.display_name || profile?.full_name || profile?.email}
            </span>
            <span className="text-xs text-muted-foreground">{roleKeys[0] ?? "member"}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/preferences" className="flex items-center gap-2">
              <UserIcon className="h-4 w-4" /> Profile & preferences
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={signOut} className="text-destructive">
            <LogOut className="mr-2 h-4 w-4" /> Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
