import { Badge } from "@/components/ui/badge";
import type { AttendanceStatus, AttendanceSessionType } from "@/lib/attendance.functions";

const STATUS_META: Record<AttendanceStatus, { label: string; className: string }> = {
  present: {
    label: "Present",
    className: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
  },
  absent: { label: "Absent", className: "bg-slate-500/15 text-slate-600 border-slate-500/30" },
  late: { label: "Late", className: "bg-amber-500/15 text-amber-600 border-amber-500/30" },
  excused: { label: "Excused", className: "bg-blue-500/15 text-blue-600 border-blue-500/30" },
  injured: { label: "Injured", className: "bg-red-500/15 text-red-600 border-red-500/30" },
};

export function AttendanceStatusBadge({ status }: { status: AttendanceStatus }) {
  const m = STATUS_META[status];
  return (
    <Badge variant="outline" className={m.className}>
      {m.label}
    </Badge>
  );
}

const TYPE_META: Record<AttendanceSessionType, { label: string; className: string }> = {
  training: { label: "Training", className: "bg-primary/10 text-primary" },
  match: { label: "Match", className: "bg-violet-500/15 text-violet-700" },
};

export function SessionTypeBadge({ type }: { type: AttendanceSessionType }) {
  const m = TYPE_META[type];
  return (
    <Badge variant="secondary" className={m.className}>
      {m.label}
    </Badge>
  );
}
