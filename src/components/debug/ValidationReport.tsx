// Phase 10D — Developer Debug Panel

import { CheckCircle2, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ValidationResult } from "@/lib/workspace/debug/pipeline-summary";

export interface ValidationReportProps {
  result: ValidationResult;
}

export function ValidationReport({ result }: ValidationReportProps) {
  const { ok, warnings, errors } = result;
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-xs",
        ok
          ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400"
          : "border-red-500/30 bg-red-500/5 text-red-600 dark:text-red-400",
      )}
    >
      <div className="flex items-center gap-2">
        {ok ? (
          <CheckCircle2 className="h-4 w-4" />
        ) : (
          <AlertCircle className="h-4 w-4" />
        )}
        <span className="font-semibold">
          {ok ? "Pipeline validation passed" : "Pipeline validation failed"}
        </span>
      </div>
      <span className="font-mono">
        {warnings.length} warning{warnings.length === 1 ? "" : "s"} ·{" "}
        {errors.length} error{errors.length === 1 ? "" : "s"}
      </span>
    </div>
  );
}
