// Compact tactical map card shell used by every Live Analysis map.
// Title + short explanation + KPI strip + pitch + legend + filters + expand.

import { useState, type ReactNode } from "react";
import { Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type Kpi = { label: string; value: string | number };

export function KpiStrip({ items }: { items: Kpi[] }) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-md bg-muted/60 px-2 py-1.5">
      {items.map((k) => (
        <div key={k.label} className="flex items-baseline gap-1">
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
            {k.label}
          </span>
          <span className="text-sm font-bold tabular-nums">{k.value}</span>
        </div>
      ))}
    </div>
  );
}

export function MapLegend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1 text-[10px] text-muted-foreground">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: i.color }}
          />
          {i.label}
        </span>
      ))}
    </div>
  );
}

export function LiveMapCard({
  title,
  explanation,
  kpis,
  filters,
  legend,
  children,
  footer,
}: {
  title: string;
  explanation: string;
  kpis?: Kpi[];
  filters?: ReactNode;
  legend?: { label: string; color: string }[];
  children: ReactNode;
  footer?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Card className="overflow-hidden">
        <CardHeader className="flex-row items-start justify-between space-y-0 pb-2">
          <div className="min-w-0">
            <CardTitle className="text-sm">{title}</CardTitle>
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{explanation}</p>
          </div>
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 shrink-0"
            aria-label={`Expand ${title}`}
            onClick={() => setOpen(true)}
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </Button>
        </CardHeader>
        <CardContent className="space-y-2 pb-3">
          {kpis && <KpiStrip items={kpis} />}
          {filters && <div className="flex flex-wrap items-center gap-1.5">{filters}</div>}
          {children}
          {legend && <MapLegend items={legend} />}
          {footer}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] max-w-5xl overflow-auto">
          <DialogHeader>
            <DialogTitle className="text-base">{title}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            {kpis && <KpiStrip items={kpis} />}
            {filters && <div className="flex flex-wrap items-center gap-1.5">{filters}</div>}
            {children}
            {legend && <MapLegend items={legend} />}
            {footer}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
