// Picks the arrangement the analyst chose: the docked 12-column grid, or the
// floating overlay above a full-size video. Both receive the identical slots.

import type { ReactNode } from "react";
import { GridCanvas } from "./grid-canvas";
import { FloatCanvas } from "./float-canvas";
import type { WidgetId } from "./widget-registry";
import type { LayoutStoreApi } from "./use-layout-store";

export function WorkspaceCanvas({
  store,
  slots,
}: {
  store: LayoutStoreApi;
  slots: Partial<Record<WidgetId, ReactNode>>;
}) {
  if (store.mode === "float") return <FloatCanvas store={store} slots={slots} />;
  return <GridCanvas store={store} slots={slots} />;
}
