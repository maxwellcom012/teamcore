import * as React from "react";
import { CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface ReportSectionHeaderProps {
  title: string;
  category?: string;
  className?: string;
}

export function ReportSectionHeader({
  title,
  category,
  className,
}: ReportSectionHeaderProps) {
  return (
    <CardHeader className={cn("pb-3", className)}>
      {category ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wide">
          <span>{category}</span>
        </div>
      ) : null}
      <CardTitle className="text-lg">{title}</CardTitle>
    </CardHeader>
  );
}
