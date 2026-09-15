import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useClubBranding } from "@/hooks/use-club-branding";
import { getWellnessReport } from "@/lib/wellness-report.functions";
import {
  buildWellnessReport,
  resolveReportRange,
  type WellnessReportMode,
} from "@/lib/wellness-report.shared";
import { downloadWellnessReportPdf, fetchLogoDataUrl } from "@/lib/wellness-report-pdf";

const MODES: Array<{ id: WellnessReportMode; label: string; hint: string }> = [
  { id: "daily", label: "Daily", hint: "Single day" },
  { id: "weekly", label: "Weekly", hint: "Mon – Sun" },
  { id: "monthly", label: "Monthly", hint: "Calendar month" },
];

export function WellnessReportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const branding = useClubBranding();
  const fetchReport = useServerFn(getWellnessReport);
  const [mode, setMode] = useState<WellnessReportMode>("daily");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);

  const range = resolveReportRange(mode, date);

  async function handleDownload() {
    setBusy(true);
    try {
      const data = await fetchReport({ data: { mode, date } });
      if (data.submissions.length === 0) {
        toast.error("No wellness submissions in this period.");
        return;
      }
      const vm = buildWellnessReport(data);
      const logoDataUrl = branding.logoUrl ? await fetchLogoDataUrl(branding.logoUrl) : null;
      await downloadWellnessReportPdf(vm, {
        clubName: branding.name,
        theme: branding.theme,
        logoDataUrl,
      });
      toast.success("Wellness report downloaded.");
      onOpenChange(false);
    } catch (err) {
      toast.error((err as Error).message || "Failed to generate report.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Wellness report</DialogTitle>
          <DialogDescription>
            Export a branded PDF with the score summary and player answers.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs">Period</Label>
            <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-3">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={cn(
                    "flex flex-col items-center gap-0.5 rounded-lg border px-3 py-2.5 transition-colors",
                    mode === m.id
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border bg-card text-muted-foreground hover:bg-muted/50",
                  )}
                >
                  <span className="text-sm font-medium">{m.label}</span>
                  <span className="text-[10px] text-muted-foreground">{m.hint}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="wellness-report-date" className="text-xs">
              {mode === "daily"
                ? "Date"
                : mode === "weekly"
                  ? "Any date in the week"
                  : "Any date in the month"}
            </Label>
            <Input
              id="wellness-report-date"
              type="date"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">{range.span}</p>
          </div>
        </div>

        <DialogFooter>
          <Button onClick={handleDownload} disabled={busy}>
            {busy ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <FileDown className="mr-2 h-4 w-4" />
            )}
            Download PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
