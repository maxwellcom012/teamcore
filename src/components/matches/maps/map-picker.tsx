// Dropdown/tab strip driven purely by the plugin registry. Adding a new
// map elsewhere in the codebase makes it appear here automatically.

import { useSyncExternalStore } from "react";
import { listMaps, subscribeMaps } from "./map-engine/map-registry";
import { Button } from "@/components/ui/button";

export function MapPicker({
  activeId,
  onChange,
}: {
  activeId: string | null;
  onChange: (id: string) => void;
}) {
  const maps = useSyncExternalStore(subscribeMaps, listMaps, listMaps);
  return (
    <div className="flex flex-wrap gap-1.5">
      {maps.map((m) => (
        <Button
          key={m.id}
          size="sm"
          variant={activeId === m.id ? "default" : "outline"}
          onClick={() => onChange(m.id)}
          className="h-8"
        >
          {m.title}
        </Button>
      ))}
    </div>
  );
}
