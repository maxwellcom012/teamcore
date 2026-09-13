import { useEffect, useMemo, useState } from "react";
import { ArrowRightLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import type { RosterPlayer } from "@/components/matches/squad-picker";

export function SubstitutionDialog({
  open,
  onOpenChange,
  roster,
  activePlayerIds,
  availableSubstituteIds,
  clockLabel,
  saving,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roster: RosterPlayer[];
  activePlayerIds: Set<string>;
  availableSubstituteIds: Set<string>;
  clockLabel: string;
  saving: boolean;
  onConfirm: (outgoingId: string, incomingId: string) => void;
}) {
  const [outgoingId, setOutgoingId] = useState("");
  const [incomingId, setIncomingId] = useState("");
  useEffect(() => {
    if (!open) {
      setOutgoingId("");
      setIncomingId("");
    }
  }, [open]);
  const active = useMemo(() => roster.filter((p) => activePlayerIds.has(p.id)), [roster, activePlayerIds]);
  const available = useMemo(
    () => roster.filter((p) => availableSubstituteIds.has(p.id)),
    [roster, availableSubstituteIds],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ArrowRightLeft /> Substitution</DialogTitle>
          <DialogDescription>The video clock sets both events to {clockLabel}.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-2">
          <label className="space-y-1.5 text-sm font-medium">
            Player off
            <Select value={outgoingId} onValueChange={setOutgoingId}>
              <SelectTrigger><SelectValue placeholder="Choose a player on the pitch" /></SelectTrigger>
              <SelectContent>
                {active.map((p) => <SelectItem key={p.id} value={p.id}>#{p.jersey_number ?? "–"} {p.full_name}</SelectItem>)}
              </SelectContent>
            </Select>
          </label>
          <label className="space-y-1.5 text-sm font-medium">
            Player on
            <Select value={incomingId} onValueChange={setIncomingId}>
              <SelectTrigger><SelectValue placeholder="Choose an available substitute" /></SelectTrigger>
              <SelectContent>
                {available.map((p) => <SelectItem key={p.id} value={p.id}>#{p.jersey_number ?? "–"} {p.full_name}</SelectItem>)}
              </SelectContent>
            </Select>
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            disabled={!outgoingId || !incomingId || outgoingId === incomingId || saving}
            onClick={() => onConfirm(outgoingId, incomingId)}
          >
            {saving ? "Saving…" : "Confirm substitution"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}