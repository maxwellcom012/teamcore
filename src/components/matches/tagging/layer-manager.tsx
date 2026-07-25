// Layer manager — toggle event categories and individual event types
// on/off in the pitch overlay + timeline. Layers are a display setting
// (they hide events from the visual surface without changing filters),
// whereas the Filters tab is intent-driven query state.

import { EVENT_CATEGORIES, EVENT_DEFS, type EventCategory } from "@/lib/matches/event-schema";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import type { WorkspaceStoreApi } from "./workspace-store";

export function LayerManager({ store }: { store: WorkspaceStoreApi }) {
  const { state, actions } = store;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => actions.setLayersAll(true)}>
          Show all
        </Button>
        <Button size="sm" variant="outline" onClick={() => actions.setLayersAll(false)}>
          Hide all
        </Button>
        <Button size="sm" variant="ghost" onClick={actions.resetLayers}>
          Reset
        </Button>
      </div>
      {EVENT_CATEGORIES.map((cat) => {
        const types = EVENT_DEFS.filter((d) => d.category === cat.key);
        const catOn = state.layers.categories[cat.key];
        return (
          <div key={cat.key} className="rounded border bg-card/40 p-2">
            <label className="flex items-center gap-2 text-xs font-semibold">
              <Checkbox
                checked={catOn}
                onCheckedChange={() => actions.toggleCategory(cat.key as EventCategory)}
              />
              <span className="uppercase tracking-wide text-muted-foreground">{cat.label}</span>
              <span className="ml-auto text-[10px] text-muted-foreground">{types.length}</span>
            </label>
            <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 pl-6">
              {types.map((d) => {
                const on = state.layers.types[d.type] && catOn;
                return (
                  <label
                    key={d.type}
                    className={
                      "flex items-center gap-1.5 text-[11px] " + (catOn ? "" : "opacity-50")
                    }
                  >
                    <Checkbox
                      checked={!!state.layers.types[d.type]}
                      onCheckedChange={() => actions.toggleType(d.type)}
                      disabled={!catOn}
                    />
                    <span className={on ? "" : "line-through text-muted-foreground"}>
                      {d.label}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
