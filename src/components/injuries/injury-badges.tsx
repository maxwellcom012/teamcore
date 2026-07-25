import { Badge } from "@/components/ui/badge";

const STATUS_META: Record<string, { label: string; className: string }> = {
  active: { label: "Active", className: "bg-red-500/15 text-red-600 border-red-500/30" },
  recovering: {
    label: "Recovering",
    className: "bg-amber-500/15 text-amber-600 border-amber-500/30",
  },
  resolved: {
    label: "Resolved",
    className: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
  },
  chronic: { label: "Chronic", className: "bg-slate-500/15 text-slate-600 border-slate-500/30" },
};

const SEVERITY_META: Record<string, { label: string; className: string }> = {
  minor: { label: "Minor", className: "" },
  moderate: { label: "Moderate", className: "bg-amber-500/10 text-amber-700" },
  severe: { label: "Severe", className: "bg-red-500/10 text-red-700" },
  season_ending: { label: "Season-ending", className: "bg-red-600/15 text-red-800" },
};

export function InjuryStatusBadge({ status }: { status: string }) {
  const meta = STATUS_META[status] ?? { label: status, className: "" };
  return (
    <Badge variant="outline" className={meta.className}>
      {meta.label}
    </Badge>
  );
}

export function InjurySeverityBadge({ severity }: { severity: string }) {
  const meta = SEVERITY_META[severity] ?? { label: severity, className: "" };
  return (
    <Badge variant="secondary" className={meta.className}>
      {meta.label}
    </Badge>
  );
}
