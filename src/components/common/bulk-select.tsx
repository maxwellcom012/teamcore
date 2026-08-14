/**
 * Reusable select-and-delete primitives for list screens.
 *
 * `useBulkSelection` keeps the selected ids in sync with the visible rows,
 * `BulkActionBar` renders the "N selected / Delete selected" strip, and
 * `BulkDeleteDialog` is the shared confirmation with an optional reason field.
 */

import { useMemo, useState } from "react";
import { Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function useBulkSelection(ids: string[]) {
  const [selected, setSelected] = useState<string[]>([]);
  const visible = useMemo(() => new Set(ids), [ids]);
  const current = useMemo(() => selected.filter((id) => visible.has(id)), [selected, visible]);
  const selectedSet = useMemo(() => new Set(current), [current]);

  return {
    selected: current,
    count: current.length,
    isSelected: (id: string) => selectedSet.has(id),
    allSelected: ids.length > 0 && current.length === ids.length,
    toggle: (id: string, on: boolean) =>
      setSelected((prev) => (on ? [...new Set([...prev, id])] : prev.filter((x) => x !== id))),
    toggleAll: (on: boolean) => setSelected(on ? [...ids] : []),
    clear: () => setSelected([]),
  };
}

export function SelectAllCheckbox({
  checked,
  onCheckedChange,
  label = "Select all rows",
}: {
  checked: boolean;
  onCheckedChange: (on: boolean) => void;
  label?: string;
}) {
  return (
    <Checkbox
      checked={checked}
      onCheckedChange={(v) => onCheckedChange(v === true)}
      aria-label={label}
    />
  );
}

export function RowCheckbox({
  checked,
  onCheckedChange,
  label,
}: {
  checked: boolean;
  onCheckedChange: (on: boolean) => void;
  label: string;
}) {
  return (
    <span onClick={(e) => e.stopPropagation()} className="inline-flex">
      <Checkbox
        checked={checked}
        onCheckedChange={(v) => onCheckedChange(v === true)}
        aria-label={label}
      />
    </span>
  );
}

export function BulkActionBar({
  count,
  onClear,
  onDelete,
  deleteLabel = "Delete selected",
  children,
}: {
  count: number;
  onClear: () => void;
  onDelete?: () => void;
  deleteLabel?: string;
  children?: React.ReactNode;
}) {
  if (count === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-accent/40 px-3 py-2">
      <span className="text-xs font-medium">
        {count} selected
        <button type="button" className="ml-2 text-muted-foreground underline" onClick={onClear}>
          Clear
        </button>
      </span>
      <div className="flex flex-wrap items-center gap-2">
        {children}
        {onDelete && (
          <Button size="sm" variant="destructive" onClick={onDelete}>
            <Trash2 className="mr-1.5 h-4 w-4" /> {deleteLabel}
          </Button>
        )}
      </div>
    </div>
  );
}

export function BulkDeleteDialog({
  open,
  onOpenChange,
  count,
  noun,
  description,
  pending,
  onConfirm,
  reason,
  onReasonChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  count: number;
  noun: string;
  description: string;
  pending?: boolean;
  onConfirm: () => void;
  reason?: string;
  onReasonChange?: (v: string) => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Delete {count} {noun}
            {count > 1 ? "s" : ""} permanently?
          </AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {onReasonChange && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="bulk-reason">Reason (optional)</Label>
            <Textarea
              id="bulk-reason"
              rows={2}
              value={reason ?? ""}
              onChange={(e) => onReasonChange(e.target.value)}
              placeholder="e.g. Created by mistake"
            />
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Keep them</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={(e) => {
              e.preventDefault();
              onConfirm();
            }}
          >
            {pending ? "Deleting…" : "Delete permanently"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Runs a per-id delete sequentially and reports how many succeeded. */
export async function runBulkDelete(ids: string[], fn: (id: string) => Promise<unknown>) {
  let ok = 0;
  const errors: string[] = [];
  for (const id of ids) {
    try {
      await fn(id);
      ok += 1;
    } catch (e) {
      errors.push((e as Error).message);
    }
  }
  return { ok, errors };
}
