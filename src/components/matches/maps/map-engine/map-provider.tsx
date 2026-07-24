// Mounts the plugin barrel once for its side effects (each map file calls
// `registerMap` at module scope). Nothing else lives here — the provider
// is intentionally trivial so the engine has zero coupling to the built-in
// map set. Future maps just get added to the barrel.

import { type ReactNode } from "react";
import "../maps"; // side-effect: registers every built-in map

export function MapProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
