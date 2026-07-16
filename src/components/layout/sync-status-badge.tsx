import { CloudOff, CloudUpload, Check, Loader2 } from "lucide-react";
import { useSyncStatus } from "@/hooks/use-sync-status";
import { retryNow } from "@/lib/offline/sync-engine";
import { Button } from "@/components/ui/button";

export function SyncStatusBadge() {
  const { online, pending } = useSyncStatus();

  if (!online) {
    return (
      <div
        className="flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-xs text-amber-700 dark:text-amber-300"
        title="You are offline. Changes will sync automatically when you reconnect."
      >
        <CloudOff className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Offline</span>
        {pending > 0 && (
          <span className="rounded bg-amber-500/20 px-1 font-semibold">{pending}</span>
        )}
      </div>
    );
  }

  if (pending > 0) {
    return (
      <Button
        variant="ghost"
        size="sm"
        onClick={() => void retryNow()}
        className="h-8 gap-1.5 px-2 text-xs text-blue-700 dark:text-blue-300"
        title="Sync pending changes now"
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        <span className="hidden sm:inline">Syncing</span>
        <span className="rounded bg-blue-500/15 px-1 font-semibold">{pending}</span>
      </Button>
    );
  }

  return (
    <div
      className="hidden items-center gap-1.5 rounded-md px-2 py-1 text-xs text-emerald-700 dark:text-emerald-300 sm:flex"
      title="All changes are synced"
    >
      <Check className="h-3.5 w-3.5" />
      <span className="sr-only">Online — all synced</span>
      <CloudUpload className="h-3.5 w-3.5" aria-hidden />
    </div>
  );
}
