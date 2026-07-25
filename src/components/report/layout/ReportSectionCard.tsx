import * as React from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface ReportSectionCardProps {
  id?: string;
  children?: React.ReactNode;
  className?: string;
}

/**
 * Standard card wrapper used by every ReportSection renderer.
 */
export function ReportSectionCard({ id, children, className }: ReportSectionCardProps) {
  return (
    <Card id={id} className={cn("scroll-mt-4", className)}>
      {children}
    </Card>
  );
}
