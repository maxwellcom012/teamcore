import * as React from "react";
import { CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface ReportSectionBodyProps {
  children?: React.ReactNode;
  className?: string;
}

export function ReportSectionBody({ children, className }: ReportSectionBodyProps) {
  return (
    <CardContent className={cn("flex flex-col gap-4", className)}>
      {children}
    </CardContent>
  );
}
