import { Badge } from "@/components/ui/badge";

const STATE_META: Record<string, { label: string; className: string }> = {
  available: {
    label: "Available",
    className: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
  },
  modified_training: {
    label: "Modified Training",
    className: "bg-amber-500/15 text-amber-600 border-amber-500/30",
  },
  unavailable: {
    label: "Unavailable",
    className: "bg-slate-500/15 text-slate-600 border-slate-500/30",
  },
  injured: { label: "Injured", className: "bg-red-500/15 text-red-600 border-red-500/30" },
  suspended: {
    label: "Suspended",
    className: "bg-violet-500/15 text-violet-600 border-violet-500/30",
  },
};

export function AvailabilityBadge({ state }: { state: string | null | undefined }) {
  if (!state) {
    return (
      <Badge variant="outline" className="text-muted-foreground">
        No status
      </Badge>
    );
  }
  const meta = STATE_META[state] ?? { label: state, className: "" };
  return (
    <Badge variant="outline" className={meta.className}>
      {meta.label}
    </Badge>
  );
}

const SOURCE_META: Record<string, { label: string; className: string }> = {
  injury: { label: "Injury", className: "bg-red-500/10 text-red-700" },
  wellness: { label: "Wellness", className: "bg-cyan-500/10 text-cyan-700" },
  coach: { label: "Coach", className: "bg-blue-500/10 text-blue-700" },
  manual: { label: "Manual", className: "bg-slate-500/10 text-slate-700" },
  system: { label: "System", className: "bg-primary/10 text-primary" },
};

export function SourceBadge({ source }: { source: string }) {
  const meta = SOURCE_META[source] ?? { label: source, className: "" };
  return (
    <Badge variant="secondary" className={meta.className}>
      {meta.label}
    </Badge>
  );
}
