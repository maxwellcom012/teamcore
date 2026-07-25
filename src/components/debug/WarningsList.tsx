// Phase 10D — Developer Debug Panel

import { AlertTriangle } from "lucide-react";
import type { PipelineWarning } from "@/lib/workspace/debug/pipeline-summary";

export interface WarningsListProps {
  warnings: PipelineWarning[];
}

export function WarningsList({ warnings }: WarningsListProps) {
  if (warnings.length === 0) {
    return <p className="text-xs text-muted-foreground">No warnings.</p>;
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {warnings.map((w, i) => (
        <li
          key={i}
          className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-700 dark:text-amber-400"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div className="flex flex-col gap-0.5">
            <span className="font-mono text-[10px] uppercase tracking-wide opacity-70">
              {w.kind}
            </span>
            <span>{w.message}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}
