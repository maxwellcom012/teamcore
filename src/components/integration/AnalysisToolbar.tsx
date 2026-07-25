// Phase 9C — Integration UI
//
// Stateless toolbar composing Dashboard, Report and Export actions in a
// single row. Every action is optional; the toolbar renders whatever
// slots the parent wires.

import { cn } from "@/lib/utils";
import { Separator } from "@/components/ui/separator";
import {
  DashboardActions,
  type DashboardActionsProps,
} from "./DashboardActions";
import { ReportActions, type ReportActionsProps } from "./ReportActions";
import { ExportActions, type ExportActionsProps } from "./ExportActions";

export interface AnalysisToolbarProps {
  dashboard?: DashboardActionsProps;
  report?: ReportActionsProps;
  export?: ExportActionsProps;
  className?: string;
}

export function AnalysisToolbar({
  dashboard,
  report,
  export: exportProps,
  className,
}: AnalysisToolbarProps) {
  const groups: React.ReactNode[] = [];
  if (dashboard) groups.push(<DashboardActions key="dashboard" {...dashboard} />);
  if (report) groups.push(<ReportActions key="report" {...report} />);
  if (exportProps) groups.push(<ExportActions key="export" {...exportProps} />);

  if (groups.length === 0) return null;

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3",
        className,
      )}
    >
      {groups.map((g, i) => (
        <div key={i} className="flex items-center gap-3">
          {i > 0 ? <Separator orientation="vertical" className="h-6" /> : null}
          {g}
        </div>
      ))}
    </div>
  );
}
