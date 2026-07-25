// Phase 9C — Integration UI
//
// Stateless report action bar. Parent supplies callbacks.

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ReportActionsProps {
  onOpenReport?: () => void;
  onCopyReportLink?: () => void;
  onPrintReport?: () => void;
  disabled?: boolean;
  className?: string;
}

export function ReportActions({
  onOpenReport,
  onCopyReportLink,
  onPrintReport,
  disabled,
  className,
}: ReportActionsProps) {
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {onOpenReport ? (
        <Button size="sm" onClick={onOpenReport} disabled={disabled}>
          Open report
        </Button>
      ) : null}
      {onPrintReport ? (
        <Button
          size="sm"
          variant="outline"
          onClick={onPrintReport}
          disabled={disabled}
        >
          Print
        </Button>
      ) : null}
      {onCopyReportLink ? (
        <Button
          size="sm"
          variant="ghost"
          onClick={onCopyReportLink}
          disabled={disabled}
        >
          Copy link
        </Button>
      ) : null}
    </div>
  );
}
