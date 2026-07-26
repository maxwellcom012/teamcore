import { useState } from "react";
import { AlertTriangle, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { parseTimeBreakdownXlsx } from "@/lib/time-breakdown/excel/parser";
import type { Half, ParseResult } from "@/lib/time-breakdown/core/types";
import { upsertMatchTimeBreakdown } from "@/lib/time-breakdown/time-breakdown.functions";

interface Props {
  matchId: string;
  defaultHalf: Half;
  hasExistingForHalf: (h: Half) => boolean;
  onDone: () => void;
}

export function ExcelUploadDialog({ matchId, defaultHalf, hasExistingForHalf, onDone }: Props) {
  const [open, setOpen] = useState(false);
  const [half, setHalf] = useState<Half>(defaultHalf);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ParseResult | null>(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setFile(null);
    setPreview(null);
    setParsing(false);
    setSaving(false);
  };

  const onFile = async (f: File | null) => {
    setFile(f);
    setPreview(null);
    if (!f) return;
    setParsing(true);
    try {
      const res = await parseTimeBreakdownXlsx(f, half);
      setPreview(res);
    } catch (e) {
      toast.error((e as Error).message ?? "Failed to parse Excel file.");
    } finally {
      setParsing(false);
    }
  };

  const onHalfChange = async (h: Half) => {
    setHalf(h);
    if (file) {
      setParsing(true);
      try {
        const res = await parseTimeBreakdownXlsx(file, h);
        setPreview(res);
      } finally {
        setParsing(false);
      }
    }
  };

  const onConfirm = async () => {
    if (!preview) return;
    setSaving(true);
    try {
      await upsertMatchTimeBreakdown({
        data: {
          matchId,
          half,
          sourceFilename: preview.sourceFilename,
          rows: preview.rows,
        },
      });
      toast.success(`Half ${half} imported: ${preview.rows.length} action groups.`);
      setOpen(false);
      reset();
      onDone();
    } catch (e) {
      toast.error((e as Error).message ?? "Failed to save.");
    } finally {
      setSaving(false);
    }
  };

  const existingWarn = preview && hasExistingForHalf(half);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm">
          <Upload className="mr-2 h-4 w-4" />
          Upload Excel
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Upload Time Breakdown</DialogTitle>
          <DialogDescription>
            Import one half's tactical actions from an Excel file with sheets{" "}
            <b>Total</b> and <b>Team</b>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Half</Label>
              <div className="flex gap-2">
                {[1, 2].map((h) => (
                  <Button
                    key={h}
                    type="button"
                    size="sm"
                    variant={half === h ? "default" : "outline"}
                    onClick={() => onHalfChange(h as Half)}
                  >
                    Half {h}
                  </Button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tb-file">Excel file (.xlsx)</Label>
              <Input
                id="tb-file"
                type="file"
                accept=".xlsx,.xls"
                onChange={(e) => onFile(e.target.files?.[0] ?? null)}
              />
            </div>
          </div>

          {parsing && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Reading file…
            </div>
          )}

          {preview && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">
                  {preview.rows.length} actions matched
                </Badge>
                <Badge variant="outline">
                  {preview.rows.reduce((n, r) => n + r.total_count, 0)} events total
                </Badge>
                <Badge variant="outline">
                  {preview.rows.reduce((n, r) => n + r.timestamps_seconds.length, 0)} timestamps
                </Badge>
              </div>

              <div className="rounded-md border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 text-left">Action</th>
                      <th className="px-3 py-2 text-right">Total</th>
                      <th className="px-3 py-2 text-right">Good</th>
                      <th className="px-3 py-2 text-right">Bad</th>
                      <th className="px-3 py-2 text-right">Timestamps</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((r) => (
                      <tr key={r.action_key} className="border-t">
                        <td className="px-3 py-2">{r.action_label}</td>
                        <td className="px-3 py-2 text-right">{r.total_count}</td>
                        <td className="px-3 py-2 text-right">{r.good_count}</td>
                        <td className="px-3 py-2 text-right">{r.bad_count}</td>
                        <td className="px-3 py-2 text-right">{r.timestamps_seconds.length}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {preview.unknownActions.length > 0 && (
                <Alert>
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>
                    Ignored unknown actions: {preview.unknownActions.join(", ")}
                  </AlertDescription>
                </Alert>
              )}
              {preview.warnings.length > 0 && (
                <Alert>
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>
                    <ul className="list-disc pl-4 text-xs">
                      {preview.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              )}
              {existingWarn && (
                <Alert>
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>
                    Half {half} already has data — confirming will replace it.
                  </AlertDescription>
                </Alert>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={onConfirm} disabled={!preview || preview.rows.length === 0 || saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {existingWarn ? "Replace" : "Import"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
