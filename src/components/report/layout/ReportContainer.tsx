import * as React from "react";
import { cn } from "@/lib/utils";

export interface ReportContainerProps {
  children?: React.ReactNode;
  className?: string;
}

/**
 * Outer layout wrapper for a report page. Presentation only.
 */
export function ReportContainer({ children, className }: ReportContainerProps) {
  return (
    <div className={cn("w-full min-h-full flex flex-col", className)}>
      {children}
    </div>
  );
}
