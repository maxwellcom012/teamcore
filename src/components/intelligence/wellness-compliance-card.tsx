import { useQuery } from "@tanstack/react-query";
import { Wifi, WifiOff, CheckCircle2, AlertTriangle, HelpCircle } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import {
  getPlayerWellnessCompliance,
  type WellnessComplianceDay,
} from "@/lib/intelligence.functions";

const LEGEND: Array<{
  key: WellnessComplianceDay["classification"];
  label: string;
  className: string;
  icon: React.ComponentType<{ className?: string }>;
  hint: string;
}> = [
  {
    key: "green",
    label: "Submitted",
    className: "bg-emerald-500 text-white",
    icon: CheckCircle2,
    hint: "Player answered the survey.",
  },
  {
    key: "red",
    label: "Skipped (online)",
    className: "bg-red-500 text-white",
    icon: AlertTriangle,
    hint: "Reminder was delivered to the phone but no answer.",
  },
  {
    key: "yellow",
    label: "Active elsewhere",
    className: "bg-amber-400 text-black",
    icon: Wifi,
    hint: "App was opened but no answer submitted.",
  },
  {
    key: "gray",
    label: "Likely offline",
    className: "bg-slate-400 text-white",
    icon: WifiOff,
    hint: "No app opens and reminder never reached the device.",
  },
  {
    key: "unknown",
    label: "No push enabled",
    className: "bg-slate-200 text-slate-700",
    icon: HelpCircle,
    hint: "Player has not enabled notifications yet.",
  },
];

export function WellnessComplianceCard({ playerId }: { playerId: string }) {
  const q = useQuery({
    queryKey: ["wellness-compliance", playerId, 14],
    queryFn: () => getPlayerWellnessCompliance({ data: { playerId, days: 14 } }),
    staleTime: 60_000,
  });

  const rows = q.data ?? [];
  const totals = rows.reduce<Record<WellnessComplianceDay["classification"], number>>(
    (acc, r) => {
      acc[r.classification] = (acc[r.classification] ?? 0) + 1;
      return acc;
    },
    { green: 0, red: 0, yellow: 0, gray: 0, unknown: 0 },
  );

  return (
    <Card>
      <CardHeader className="flex-row items-center gap-2">
        <Wifi className="h-4 w-4 text-muted-foreground" />
        <CardTitle className="text-sm">Wellness compliance · last 14 days</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {q.isLoading ? (
          <LoadingRows rows={2} />
        ) : q.error ? (
          <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
        ) : rows.length === 0 ? (
          <p className="text-xs text-muted-foreground">No data.</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-1">
              {rows.map((r) => {
                const cls = LEGEND.find((l) => l.key === r.classification)!;
                const dayNum = new Date(r.day).getDate();
                return (
                  <div
                    key={r.day}
                    title={`${r.day} · ${cls.label}${
                      r.push_dispatched
                        ? ` · push sent ${r.push_dispatched}, delivered ${r.push_delivered}`
                        : ""
                    }${r.heartbeat_count ? ` · ${r.heartbeat_count} opens` : ""}`}
                    className={`flex h-9 w-9 items-center justify-center rounded text-xs font-medium ${cls.className}`}
                  >
                    {dayNum}
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {LEGEND.map((l) => {
                const Icon = l.icon;
                return (
                  <div
                    key={l.key}
                    className="flex items-center gap-2 rounded border p-2 text-xs"
                    title={l.hint}
                  >
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded ${l.className}`}
                    >
                      <Icon className="h-3 w-3" />
                    </span>
                    <span className="flex-1">{l.label}</span>
                    <span className="font-semibold tabular-nums">{totals[l.key]}</span>
                  </div>
                );
              })}
            </div>

            <p className="text-[11px] text-muted-foreground">
              Advisory only. "Skipped (online)" means the reminder push was delivered to the device,
              so the phone had internet at that moment.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
