// Shown when DashboardResult.widgets is empty.
import { LayoutDashboard } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";

export function DashboardEmpty() {
  return (
    <EmptyState
      icon={LayoutDashboard}
      title="No dashboard widgets"
      description="The analysis workspace produced no widgets to display yet."
    />
  );
}
