// Phase 9C — Integration UI
//
// Stateless action bar exposing dashboard-related callbacks. The parent
// decides what each action does; this component only renders buttons.

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface DashboardActionsProps {
  onOpenDashboard?: () => void;
  onRefreshDashboard?: () => void;
  disabled?: boolean;
  className?: string;
}

export function DashboardActions({
  onOpenDashboard,
  onRefreshDashboard,
  disabled,
  className,
}: DashboardActionsProps) {
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {onOpenDashboard ? (
        <Button size="sm" onClick={onOpenDashboard} disabled={disabled}>
          Open dashboard
        </Button>
      ) : null}
      {onRefreshDashboard ? (
        <Button
          size="sm"
          variant="outline"
          onClick={onRefreshDashboard}
          disabled={disabled}
        >
          Refresh
        </Button>
      ) : null}
    </div>
  );
}
