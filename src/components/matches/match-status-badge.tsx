import { Badge } from "@/components/ui/badge";

const LABELS: Record<string, { label: string; className: string }> = {
  scheduled: {
    label: "Draft",
    className: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30",
  },
  live: {
    label: "Tagging",
    className: "bg-blue-500/20 text-blue-700 dark:text-blue-300 border-blue-500/40 animate-pulse",
  },
  completed: {
    label: "Submitted",
    className: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/40",
  },
  postponed: {
    label: "Postponed",
    className: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30",
  },
  abandoned: {
    label: "Abandoned",
    className: "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30",
  },
};

export function MatchStatusBadge({ status }: { status: string }) {
  const it = LABELS[status] ?? { label: status, className: "" };
  return (
    <Badge variant="outline" className={it.className}>
      {it.label}
    </Badge>
  );
}
