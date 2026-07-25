import * as Barrel from "@/lib/export-manager";
import * as Deep from "@/lib/export-manager/core/export-registry";

(window as unknown as { __exporterProbe: unknown }).__exporterProbe = {
  barrelIds: Barrel.listExporters().map((e) => e.id),
  deepIds: Deep.listExporters().map((e) => e.id),
  sameRegistry: Barrel.listExporters === Deep.listExporters,
};
