import * as React from "react";
import { cn } from "@/lib/utils";

export interface ReportContentProps {
  children?: React.ReactNode;
  className?: string;
}

/**
 * Standardized vertical stack for report section content. Presentation only.
 */
export function ReportContent({ children, className }: ReportContentProps) {
  return (
    <div className={cn("flex flex-col gap-4 min-w-0", className)}>
      {children}
    </div>
  );
}
