import type { ToolId } from "../editor/tools";

type IconName = ToolId | "record" | "board" | "undo" | "redo" | "duplicate" | "delete" | "film" | "import" | "export" | "settings" | "layers";
const paths: Record<IconName, string> = {
  select: "M5 3v16l4-4 3 6 3-1-3-6h6L5 3Z",
  arrow: "M4 20 20 4M10 4h10v10",
  curved_arrow: "M4 20C4 9 12 7 20 7M15 2l5 5-5 5",
  dashed_arrow: "M4 20l3-3m3-3 3-3m3-3 4-4M12 4h8v8",
  pen: "m4 16 12-12 4 4L8 20H4v-4Zm10-10 4 4",
  rectangle: "M4 5h16v14H4V5Z",
  ellipse: "M20 12a8 5 0 1 1-16 0 8 5 0 1 1 16 0Z",
  polygon: "m12 3 9 7-4 11H5L3 9l9-6Z",
  line: "M4 20 20 4",
  formation: "M5.5 15.5 10 9m3.6 0 4.9 6.5M6 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm8-10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm8 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
  spotlight: "M10 3h4l6 15H4L10 3ZM20 18a8 3 0 1 1-16 0 8 3 0 1 1 16 0ZM12 6v8",
  text: "M4 5h16M12 5v15M8 20h8M4 5v3m16-3v3",
  measurement: "m3 15 12-12 6 6L9 21l-6-6Zm6-6 3 3m0-6 3 3m-9 3 3 3",
  label: "M4 4h11l6 8-6 8H4V4Zm4 5h3m-3 6h7",
  lofted_arrow: "M3 19C6 5 15 4 20 12M20 6v6h-6M3 21h18",
  ribbon_arrow: "M3 13l10-3V6l8 6-8 6v-4L3 13Z",
  chevron_arrow: "m3 7 5 5-5 5m6-10 5 5-5 5m6-10 5 5-5 5",
  ring: "M21 14a9 4.5 0 1 1-18 0 9 4.5 0 1 1 18 0ZM12 3v6m-3-3 3 3 3-3",
  player_tag: "M3 5h18v10h-6l-3 4-3-4H3V5Zm4 3v4m3-4h7m-7 4h5",
  pitch_text: "M7 8h13l-3 9H4L7 8Zm3 3-1 3m5-3-1 3m-4-1.5h4",
  neon_ring: "M5.2 10.6A9 4.5 0 0 1 10 9.6M14 9.6a9 4.5 0 0 1 4.8 1M20.6 15.6A9 4.5 0 0 1 14 18.4M10 18.4a9 4.5 0 0 1-6.6-2.8M12 2v3m-5.5-1.5 1.5 2.4M17.5 3.5 16 5.9",
  disc_ring: "M21 11a9 4.5 0 1 1-18 0 9 4.5 0 1 1 18 0ZM3 11v4a9 4.5 0 0 0 18 0v-4",
  arrow_3d: "M3 12h10V8l8 5-8 5v-4H3v-2Zm0 2v3h10m0 1v3l8-5",
  zone_3d: "M4 16l7 4 9-5-7-4-9 5Zm0 0V8m7 12v-8m9 3V7m-7 4V3M4 8l7 4 9-5-7-4-9 5Z",
  player_marker: "M6 3h12v6H6V3Zm6 6v8M19 18a7 3 0 1 1-14 0 7 3 0 1 1 14 0Z",
  record: "M12 12m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0",
  board: "M3 4h18v16H3V4Zm0 6h18M9 4v16m6-16v16",
  undo: "m8 4-5 5 5 5M3 9h11a7 7 0 0 1 0 14",
  redo: "m16 4 5 5-5 5m5-5H10a7 7 0 0 0 0 14",
  duplicate: "M9 9h12v12H9V9ZM5 15H3V3h12v2",
  delete: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
  film: "M3 4h18v16H3V4Zm0 4h18M3 16h18M7 4v16M17 4v16",
  import: "M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6",
  export: "M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6",
  settings: "M4 7h16M4 17h16M8 4v6m8 4v6",
  layers: "m12 3 10 6-10 6L2 9l10-6Zm-10 10 10 6 10-6M2 17l10 6 10-6",
};
export function StudioIcon({ name, size = 18 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}