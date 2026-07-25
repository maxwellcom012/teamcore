// Phase 10D — Developer Debug Panel

import { XCircle } from "lucide-react";
import type { PipelineError } from "@/lib/workspace/debug/pipeline-summary";

export interface ErrorsListProps {
  errors: PipelineError[];
}

export function ErrorsList({ errors }: ErrorsListProps) {
  if (errors.length === 0) {
    return <p className="text-xs text-muted-foreground">No errors.</p>;
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {errors.map((e, i) => (
        <li
          key={i}
          className="flex items-start gap-2 rounded-md border border-red-500/30 bg-red-500/5 px-3 py-2 text-xs text-red-600 dark:text-red-400"
        >
          <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div className="flex flex-col gap-0.5">
            <span className="font-mono text-[10px] uppercase tracking-wide opacity-70">
              {e.kind}
              {"stage" in e && e.stage ? ` · ${e.stage}` : ""}
            </span>
            <span>{e.message}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}
