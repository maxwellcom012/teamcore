// Focus mode bar — a compact strip shown at the top of the pitch. A focus
// mode is a one-shot filter that keeps only events relevant to a single
// entity (a player, a team, a possession, or a period) and greys everything
// else. Layers and other filters remain active alongside it.

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { X, User, Users, Layers, Timer } from "lucide-react";
import type { WorkspaceStoreApi } from "./workspace-store";
import type { RosterPlayer } from "@/components/matches/squad-picker";

export function FocusModeBar({
  store,
  roster,
  possessions,
}: {
  store: WorkspaceStoreApi;
  roster: RosterPlayer[];
  possessions: Array<{ id: string; index: number; team: string }>;
}) {
  const { state, actions } = store;
  const f = state.focus;
  if (f.kind === "none") return null;

  const label = (() => {
    switch (f.kind) {
      case "player": {
        const r = roster.find((x) => x.id === f.playerId);
        return { icon: <User className="h-3 w-3" />, text: `Focus: ${r?.full_name ?? "Player"}` };
      }
      case "team":
        return { icon: <Users className="h-3 w-3" />, text: `Focus: ${cap(f.team)}` };
      case "possession": {
        const p = possessions.find((x) => x.id === f.possessionId);
        return {
          icon: <Layers className="h-3 w-3" />,
          text: `Focus: Poss #${p?.index ?? "?"} (${p?.team ?? ""})`,
        };
      }
      case "period":
        return { icon: <Timer className="h-3 w-3" />, text: `Focus: ${f.period}` };
    }
  })();

  return (
    <div className="mb-2 flex items-center gap-2">
      <Badge variant="secondary" className="gap-1">
        {label.icon}
        {label.text}
      </Badge>
      <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={actions.clearFocus}>
        <X className="mr-1 h-3 w-3" /> Clear focus
      </Button>
    </div>
  );
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
