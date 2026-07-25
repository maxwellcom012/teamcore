// Titled section wrapper. Stateless.

import type { ReactNode } from "react";

export interface TeamStatisticsSectionProps {
  title: string;
  description?: string;
  children: ReactNode;
}

export function TeamStatisticsSection({
  title,
  description,
  children,
}: TeamStatisticsSectionProps) {
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}
