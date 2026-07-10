import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CalendarRange, AlertCircle } from "lucide-react";

import { usePermissions } from "@/hooks/use-permissions";
import { Skeleton } from "@/components/ui/skeleton";
import { qk } from "@/lib/query-keys";
import { getMe } from "@/lib/me.functions";

function formatRange(start: string, end: string) {
  try {
    const s = new Date(start);
    const e = new Date(end);
    const y = (d: Date) => d.getFullYear().toString().slice(-2);
    return `${s.toLocaleDateString(undefined, { month: "short" })} '${y(s)} → ${e.toLocaleDateString(undefined, { month: "short" })} '${y(e)}`;
  } catch {
    return `${start} → ${end}`;
  }
}

export function CurrentSeasonBadge() {
  const { hasPermission, isLoading } = usePermissions();
  const canView = hasPermission("seasons.view");
  const canManage = hasPermission("seasons.manage");

  const { data, isLoading: qLoading } = useQuery({
    queryKey: qk.me,
    queryFn: () => getMe(),
    enabled: canView,
    staleTime: 60_000,
  });

  if (isLoading || !canView) return null;
  if (qLoading) return <Skeleton className="h-8 w-40 rounded-full" />;

  const season = data?.currentSeason;

  if (!season) {
    const inner = (
      <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-500">
        <AlertCircle className="h-3.5 w-3.5" />
        No active season
      </span>
    );
    return canManage ? (
      <Link to="/seasons" className="hidden sm:inline-flex">
        {inner}
      </Link>
    ) : (
      <span className="hidden sm:inline-flex">{inner}</span>
    );
  }

  const chip = (
    <span className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
      <span className="flex h-2 w-2 rounded-full bg-primary shadow-glow" />
      <CalendarRange className="h-3.5 w-3.5" />
      <span className="hidden md:inline">{season.name}</span>
      <span className="text-muted-foreground/80">
        {formatRange(season.start_date, season.end_date)}
      </span>
    </span>
  );

  return (
    <Link to="/seasons" className="hidden sm:inline-flex" aria-label="Current season">
      {chip}
    </Link>
  );
}
