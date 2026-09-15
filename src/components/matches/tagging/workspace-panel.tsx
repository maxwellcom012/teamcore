// The side panel — a Sheet holding Layers, Filters, Focus, Presets and
// Selection tabs. Opens from a button in the tagging workspace top bar.
// Everything inside operates on the same WorkspaceStoreApi.

import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { LayerManager } from "./layer-manager";
import { FilterPanel } from "./filter-panel";
import { FilterPresets } from "./filter-presets";
import { SelectionPanel } from "./selection-panel";
import type { WorkspaceStoreApi } from "./workspace-store";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import type { OverlayEvent } from "./event-selection";

export function WorkspacePanel({
  store,
  roster,
  events,
  possessions,
  onJumpTo,
}: {
  store: WorkspaceStoreApi;
  roster: RosterPlayer[];
  events: OverlayEvent[];
  possessions: Array<{ id: string; index: number; team: string }>;
  onJumpTo?: (id: string) => void;
}) {
  const { state, actions } = store;
  return (
    <Sheet open={state.panelOpen} onOpenChange={actions.setPanelOpen}>
      <SheetContent side="right" className="w-[92vw] max-w-[420px] p-0">
        <SheetHeader className="border-b px-4 py-3">
          <SheetTitle className="text-sm">Analysis workspace</SheetTitle>
        </SheetHeader>
        <Tabs defaultValue="filters" className="flex h-[calc(100%-3rem)] flex-col">
          <TabsList className="mx-3 mt-2 grid h-auto grid-cols-2 gap-1 sm:grid-cols-4">
            <TabsTrigger className="text-xs" value="filters">Filters</TabsTrigger>
            <TabsTrigger className="text-xs" value="layers">Layers</TabsTrigger>
            <TabsTrigger className="text-xs" value="presets">Presets</TabsTrigger>
            <TabsTrigger className="text-xs" value="selection">Selection</TabsTrigger>
          </TabsList>
          <ScrollArea className="flex-1">
            <div className="p-3">
              <TabsContent value="filters" className="mt-0">
                <FilterPanel store={store} roster={roster} possessions={possessions} />
              </TabsContent>
              <TabsContent value="layers" className="mt-0">
                <LayerManager store={store} />
              </TabsContent>
              <TabsContent value="presets" className="mt-0">
                <FilterPresets store={store} />
              </TabsContent>
              <TabsContent value="selection" className="mt-0">
                <SelectionPanel store={store} events={events} roster={roster} onJumpTo={onJumpTo} />
              </TabsContent>
            </div>
          </ScrollArea>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}
