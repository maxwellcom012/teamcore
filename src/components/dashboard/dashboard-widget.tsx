// Generic wrapper for a dashboard widget. Presentation only.
import type { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface DashboardWidgetProps {
  title: string;
  description?: string;
  className?: string;
  children: ReactNode;
}

export function DashboardWidget({
  title,
  description,
  className,
  children,
}: DashboardWidgetProps) {
  return (
    <Card className={cn("shadow-card", className)}>
      <CardHeader>
        <CardTitle className="font-display text-base">{title}</CardTitle>
        {description ? (
          <p className="text-xs text-muted-foreground">{description}</p>
        ) : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
