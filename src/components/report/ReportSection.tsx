import * as React from "react";
import type { ReportSection as ReportSectionData } from "@/lib/report/core/report-result";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface ReportSectionProps {
  section: ReportSectionData;
  className?: string;
  children?: React.ReactNode;
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {title}
      </div>
      <ul className="list-disc pl-5 space-y-1 text-sm">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

export function ReportSection({ section, className, children }: ReportSectionProps) {
  return (
    <Card id={section.id} className={cn("scroll-mt-4", className)}>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wide">
          <span>{section.category}</span>
        </div>
        <CardTitle className="text-lg">{section.title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {section.summary ? (
          <p className="text-sm text-muted-foreground">{section.summary}</p>
        ) : null}
        <List title="Strengths" items={section.strengths} />
        <List title="Weaknesses" items={section.weaknesses} />
        <List title="Recommendations" items={section.recommendations} />
        {children}
      </CardContent>
    </Card>
  );
}
