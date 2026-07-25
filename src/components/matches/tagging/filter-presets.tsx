// Saved filter presets — persist the current layers + filters combination
// under a user-friendly name so an analyst can jump between "Own team
// passes 2H", "Opponent shots", etc. with one click.

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Trash2, Save } from "lucide-react";
import type { WorkspaceStoreApi } from "./workspace-store";

export function FilterPresets({ store }: { store: WorkspaceStoreApi }) {
  const { state, actions } = store;
  const [name, setName] = useState("");

  return (
    <div className="flex flex-col gap-2 text-xs">
      <div className="flex items-center gap-2">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Preset name…"
          className="h-8"
        />
        <Button
          size="sm"
          onClick={() => {
            if (name.trim()) {
              actions.savePreset(name.trim());
              setName("");
            }
          }}
          disabled={!name.trim()}
        >
          <Save className="mr-1 h-3 w-3" /> Save current
        </Button>
      </div>
      {state.presets.length === 0 && (
        <p className="text-muted-foreground">
          Presets store the current layers + filters. Save a preset to switch views instantly.
        </p>
      )}
      <div className="flex flex-col gap-1">
        {state.presets.map((p) => (
          <div key={p.id} className="flex items-center gap-2 rounded border bg-card/40 px-2 py-1">
            <button
              type="button"
              onClick={() => actions.applyPreset(p.id)}
              className="flex-1 truncate text-left font-medium hover:text-primary"
              title="Apply preset"
            >
              {p.name}
            </button>
            <button
              type="button"
              onClick={() => actions.deletePreset(p.id)}
              className="rounded p-1 text-muted-foreground hover:bg-red-500/10 hover:text-red-500"
              title="Delete"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
