// Stateless toolbar wrapping a heading + filters + tab switcher for the
// Match Statistics Center.

import type { ReactNode } from "react";

export interface StatisticsToolbarProps {
  filters: ReactNode;
  tabs: ReactNode;
}

export function StatisticsToolbar({ filters, tabs }: StatisticsToolbarProps) {
  return (
    <div className="flex flex-col gap-3">
      {filters}
      {tabs}
    </div>
  );
}
