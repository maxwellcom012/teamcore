// Phase 10D — Developer Debug Panel

import { cn } from "@/lib/utils";
import type { RegistryCounts } from "@/lib/workspace/debug/pipeline-summary";

export interface RegistryStatusProps {
  registries: RegistryCounts;
}

const LABELS: Record<keyof RegistryCounts, string> = {
  metrics: "Metrics",
  intelligence: "Intelligence rules",
  insights: "Coach insights",
  profiles: "Profiles",
  reportSections: "Report sections",
  reportTemplates: "Report templates",
  exporters: "Exporters",
};

export function RegistryStatus({ registries }: RegistryStatusProps) {
  const keys = Object.keys(registries) as Array<keyof RegistryCounts>;
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      {keys.map((k) => {
        const count = registries[k];
        const empty = count === 0;
        return (
          <li
            key={k}
            className={cn(
              "flex items-center justify-between rounded-md border px-3 py-2 text-xs",
              empty
                ? "border-red-500/40 bg-red-500/5 text-red-600 dark:text-red-400"
                : "border-border bg-background/50",
            )}
          >
            <span>{LABELS[k]}</span>
            <span className="font-mono font-semibold">{count}</span>
          </li>
        );
      })}
    </ul>
  );
}
