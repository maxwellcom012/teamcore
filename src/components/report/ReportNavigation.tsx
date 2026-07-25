import * as React from "react";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ReportNavigationProps {
  onPrevious?: () => void;
  onNext?: () => void;
  previousLabel?: string;
  nextLabel?: string;
  disablePrevious?: boolean;
  disableNext?: boolean;
  className?: string;
}

/**
 * Pure presentational Previous / Next control. No state, no routing.
 */
export function ReportNavigation({
  onPrevious,
  onNext,
  previousLabel,
  nextLabel,
  disablePrevious,
  disableNext,
  className,
}: ReportNavigationProps) {
  return (
    <div className={cn("flex items-center justify-between gap-2", className)}>
      <Button
        variant="outline"
        size="sm"
        onClick={onPrevious}
        disabled={disablePrevious || !onPrevious}
      >
        <ChevronLeft className="h-4 w-4 mr-1" />
        <span className="truncate">{previousLabel ?? "Previous"}</span>
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={onNext}
        disabled={disableNext || !onNext}
      >
        <span className="truncate">{nextLabel ?? "Next"}</span>
        <ChevronRight className="h-4 w-4 ml-1" />
      </Button>
    </div>
  );
}
