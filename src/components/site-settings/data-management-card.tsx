import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { Download, Upload, AlertTriangle, Loader2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  exportFullBackup,
  restoreFullBackup,
  resetAllData,
} from "@/lib/backup.functions";

export function DataManagementCard() {
  const qc = useQueryClient();
  const router = useRouter();
  const exportFn = useServerFn(exportFullBackup);
  const restoreFn = useServerFn(restoreFullBackup);
  const resetFn = useServerFn(resetAllData);

  // ------- Backup export -------
  const exportMut = useMutation({
    mutationFn: () => exportFn(),
    onSuccess: (json) => {
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const date = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `shabana-backup-${date}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Backup downloaded");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  // ------- Restore -------
  const fileRef = useRef<HTMLInputElement>(null);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [backupPayload, setBackupPayload] = useState<string | null>(null);
  const [backupSummary, setBackupSummary] = useState<{ exportedAt: string; rows: number } | null>(
    null,
  );
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [restorePassword, setRestorePassword] = useState("");

  const restoreMut = useMutation({
    mutationFn: async () => {
      if (!backupPayload) throw new Error("No backup selected");
      const parsed = JSON.parse(backupPayload);
      await restoreFn({
        data: {
          backup: parsed,
          mode,
          password: mode === "replace" ? restorePassword : undefined,
        },
      });
    },
    onSuccess: () => {
      toast.success("Restore complete");
      setRestoreOpen(false);
      setBackupPayload(null);
      setRestorePassword("");
      qc.clear();
      router.invalidate();
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const onFilePicked = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (parsed?.version !== 1 || !parsed.tables) {
        throw new Error("Invalid backup file");
      }
      const rows = Object.values(parsed.tables as Record<string, unknown[]>).reduce(
        (acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0),
        0,
      );
      setBackupPayload(text);
      setBackupSummary({ exportedAt: parsed.exportedAt, rows });
      setRestoreOpen(true);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  // ------- Reset -------
  const [resetOpen, setResetOpen] = useState(false);
  const [resetPassword, setResetPassword] = useState("");
  const [resetConfirm, setResetConfirm] = useState("");
  const resetMut = useMutation({
    mutationFn: () =>
      resetFn({ data: { password: resetPassword, confirm: "RESET" as const } }),
    onSuccess: () => {
      toast.success("All operational data cleared");
      setResetOpen(false);
      setResetPassword("");
      setResetConfirm("");
      qc.clear();
      router.invalidate();
    },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Data management</CardTitle>
        <CardDescription>
          Download a full backup, restore from a backup file, or reset the club data.
          The corrective exercises library is always preserved.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-3">
          <Button
            variant="outline"
            onClick={() => exportMut.mutate()}
            disabled={exportMut.isPending}
          >
            {exportMut.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Download className="mr-2 h-4 w-4" />
            )}
            Download backup
          </Button>

          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFilePicked(f);
              e.target.value = "";
            }}
          />
          <Button variant="outline" onClick={() => fileRef.current?.click()}>
            <Upload className="mr-2 h-4 w-4" />
            Restore from backup
          </Button>

          <Button variant="destructive" onClick={() => setResetOpen(true)}>
            <AlertTriangle className="mr-2 h-4 w-4" />
            Reset all data
          </Button>
        </div>

        <p className="text-xs text-muted-foreground">
          Preserved on reset: corrective exercises &amp; programs, roles, permissions,
          users, seasons, site &amp; module settings, wellness questions.
        </p>
      </CardContent>

      {/* Restore dialog */}
      <Dialog open={restoreOpen} onOpenChange={setRestoreOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Restore backup</DialogTitle>
            <DialogDescription>
              {backupSummary
                ? `Backup from ${new Date(backupSummary.exportedAt).toLocaleString()} — ${backupSummary.rows} rows across ${Object.keys(JSON.parse(backupPayload ?? "{}").tables ?? {}).length} tables.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div>
              <Label className="mb-1 block text-xs">Restore mode</Label>
              <Select value={mode} onValueChange={(v) => setMode(v as "merge" | "replace")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="merge">Merge — add/update by id</SelectItem>
                  <SelectItem value="replace">Replace — wipe first, then insert</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {mode === "replace" ? (
              <div>
                <Label className="mb-1 block text-xs">Admin password</Label>
                <Input
                  type="password"
                  value={restorePassword}
                  onChange={(e) => setRestorePassword(e.target.value)}
                  autoComplete="current-password"
                />
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRestoreOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => restoreMut.mutate()}
              disabled={restoreMut.isPending || (mode === "replace" && !restorePassword)}
            >
              {restoreMut.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              Restore
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reset dialog */}
      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-destructive">Reset all data</DialogTitle>
            <DialogDescription>
              This permanently deletes players, matches, wellness &amp; sRPE submissions,
              attendance, injuries, corrective assignments, announcements, notifications,
              AI alerts and logs. The corrective exercise library and system settings are
              preserved. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div>
              <Label className="mb-1 block text-xs">
                Type <span className="font-mono font-semibold">RESET</span> to confirm
              </Label>
              <Input value={resetConfirm} onChange={(e) => setResetConfirm(e.target.value)} />
            </div>
            <div>
              <Label className="mb-1 block text-xs">Admin password</Label>
              <Input
                type="password"
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setResetOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => resetMut.mutate()}
              disabled={
                resetMut.isPending || resetConfirm !== "RESET" || resetPassword.length === 0
              }
            >
              {resetMut.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Reset everything
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
