import * as React from "react";
import type { ReportDocument } from "@/lib/report-template/core/template-result";
import { cn } from "@/lib/utils";

export interface ReportHeaderProps {
  document: ReportDocument;
  className?: string;
}

export function ReportHeader({ document, className }: ReportHeaderProps) {
  return (
    <header className={cn("flex flex-col gap-1 p-4", className)}>
      <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wide">
        <span>{document.scope}</span>
        <span aria-hidden>·</span>
        <span>{document.template}</span>
      </div>
      <h1 className="text-2xl font-semibold tracking-tight">{document.title}</h1>
      <div className="text-xs text-muted-foreground">
        {new Date(document.generatedAt).toLocaleString()}
      </div>
    </header>
  );
}
