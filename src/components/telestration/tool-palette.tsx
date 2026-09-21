// Tool palette for the drawing surface. Keyboard shortcuts match the labels so
// an analyst can work without leaving the video.

import { useEffect } from "react";
import {
  ArrowUpRight,
  CircleDot,
  Eraser,
  Hash,
  MousePointer2,
  Move3d,
  MoveHorizontal,
  Pencil,
  Redo2,
  Ruler,
  Scissors,
  Square,
  Timer,
  Type,
  Undo2,
  Users,
  Hexagon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  TELESTRATION_COLORS,
  TOOL_LABEL,
  TOOL_SHORTCUT,
  type ToolKind,
} from "@/lib/telestration/shapes";

const ICONS: Record<ToolKind, typeof Pencil> = {
  spotlight: CircleDot,
  arrow: ArrowUpRight,
  curved_arrow: Move3d,
  dashed_arrow: Timer,
  rect: Square,
  polygon: Hexagon,
  line_group: Ruler,
  offside_line: Ruler,
  pen: Pencil,
  text: Type,
  counter: Hash,
  marker: Users,
  measure: MoveHorizontal,
  player_mask: Scissors,
};

const ORDER: ToolKind[] = [
  "spotlight",
  "marker",
  "arrow",
  "curved_arrow",
  "dashed_arrow",
  "rect",
  "polygon",
  "line_group",
  "offside_line",
  "measure",
  "pen",
  "text",
  "counter",
];


export function ToolPalette({
  tool,
  onToolChange,
  color,
  onColorChange,
  width,
  onWidthChange,
  onUndo,
  onRedo,
  onClear,
  onDeleteSelected,
  hasSelection,
  canUndo,
  canRedo,
}: {
  tool: ToolKind | "select";
  onToolChange: (tool: ToolKind | "select") => void;
  color: string;
  onColorChange: (color: string) => void;
  width: number;
  onWidthChange: (width: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
  onDeleteSelected: () => void;
  hasSelection: boolean;
  canUndo: boolean;
  canRedo: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /input|textarea|select/i.test(target.tagName)) return;
      const key = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && key === "z") {
        e.preventDefault();
        if (e.shiftKey) onRedo();
        else onUndo();
        return;
      }
      if (key === "v") onToolChange("select");
      const match = ORDER.find((t) => TOOL_SHORTCUT[t] === key);
      if (match) onToolChange(match);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onRedo, onToolChange, onUndo]);

  return (
    <div className="flex flex-wrap items-center gap-1 rounded-md border bg-muted/40 p-1">
      <PaletteButton
        active={tool === "select"}
        label="Select / move (V)"
        onClick={() => onToolChange("select")}
      >
        <MousePointer2 className="h-4 w-4" />
      </PaletteButton>
      {ORDER.map((t) => {
        const Icon = ICONS[t];
        return (
          <PaletteButton
            key={t}
            active={tool === t}
            label={`${TOOL_LABEL[t]} (${TOOL_SHORTCUT[t].toUpperCase()})`}
            onClick={() => onToolChange(t)}
          >
            <Icon className="h-4 w-4" />
          </PaletteButton>
        );
      })}

      <Separator orientation="vertical" className="mx-1 h-6" />

      {TELESTRATION_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={`Colour ${c}`}
          onClick={() => onColorChange(c)}
          className={`h-6 w-6 rounded-full border-2 ${
            color === c ? "border-foreground" : "border-transparent"
          }`}
          style={{ backgroundColor: c }}
        />
      ))}

      <Separator orientation="vertical" className="mx-1 h-6" />

      <div className="flex items-center gap-1">
        {[3, 5, 8].map((w) => (
          <button
            key={w}
            type="button"
            aria-label={`Line thickness ${w}`}
            onClick={() => onWidthChange(w)}
            className={`flex h-7 w-7 items-center justify-center rounded border text-xs ${
              width === w ? "bg-accent" : ""
            }`}
          >
            <span className="block w-4 rounded bg-foreground" style={{ height: w / 2 }} />
          </button>
        ))}
      </div>

      <Separator orientation="vertical" className="mx-1 h-6" />

      <Button size="sm" variant="ghost" onClick={onUndo} disabled={!canUndo}>
        <Undo2 className="h-4 w-4" />
      </Button>
      <Button size="sm" variant="ghost" onClick={onRedo} disabled={!canRedo}>
        <Redo2 className="h-4 w-4" />
      </Button>
      <Button size="sm" variant="ghost" onClick={onDeleteSelected} disabled={!hasSelection} title="Delete the selected drawing or mask">
        <Eraser className="mr-1 h-4 w-4" /> Selected
      </Button>
      <Button size="sm" variant="ghost" onClick={onClear} title="Clear every drawing and mask">
        <Trash2Icon /> Clear all
      </Button>
    </div>
  );
}

function Trash2Icon() {
  return <span aria-hidden="true" className="mr-1 text-base leading-none">×</span>;
}

function PaletteButton({
  active,
  label,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant={active ? "default" : "ghost"}
      title={label}
      aria-label={label}
      onClick={onClick}
      className="h-8 w-8 p-0"
    >
      {children}
    </Button>
  );
}
