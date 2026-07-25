// Export UI — Phase 9B
//
// Placeholder progress indicator. Stateless. Purely visual.

import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

export type ExportProgressStatus = "idle" | "running" | "done" | "error";

export interface ExportProgressProps {
  status?: ExportProgressStatus;
  value?: number; // 0..100
  label?: string;
  className?: string;
}

const STATUS_LABEL: Record<ExportProgressStatus, string> = {
  idle: "Idle",
  running: "Preparing export…",
  done: "Ready",
  error: "Failed",
};

export function ExportProgress({
  status = "idle",
  value = 0,
  label,
  className,
}: ExportProgressProps) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{label ?? STATUS_LABEL[status]}</span>
        <span>{clamped}%</span>
      </div>
      <Progress value={clamped} />
    </div>
  );
}
