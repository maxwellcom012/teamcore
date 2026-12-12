import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Square, Ruler, MousePointer2, User, Users, Shield, Cone, Minus, Goal, Type, Spline, MoveRight, SeparatorVertical, ChevronDown,
  Trash2, Play, Pause, Plus, ZoomIn, ZoomOut, Maximize, Maximize2, Minimize2, Copy, Save, Image as ImageIcon, Video, Repeat, Box, FolderOpen, LayoutTemplate, PersonStanding, Fence, Waves, Link2,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BROADCAST_PERSPECTIVE, BROADCAST_TILT_DEG, unprojectTilt } from "@/lib/tactics-board/perspective";
import { cn } from "@/lib/utils";
import { applyView, boundWindow, frameWindow, stageFrame, windowAt, type Box as ViewBox, type CamView } from "@/lib/tactics-board/camera";
import { removeItemsAt, playableDoc, PITCH_W, PITCH_H, PITCH_LINES, toggleGlowLine, offsideState, setShadow, coverShadow, setScan, setWave, angleTo, scanConePath, snapToGuides,
  ballLift, controlPoint, emptyBoard, isAnnotation, formationBoard, formationTemplate, FORMATION_NAMES, isRotated, isSpotlit, equipColor, isPulsed, setPulse, arrowFirstStage, editArrowForward, removeArrowForward, removeArrowAt, removeMarkingAt, markingVisibleAt, markingRevealAt, markingsAfterDuplicate, markingsAfterDelete, itemFirstStage, revealAt, BOARD_COLORS, markingPoints, ROTATE_MATRIX, setSpotlight, stageIndexAt, toDisplay, parseBoard, positionAt, serializeBoard, STAGE_SECONDS, cameraZone, velocityAt, stageCameraAt, fromDisplay, type CameraMode, type StageCamera, totalDuration, uid, viewBoxFor, moveStage, lighten, pushTrail, contrastInk,
  overloadLabel, type ZoneFill, type ZoneShape,
  type ArrowKind, type FormationMarkingStyle, type LabelMode, type Orientation, type PitchTheme, type BoardDoc, type BoardItem, type BoardArrow, type FormationMarking, type ItemKind, type Pt, type Team,
  ballInNet,
  textStyleOf,
  sortRosterRows,
  type TextStyle,
} from "@/lib/tactics-board/model";
import { LaserLayer } from "./laser-pointer";
import { useVideoCompanion, VideoCompanionButton, VideoPip, VideoSplit } from "./video-companion";
import { ArrowShape, SpotlightLayer, BoardDefs, CeilingBeam, FormationMarkingShape, Grass, ItemShape } from "./board-canvas";
import { Grid3x3, Undo2, Redo2, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Hexagon, Eye, EyeOff, Sparkles, Magnet, Highlighter, Footprints } from "lucide-react";
import { BoardsManager } from "./boards-manager";
import { ToolMenu, ToolbarSection } from "./tool-menu";
import { getPlayerPhotoSignedUrl } from "@/lib/players.functions";

type Tool = "select" | "marking" | "overload" | "man" | `add:${ItemKind}:${Team | "-"}` | `arrow:${ArrowKind}`;
type Sel = { type: "item" | "arrow" | "marking"; id: string } | null;
type Cam = { k: number; x: number; y: number };

const BallIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round">
    <circle cx="12" cy="12" r="9.5" />
    <path d="M12 7.2l4.2 3-1.6 4.9H9.4L7.8 10.2z" fill="currentColor" />
    <path d="M12 7.2V2.6M16.2 10.2l4.4-1.4M14.6 15.1l2.7 3.8M9.4 15.1l-2.7 3.8M7.8 10.2L3.4 8.8" />
  </svg>
);
const KeeperIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round">
    <path d="M8 3.5h8l4.5 3-2 4-2-1V20.5h-9V9.5l-2 1-2-4z" />
    <path d="M10 3.5a2 2 0 0 0 4 0" />
    <path d="M3.5 13.5v-2.5a1.4 1.4 0 0 1 2.8 0M20.5 13.5v-2.5a1.4 1.4 0 0 0-2.8 0" />
  </svg>
);
const TOOLS: { tool: Tool; label: string; icon: typeof User | typeof BallIcon }[] = [
  { tool: "select", label: "Select / move", icon: MousePointer2 },
  { tool: "add:player:home", label: "Our player", icon: User },
  { tool: "add:player:away", label: "Opponent", icon: Users },
  { tool: "add:player:gk", label: "Goalkeeper", icon: KeeperIcon },
  { tool: "add:ball:-", label: "Ball", icon: BallIcon },
  { tool: "add:cone:-", label: "Cone", icon: Cone },
  { tool: "add:pole:-", label: "Pole", icon: SeparatorVertical },
  { tool: "add:mannequin:-", label: "Mannequin (wall)", icon: PersonStanding },
  { tool: "add:hurdle:-", label: "Hurdle", icon: Fence },
  { tool: "add:goal:-", label: "Mini goal", icon: Goal },
  { tool: "add:bigGoal:-", label: "Full-size goal (7.32 m)", icon: Goal },
  { tool: "add:text:-", label: "Text", icon: Type },
  { tool: "arrow:run", label: "Curved run", icon: Spline },
  { tool: "arrow:dribble", label: "Dribble", icon: Waves },
  { tool: "arrow:pass", label: "Pass", icon: MoveRight },
  { tool: "arrow:line", label: "Line", icon: Minus },
  { tool: "arrow:zone", label: "Shaded zone", icon: Square },
  { tool: "arrow:measure", label: "Distance (metres)", icon: Ruler },
  { tool: "arrow:area", label: "Drill area (shows metres)", icon: Grid3x3 },
  { tool: "marking", label: "Formation marking (click players)", icon: Link2 },
  { tool: "overload", label: "Overload zone (click players)", icon: Hexagon },
  { tool: "man", label: "Man-to-man marking (marker, then opponent)", icon: Link2 },
  { tool: "arrow:light", label: "Spotlight (darken the rest)", icon: Sparkles },
];

const TOOL_GROUPS = [
  { label: "Players", icon: Users, tools: ["add:player:home", "add:player:away", "add:player:gk", "add:ball:-"] },
  { label: "Equipment", icon: Cone, tools: ["add:cone:-", "add:pole:-", "add:mannequin:-", "add:hurdle:-", "add:goal:-", "add:bigGoal:-"] },
  { label: "Arrows", icon: Spline, tools: ["arrow:run", "arrow:dribble", "arrow:pass", "arrow:line"] },
  { label: "Zones", icon: Square, tools: ["arrow:zone", "arrow:light", "overload", "man", "arrow:measure", "arrow:area", "marking", "add:text:-"] },
];

function MarkStylePicker({ value, onChange }: { value: FormationMarkingStyle; onChange: (s: FormationMarkingStyle) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1">
      {([["line", "Lines"], ["beam", "Glow beam"], ["filled", "Shaded"], ["overload", "Overload"], ["man", "Man-to-man"]] as const).map(([v, l]) => (
        <Button key={v} size="sm" className="px-1" variant={value === v ? "default" : "outline"} onClick={() => onChange(v)}>{l}</Button>
      ))}
    </div>
  );
}

function resolveVars(svg: string, el: Element) {
  const cs = getComputedStyle(el);
  return svg.replace(/var\((--[\w-]+)\)/g, (_, v) => cs.getPropertyValue(v).trim() || "black");
}

// Embed the app font (Montserrat) so exported images/videos use the same lettering.
let fontCssPromise: Promise<string> | null = null;
function embeddedFontCss(): Promise<string> {
  if (!fontCssPromise) {
    fontCssPromise = (async () => {
      try {
        const css = await (await fetch("https://fonts.googleapis.com/css2?family=Montserrat:wght@700;800&display=swap")).text();
        const urls = [...new Set(css.match(/url\((https:[^)]+)\)/g)?.map((u) => u.slice(4, -1)) ?? [])];
        let out = css;
        await Promise.all(urls.map(async (u) => {
          const buf = new Uint8Array(await (await fetch(u)).arrayBuffer());
          let bin = "";
          for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
          out = out.split(u).join(`data:font/woff2;base64,${btoa(bin)}`);
        }));
        return out;
      } catch {
        return "";
      }
    })();
  }
  return fontCssPromise;
}

async function svgToCanvas(svgEl: SVGSVGElement, canvas: HTMLCanvasElement, fit16x9 = false) {
  // TV export: the board keeps its true proportions, centred in a 16:9 frame whose
  // side bars are a soft blurred extension of the same pitch (no black bars, no stretching)
  const vb = svgEl.viewBox.baseVal;
  const aspect = vb && vb.width > 0 && vb.height > 0 ? vb.width / vb.height : canvas.width / canvas.height;
  const scale = fit16x9 ? Math.min(canvas.width / aspect, canvas.height) : 0;
  const dw = fit16x9 ? Math.round(scale * aspect) : canvas.width;
  const dh = fit16x9 ? Math.round(scale) : canvas.height;
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("width", String(dw));
  clone.setAttribute("height", String(dh));
  clone.setAttribute("font-family", "Montserrat, ui-sans-serif, system-ui, sans-serif");
  const fontCss = await embeddedFontCss();
  if (fontCss) {
    const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
    style.textContent = fontCss;
    clone.insertBefore(style, clone.firstChild);
  }
  const text = resolveVars(new XMLSerializer().serializeToString(clone), svgEl);
  const img = new Image();
  const url = URL.createObjectURL(new Blob([text], { type: "image/svg+xml;charset=utf-8" }));
  try {
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error("Could not draw the board frame")); img.src = url; });
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!fit16x9) { ctx.drawImage(img, 0, 0, canvas.width, canvas.height); return; }
  const cover = Math.max(canvas.width / dw, canvas.height / dh) * 1.15;
  ctx.fillStyle = "#0b1a12";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.filter = "blur(28px) brightness(0.55)";
  ctx.drawImage(img, (canvas.width - dw * cover) / 2, (canvas.height - dh * cover) / 2, dw * cover, dh * cover);
  ctx.restore();
  ctx.drawImage(img, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
}

const ISO_TILT = 0.58;
export function TacticsStudio() {
  const [editDoc, setDoc] = useState<BoardDoc>(() => formationTemplate());
  const [stage, setStage] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const [isFull, setIsFull] = useState(false);
  useEffect(() => {
    const on = () => setIsFull(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void rootRef.current?.requestFullscreen?.().catch(() => toast.error("Full screen is not available"));
  };
  const [tool, setTool] = useState<Tool>("select");
  const [sel, setSel] = useState<Sel>(null);
  const [multi, setMulti] = useState<string[]>([]);
  const [boxMode, setBoxMode] = useState(false);
  const [box, setBox] = useState<{ a: Pt; b: Pt } | null>(null);
  const [cam, setCam] = useState<Cam>({ k: 1, x: 0, y: 0 });
  const [viewMode, setViewMode] = useState<"2d" | "broadcast">("2d");
  const view3d = false as boolean; // legacy isometric view removed
  const broadcast = viewMode === "broadcast";
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState<number | null>(null);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);
  const [camMode, setCamMode] = useState<CameraMode>("off");
  const follow = camMode !== "off";
  const [libOpen, setLibOpen] = useState(false);
  const smoothRef = useRef<{ k: number; x: number; y: number; t: number } | null>(null);
  const [deckId, setDeckId] = useState<string | null>(null);
  const [title, setTitle] = useState("Build-up pattern");
  const [recording, setRecording] = useState(false);
  const [homeF, setHomeF] = useState("4-3-3");
  const [awayF, setAwayF] = useState("4-4-2");
  const [markDraft, setMarkDraft] = useState<string[]>([]);
  const [markStyle, setMarkStyle] = useState<FormationMarkingStyle>("line");
  const [markColor, setMarkColor] = useState<string>(BOARD_COLORS[0]);
  const [intro, setIntro] = useState<Record<string, number>>({});
  const [nowMs, setNowMs] = useState(0);
  const seenRef = useRef<Set<string>>(new Set());

  const svgRef = useRef<SVGSVGElement>(null);
  const worldRef = useRef<SVGGElement>(null);
  const drag = useRef<{ mode: "item"; id: string } | { mode: "pan"; last: Pt } | { mode: "arrow"; from: Pt; id: string } | { mode: "group"; last: Pt } | { mode: "box"; from: Pt } | { mode: "bend"; id: string; from: number } | { mode: "resize"; id: string; fx: number; fy: number } | { mode: "areaMove"; id: string; last: Pt } | null>(null);
  const [guides, setGuides] = useState<{ gx?: number; gy?: number } | null>(null);
  const [snapOn, setSnapOn] = useState(true);
  const [resizing, setResizing] = useState<string | null>(null);
  const trailRef = useRef<Pt[]>([]);
  const facingRef = useRef<Record<string, number>>({});
  const [draftArrow, setDraftArrow] = useState<{ from: Pt; to: Pt; kind: ArrowKind } | null>(null);

  const doc = useMemo(() => (time !== null || recording ? playableDoc(editDoc) : editDoc), [editDoc, time !== null, recording]);
  const rotated = isRotated(doc.pitch, doc.orientation);
  const vb = viewBoxFor(doc.pitch, doc.orientation);
  const tall = vb.h > vb.w;
  const frame = stageFrame(vb);
  const cur = doc.stages[stage] ?? doc.stages[0];
  const duration = totalDuration(doc);
  const animating = time !== null;

  // ---------- coordinates ----------
  // broadcast view: invert the CSS perspective tilt to get the flat svg pixel point (getCTM maps to these pixels)
  const flatPx = (e: { clientX: number; clientY: number }): DOMPoint => {
    const svg = svgRef.current!;
    const wrap = (svg.parentElement as HTMLElement).getBoundingClientRect();
    const W = svg.clientWidth, H = svg.clientHeight;
    const { u, v } = unprojectTilt(e.clientX - (wrap.left + wrap.width / 2), e.clientY - (wrap.top + wrap.height / 2));
    return new DOMPoint(u + W / 2, v + H / 2);
  };
  const mapTo = (el: SVGGraphicsElement, e: { clientX: number; clientY: number }): Pt => {
    const p = broadcast ? flatPx(e).matrixTransform(el.getCTM()!.inverse()) : new DOMPoint(e.clientX, e.clientY).matrixTransform(el.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  };
  const [laser, setLaser] = useState(false);
  const [ghosts, setGhosts] = useState(true);
  const companion = useVideoCompanion();
  const toWorld = (e: { clientX: number; clientY: number }): Pt => mapTo(worldRef.current!, e);
  const toRoot = (e: { clientX: number; clientY: number }): Pt => mapTo(svgRef.current!, e);

  // ---------- camera ----------
  // keep the zoomed pitch filling the frame: never pan past its edges, centre it when zoomed out
  const clampCam = useCallback((c: { k: number; x: number; y: number }) => {
    const ax = (lo: number, size: number, v: number) => {
      const a = (lo + size) * (1 - c.k), b = lo * (1 - c.k);
      return c.k >= 1 ? Math.min(b, Math.max(a, v)) : (a + b) / 2;
    };
    return { k: c.k, x: ax(vb.x, vb.w, c.x), y: ax(vb.y, vb.h, c.y) };
  }, [vb.x, vb.y, vb.w, vb.h]);
  const zoomAt = useCallback((anchor: Pt, next: number) => {
    setCam((c) => {
      const k2 = Math.min(4, Math.max(1, next));
      const r = k2 / c.k;
      return clampCam({ k: k2, x: anchor.x - (anchor.x - c.x) * r, y: anchor.y - (anchor.y - c.y) * r });
    });
  }, [clampCam]);
  const camRef = useRef(cam);
  camRef.current = cam;
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      zoomAt(toRoot(e), camRef.current.k * Math.exp(-dy * 0.0018));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);
  const centre = { x: vb.x + vb.w / 2, y: vb.y + vb.h / 2 };
  const resetCam = () => setCam({ k: 1, x: 0, y: 0 });

  // ---------- mutations ----------
  const pastRef = useRef<BoardDoc[]>([]);
  const futureRef = useRef<BoardDoc[]>([]);
  const docRef = useRef(editDoc);
  docRef.current = editDoc;
  const [, setHist] = useState(0);
  const quietRef = useRef(false);
  const snapshot = () => { pastRef.current = [...pastRef.current.slice(-79), docRef.current]; futureRef.current = []; setHist((n) => n + 1); };
  const update = (fn: (d: BoardDoc) => BoardDoc) => { if (!quietRef.current) snapshot(); setDoc((d) => fn(structuredClone(d))); };
  const undo = () => { const p = pastRef.current.pop(); if (!p) return; futureRef.current.push(docRef.current); setDoc(p); setStage((s) => Math.min(s, p.stages.length - 1)); setSel(null); setHist((n) => n + 1); };
  const redo = () => { const n = futureRef.current.pop(); if (!n) return; pastRef.current.push(docRef.current); setDoc(n); setStage((s) => Math.min(s, n.stages.length - 1)); setSel(null); setHist((x) => x + 1); };
  const [dragFrom, setDragFrom] = useState<{ id: string; p: Pt } | null>(null);
  const [hud, setHud] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hudMin, setHudMin] = useState(false);
  const hudDrag = useRef<{ sx: number; sy: number; x: number; y: number } | null>(null);
  const hudProps = (label: string) => ({
    role: "toolbar" as const,
    "aria-label": label,
    style: { transform: `translate(calc(-50% + ${hud.x}px), ${hud.y}px)`, opacity: dragFrom ? 0 : undefined, pointerEvents: dragFrom ? ("none" as const) : undefined },
    className: "absolute left-1/2 top-2 z-10 flex flex-wrap items-center gap-1 rounded-lg border border-border bg-card/60 p-1 opacity-70 shadow-lg backdrop-blur-sm transition-opacity hover:opacity-100",
  });
  const hudHandle = (
    <button type="button" aria-label="Drag toolbar" title="Drag to move" className="cursor-grab touch-none px-1 text-muted-foreground active:cursor-grabbing"
      onPointerDown={(e) => { e.stopPropagation(); (e.target as HTMLElement).setPointerCapture(e.pointerId); hudDrag.current = { sx: e.clientX, sy: e.clientY, x: hud.x, y: hud.y }; }}
      onPointerMove={(e) => {
        const d = hudDrag.current; if (!d) return;
        const bar = (e.currentTarget as HTMLElement).parentElement, box = bar?.parentElement;
        if (!bar || !box) return;
        const bw = bar.offsetWidth, bh = bar.offsetHeight, W = box.clientWidth, H = box.clientHeight;
        const maxX = Math.max(0, (W - bw) / 2 - 8), maxY = Math.max(0, H - bh - 16);
        setHud({ x: Math.max(-maxX, Math.min(maxX, d.x + e.clientX - d.sx)), y: Math.max(0, Math.min(maxY, d.y + e.clientY - d.sy)) });
      }}
      onPointerUp={() => { hudDrag.current = null; }}>⋮⋮</button>
  );
  const hudMinBtn = <button type="button" aria-label="Minimise toolbar" title="Minimise" className="px-1 text-xs text-muted-foreground hover:text-foreground" onClick={() => setHudMin(true)}>─</button>;
  /** The movement a selected player/ball's curve edits: its move INTO this stage when it moved, else its next move. */
  const moveSeg = (id: string): { from: number; a?: Pt; b?: Pt } => {
    const moved = (a?: Pt, b?: Pt) => !!a && !!b && Math.hypot(b.x - a.x, b.y - a.y) >= 0.5;
    const prev = stage > 0 ? doc.stages[stage - 1].positions[id] : undefined, here = doc.stages[stage].positions[id], next = doc.stages[stage + 1]?.positions[id];
    if (moved(prev, here)) return { from: stage - 1, a: prev, b: here };
    if (moved(here, next)) return { from: stage, a: here, b: next };
    return { from: stage > 0 ? stage - 1 : stage };
  };
  const setPos = (id: string, p: Pt) =>
    update((d) => {
      const old = d.stages[stage].positions[id];
      d.stages[stage].positions[id] = p;
      // later stages that still hold the old spot follow the drag
      for (let s = stage + 1; old && s < d.stages.length; s++) {
        const q = d.stages[s].positions[id];
        if (!q || Math.hypot(q.x - old.x, q.y - old.y) > 0.01) break;
        d.stages[s].positions[id] = p;
      }
      return d;
    });

  const moveMany = (ids: string[], dx: number, dy: number) =>
    update((d) => {
      for (const id of ids) {
        const old = d.stages[stage].positions[id];
        if (!old) continue;
        const p = { x: old.x + dx, y: old.y + dy };
        d.stages[stage].positions[id] = p;
        for (let s2 = stage + 1; s2 < d.stages.length; s2++) {
          const q = d.stages[s2].positions[id];
          if (!q || Math.hypot(q.x - old.x, q.y - old.y) > 0.01) break;
          d.stages[s2].positions[id] = p;
        }
      }
      return d;
    });
  const selectAll = () => { setSel(null); setMulti(Object.keys(cur.positions).filter((id) => doc.items.some((i) => i.id === id && i.kind !== "text"))); };

  const addItem = (kind: ItemKind, team: Team | undefined, p: Pt) => {
    const id = uid();
    update((d) => {
      const nums = d.items.filter((i) => i.kind === "player" && i.team === team).map((i) => i.number ?? 0);
      const item: BoardItem = { id, kind, team, number: kind === "player" ? Math.max(0, ...nums) + 1 : undefined, label: kind === "text" ? "Squeeze up" : undefined, textFx: kind === "text" ? "fade" : undefined };
      if (kind === "ball") d.items = d.items.filter((i) => i.kind !== "ball");
      if (kind === "ball") item.id = "ball";
      d.items.push(item);
      // new items appear from this stage onward, never in earlier stages
      d.stages.forEach((s, i) => { if (i >= stage) s.positions[item.id] = p; });
      return d;
    });
    setSel({ type: "item", id: kind === "ball" ? "ball" : id });
  };

  // ---------- copy / paste (works across boards via local storage) ----------
  const CLIP_KEY = "tcboard:clipboard:v1";
  const copySel = () => {
    const ids = multi.length ? multi : sel?.type === "item" ? [sel.id] : [];
    const items = doc.items.filter((i) => ids.includes(i.id) && cur.positions[i.id]).map((i) => ({ item: structuredClone(i), pos: structuredClone(cur.positions[i.id]) }));
    const arrows = sel?.type === "arrow" ? cur.arrows.filter((a) => a.id === sel.id).map((a) => structuredClone(a)) : [];
    const markings = (doc.markings ?? []).filter((m) => (sel?.type === "marking" && m.id === sel.id) || (ids.length > 1 && m.itemIds.every((x) => ids.includes(x)))).map((m) => structuredClone(m));
    if (sel?.type === "marking") markings.forEach((m) => m.itemIds.forEach((x) => { const i = doc.items.find((k) => k.id === x); if (i && cur.positions[x] && !items.some((c) => c.item.id === x)) items.push({ item: structuredClone(i), pos: structuredClone(cur.positions[x]) }); }));
    if (!items.length && !arrows.length) return toast.info("Select something to copy");
    localStorage.setItem(CLIP_KEY, JSON.stringify({ items, arrows, markings }));
    toast.success(`Copied ${items.length + arrows.length} element${items.length + arrows.length === 1 ? "" : "s"}`);
  };
  const pasteClip = () => {
    let clip: { items: { item: BoardItem; pos: Pt }[]; arrows: BoardArrow[]; markings: FormationMarking[] } | null = null;
    try { clip = JSON.parse(localStorage.getItem(CLIP_KEY) ?? "null"); } catch { clip = null; }
    if (!clip || (!clip.items?.length && !clip.arrows?.length)) return toast.info("Nothing to paste");
    const map: Record<string, string> = {};
    const newIds: string[] = [];
    const off = 2;
    update((d) => {
      for (const { item, pos } of clip!.items) {
        if (item.kind === "ball" && d.items.some((i) => i.kind === "ball")) continue;
        const id = item.kind === "ball" ? "ball" : uid();
        map[item.id] = id; newIds.push(id);
        d.items.push({ ...item, id });
        d.stages.forEach((st, i) => { if (i >= stage) st.positions[id] = { ...pos, x: pos.x + off, y: pos.y + off }; });
      }
      for (const a of clip!.arrows) {
        const first: BoardArrow = { ...a, id: uid(), origin: undefined, from: { ...a.from, x: a.from.x + off, y: a.from.y + off }, to: { ...a.to, x: a.to.x + off, y: a.to.y + off } };
        d.stages[stage].arrows.push(first);
        if (isAnnotation(first.kind)) d.stages.forEach((st, i) => { if (i > stage) st.arrows.push({ ...structuredClone(first), id: uid(), origin: first.id }); });
      }
      for (const m of clip!.markings ?? []) {
        const itemIds = m.itemIds.map((x) => map[x]).filter(Boolean);
        if (itemIds.length >= 2) d.markings = [...(d.markings ?? []), { ...m, id: uid(), itemIds, startStage: stage, hiddenStages: undefined }];
      }
      return d;
    });
    setSel(null); setMulti(newIds.length > 1 ? newIds : []);
    if (newIds.length === 1) setSel({ type: "item", id: newIds[0] });
    toast.success("Pasted");
  };

  const removeSel = () => {
    if (animating || recording || (!sel && !multi.length)) return;
    const selection = sel;
    const ids = multi.length ? multi : selection?.type === "item" ? [selection.id] : [];
    update((d) => {
      if (ids.length) removeItemsAt(d, stage, ids);
      else if (selection?.type === "marking") removeMarkingAt(d, stage, selection.id);
      else if (selection?.type === "arrow") removeArrowAt(d, stage, selection.id);
      return d;
    });
    setSel(null); setMulti([]);
  };

  const addStage = () => {
    update((d) => {
      // drawings (zones, runs, passes, lines, distances) carry into the new stage
      const arrows = d.stages[stage].arrows.filter((a) => a.label !== "__path").map((a) => ({ ...structuredClone(a), id: uid(), origin: a.origin ?? a.id }));
      const src = d.stages[stage];
      d.stages.splice(stage + 1, 0, { positions: structuredClone(src.positions), arrows, spotlights: src.spotlights ? [...src.spotlights] : undefined, glowLines: src.glowLines ? [...src.glowLines] : undefined, offside: src.offside, shadows: src.shadows ? [...src.shadows] : undefined, scans: src.scans ? { ...src.scans } : undefined, waves: src.waves ? [...src.waves] : undefined, pulses: src.pulses ? [...src.pulses] : undefined });
      markingsAfterDuplicate(d, stage);
      return d;
    });
    setStage(stage + 1);
  };
  const deleteStage = () => {
    if (doc.stages.length < 2) return;
    update((d) => { d.stages.splice(stage, 1); markingsAfterDelete(d, stage); return d; });
    setStage(Math.max(0, stage - 1));
  };

  // ---------- pointer ----------
  const finishMarking = () => {
    if (markDraft.length < 2) return toast.info("Click at least two players to link them");
    if (markStyle === "man" && markDraft.length % 2) return toast.info("Click the marker, then the player he marks (pairs)");
    const id = uid();
    update((d) => { d.markings = [...(d.markings ?? []), { id, itemIds: markDraft, style: markStyle, color: markColor, startStage: stage }]; return d; });
    setMarkDraft([]); setTool("select"); setSel({ type: "marking", id });
  };
  const onBgDown = (e: React.PointerEvent) => {
    if (animating) return;
    if (tool === "marking") return;
    const p = toWorld(e);
    if (tool.startsWith("add:")) {
      const [, kind, team] = tool.split(":");
      addItem(kind as ItemKind, team === "-" ? undefined : (team as Team), p);
      return;
    }
    if (tool.startsWith("arrow:")) {
      drag.current = { mode: "arrow", from: p, id: uid() };
      setDraftArrow({ from: p, to: p, kind: tool.split(":")[1] as ArrowKind });
      (e.target as Element).setPointerCapture?.(e.pointerId);
      return;
    }
    setSel(null);
    if (tool === "select" && (e.shiftKey || boxMode)) {
      setMulti([]);
      drag.current = { mode: "box", from: p };
      setBox({ a: p, b: p });
      (e.target as Element).setPointerCapture?.(e.pointerId);
      return;
    }
    setMulti([]);
    drag.current = { mode: "pan", last: toRoot(e) };
  };
  const onItemDown = (e: React.PointerEvent, id: string) => {
    if (animating) return;
    e.stopPropagation();
    if (tool.startsWith("arrow:")) return onBgDown(e);
    if (tool === "marking") {
      if (doc.items.find((i) => i.id === id)?.kind === "player") setMarkDraft((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));
      return;
    }
    if (e.shiftKey) {
      setSel(null);
      setMulti((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, ...(sel?.type === "item" && !m.includes(sel.id) ? [sel.id] : []), id]));
      return;
    }
    if (multi.includes(id) && multi.length > 1) { drag.current = { mode: "group", last: toWorld(e) }; snapshot(); quietRef.current = true; return; }
    setMulti([]);
    setSel({ type: "item", id });
    drag.current = { mode: "item", id };
    snapshot(); quietRef.current = true;
    const start = cur.positions[id];
    if (start) setDragFrom({ id, p: start });
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (d.mode === "item") {
      const w = toWorld(e);
      if (!snapOn || e.altKey) { setGuides(null); setPos(d.id, w); }
      else {
        const pos = doc.stages[stage]?.positions ?? {};
        const others = Object.entries(pos).filter(([k]) => k !== d.id).map(([, v]) => v);
        const r = snapToGuides(w, others);
        setGuides(r.gx !== undefined || r.gy !== undefined ? { gx: r.gx, gy: r.gy } : null);
        setPos(d.id, r.p);
      }
    }
    else if (d.mode === "resize") {
      const w = toWorld(e);
      if (Math.abs(w.x - d.fx) < 1 || Math.abs(w.y - d.fy) < 1) return;
      update((doc2) => editArrowForward(doc2, stage, d.id, { from: { x: d.fx, y: d.fy }, to: w }));
    }
    else if (d.mode === "areaMove") {
      const w = toWorld(e), dx = w.x - d.last.x, dy = w.y - d.last.y;
      d.last = w;
      update((doc2) => editArrowForward(doc2, stage, d.id, (a) => ({ from: { x: a.from.x + dx, y: a.from.y + dy }, to: { x: a.to.x + dx, y: a.to.y + dy } })));
    }
    else if (d.mode === "bend") {
      const st = doc.stages[d.from], a = st?.positions[d.id], b = doc.stages[d.from + 1]?.positions[d.id];
      if (!a || !b) return;
      const w = toWorld(e), dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
      if (L < 0.25) return;
      // dragged handle = curve midpoint → control point = 2·handle − chord midpoint
      const cx = 2 * w.x - (a.x + b.x) / 2 - (a.x + b.x) / 2, cy = 2 * w.y - (a.y + b.y) / 2 - (a.y + b.y) / 2;
      const bend = Math.max(-0.6, Math.min(0.6, (cx * -dy + cy * dx) / L));
      update((doc2) => { const s2 = doc2.stages[d.from]; s2.moves = { ...s2.moves, [d.id]: { ...(s2.moves?.[d.id] ?? { bend: 0 }), bend: Math.round(bend * 50) / 50 } }; return doc2; });
    }
    else if (d.mode === "group") { const w = toWorld(e); moveMany(multi, w.x - d.last.x, w.y - d.last.y); d.last = w; }
    else if (d.mode === "box") { const w = toWorld(e); setBox({ a: d.from, b: w }); }
    else if (d.mode === "pan") {
      const r = toRoot(e);
      setCam((c) => clampCam({ ...c, x: c.x + r.x - d.last.x, y: c.y + r.y - d.last.y }));
      d.last = r;
    } else setDraftArrow((a) => (a ? { ...a, to: toWorld(e) } : a));
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    quietRef.current = false;
    setResizing(null);
    setGuides(null);
    setDragFrom(null);
    if (d?.mode === "box" && box) {
      const x0 = Math.min(box.a.x, box.b.x), x1 = Math.max(box.a.x, box.b.x), y0 = Math.min(box.a.y, box.b.y), y1 = Math.max(box.a.y, box.b.y);
      setMulti(Object.entries(cur.positions).filter(([id, p]) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 && doc.items.some((i) => i.id === id)).map(([id]) => id));
      setBox(null);
      return;
    }
    if (d?.mode === "arrow" && draftArrow) {
      const len = Math.hypot(draftArrow.to.x - draftArrow.from.x, draftArrow.to.y - draftArrow.from.y);
      if (len > 1.5) {
        // snap arrow start onto the nearest item so the run animates on the next stage
        const near = isAnnotation(draftArrow.kind) ? undefined : Object.entries(cur.positions).find(([, p]) => Math.hypot(p.x - draftArrow.from.x, p.y - draftArrow.from.y) < 3);
        const from = near ? near[1] : draftArrow.from;
        const arrow = { id: d.id, kind: draftArrow.kind, from, to: draftArrow.to, bend: draftArrow.kind === "run" ? 0.22 : 0 };
        update((doc2) => {
          doc2.stages[stage].arrows.push(arrow);
          // zones, areas and distances continue into every later stage
          if (isAnnotation(arrow.kind)) doc2.stages.forEach((st, i) => { if (i > stage) st.arrows.push({ ...structuredClone(arrow), id: uid(), origin: arrow.id }); });
          // drawn arrows are annotations only: player/ball movement is set separately by dragging the item
          if (false as boolean && near) {
            if (stage === doc2.stages.length - 1) doc2.stages.push({ positions: structuredClone(doc2.stages[stage].positions), arrows: [] });
            const moveTo = (id: string, from: Pt, to: Pt) => {
              // cascade: later stages that still hold the old spot follow the move
              for (let s = stage + 1; s < doc2.stages.length; s++) {
                const q = doc2.stages[s].positions[id];
                if (s === stage + 1 || (q && Math.hypot(q.x - from.x, q.y - from.y) < 0.5)) doc2.stages[s].positions[id] = to;
                else break;
              }
            };
            moveTo(near[0], near[1], arrow.to);
            // ball at the runner's feet travels with a run/dribble
            const b = doc2.stages[stage].positions.ball;
            if (near[0] !== "ball" && b && (arrow.kind === "run" || arrow.kind === "dribble") && Math.hypot(b.x - near[1].x, b.y - near[1].y) < 2.5) moveTo("ball", b, arrow.to);
            // a stage-(i+1) arrow drives the curved path, copy it there invisibly via positions match
            doc2.stages[stage + 1].arrows.push({ ...arrow, id: uid(), label: "__path" });
          }
          return doc2;
        });
        setSel({ type: "arrow", id: d.id });
        // movement arrows advance to the next stage so the next move chains after it
      }
      setDraftArrow(null);
    }
  };

  // ---------- playback ----------
  const stagesCount = doc.stages.length;
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.max(0, ((now - last) / 1000) * speed);
      last = now;
      setTime((t) => {
        let n = Math.max(0, (t ?? 0) + dt);
        if (n >= duration) {
          if (loop) { n = 0; trailRef.current = []; }
          else { setPlaying(false); setStage(docRef.current.stages.length - 1); trailRef.current = []; return null; }
        }
        return n;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, loop, duration, stagesCount]);

  const play = () => {
    facingRef.current = {};
    if (duration === 0) return toast.info("Add a second stage to animate");
    trailRef.current = [];
    setSel(null);
    setTime((t) => (t === null || t >= duration ? 0 : t));
    setPlaying(true);
  };
  const stop = () => { setPlaying(false); setTime(null); trailRef.current = []; };

  const introKeys = [...cur.arrows.map((a) => a.id), ...doc.items.filter((i) => i.kind === "text").map((i) => i.id), ...(doc.markings ?? []).map((m) => m.id)].join("|");
  useEffect(() => {
    const keys = introKeys ? introKeys.split("|") : [];
    const seen = seenRef.current;
    const fresh = seen.size ? keys.filter((k) => !seen.has(k)) : [];
    keys.forEach((k) => seen.add(k));
    if (!fresh.length) return;
    const t0 = performance.now();
    setIntro((m) => ({ ...m, ...Object.fromEntries(fresh.map((k) => [k, t0])) }));
  }, [introKeys]);
  useEffect(() => {
    if (!Object.keys(intro).length) return;
    let raf = 0;
    const tick = (n: number) => {
      setNowMs(n);
      const live = Object.entries(intro).filter(([, t]) => n - t < 900);
      if (live.length) raf = requestAnimationFrame(tick);
      else setIntro({});
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [intro]);
  const introReveal = (id: string) => (intro[id] !== undefined ? Math.min(1, Math.max(0, (nowMs - intro[id]) / 800)) : 1);

  const livePos = (id: string): Pt | null => (animating ? positionAt(doc, id, time!) : cur.positions[id] ?? null);
  const lift = animating ? ballLift(doc, time!) : 0;
  const ballP = livePos("ball");
  const ballV = animating ? velocityAt(doc, "ball", time!) : null;
  if (animating && ballP) {
    if (ballV && Math.hypot(ballV.x, ballV.y) > 1.5) pushTrail(trailRef.current, ballP);
    else trailRef.current = [];
  }
  // body facing: remember each player's last running direction so it holds after stopping
  const facing = (id: string, v?: Pt | null) => {
    if (v && Math.hypot(v.x, v.y) > 1) {
      const target = Math.atan2(v.y, v.x), prev = facingRef.current[id];
      // smooth body turn along the shortest way round
      facingRef.current[id] = prev === undefined ? target : prev + Math.atan2(Math.sin(target - prev), Math.cos(target - prev)) * 0.22;
    }
    return animating ? facingRef.current[id] : undefined;
  };

  const visibleArrows = animating
    ? doc.stages[stageIndexAt(doc, time!)].arrows
    : cur.arrows;
  const shownStage = animating ? stageIndexAt(doc, time!) : stage;

  // playback camera: every mode becomes a world window that is bounded (vertical boards keep both
  // touchlines) and framed whole, flat 2D only (pan + zoom, never rotated). Each stage may pick its own camera.
  const stageCamsUsed = doc.stages.some((st) => st.camera);
  const lastWinRef = useRef<ViewBox | null>(null);
  const effCam = useMemo<CamView>(() => {
    if (!animating || !(follow || stageCamsUsed)) { smoothRef.current = null; lastWinRef.current = null; return { ...cam, yaw: 0 }; }
    const t = time!;
    const si = stageIndexAt(doc, t);
    const sc = stageCameraAt(doc, si, camMode);
    const yaw = 0;
    let target: CamView;
    if (sc.mode === "off" && !doc.stages[si]?.camera) {
      // the board default keeps the manual view
      target = { ...cam, yaw: 0 };
    } else {
      let win: ViewBox | null = null;
      const keepWidth = tall && sc.mode !== "custom";
      if (sc.mode === "custom") {
        win = windowAt(toDisplay(sc.center!, rotated), Math.min(3, Math.max(1, sc.k!)), frame);
      } else if (sc.mode === "off") {
        win = vb;
      } else {
        const zone = cameraZone(sc.mode);
        if (zone) {
          const a = toDisplay({ x: zone.x0, y: zone.y0 }, rotated), b = toDisplay({ x: zone.x1, y: zone.y1 }, rotated);
          const w = Math.max(Math.abs(b.x - a.x) + 6, frame.w / 1.9), h = Math.max(Math.abs(b.y - a.y) + 6, frame.h / 1.9);
          win = { x: (a.x + b.x) / 2 - w / 2, y: (a.y + b.y) / 2 - h / 2, w, h };
        } else {
          let pts: Pt[] = ballP ? [ballP] : [];
          if (sc.mode === "action") {
            const movers = doc.items.filter((it) => it.kind === "player").map((it) => ({ p: positionAt(doc, it.id, t), v: velocityAt(doc, it.id, t) }))
              .filter((m) => m.p && m.v && Math.hypot(m.v.x, m.v.y) > 1.5).map((m) => m.p!);
            pts = pts.concat(movers);
          }
          if (pts.length) {
            const d = pts.map((q) => toDisplay(q, rotated));
            const mx = d.reduce((s, q) => s + q.x, 0) / d.length, my = d.reduce((s, q) => s + q.y, 0) / d.length;
            // camera drifts only part way toward the subject, like a broadcast operator
            win = windowAt({ x: centre.x + (mx - centre.x) * 0.75, y: centre.y + (my - centre.y) * 0.75 }, sc.mode === "action" ? 1.12 : 1.2, frame);
          } else win = lastWinRef.current ?? vb;
        }
      }
      win = boundWindow(win, frame, vb, keepWidth);
      lastWinRef.current = win;
      target = frameWindow(win, frame, yaw);
    }
    const prev = smoothRef.current;
    if (!prev || t < prev.t || t - prev.t > 1) { smoothRef.current = { k: target.k, x: target.x, y: target.y, t }; return target; }
    const a = 1 - Math.exp(-(t - prev.t) * 1.8);
    const next = { k: prev.k + (target.k - prev.k) * a, x: prev.x + (target.x - prev.x) * a, y: prev.y + (target.y - prev.y) * a, t };
    smoothRef.current = next;
    return { k: next.k, x: next.x, y: next.y, yaw: target.yaw };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follow, stageCamsUsed, camMode, animating, time, cam, centre.x, centre.y, rotated, tall, frame.x, frame.w, vb.x, vb.y, vb.w, vb.h, doc, duration]);
  const camTransform = `${effCam.yaw ? `rotate(${effCam.yaw.toFixed(3)} ${frame.x + frame.w / 2} ${frame.y + frame.h / 2}) ` : ""}translate(${effCam.x} ${effCam.y}) scale(${effCam.k})`;

  // per-stage camera editing
  const stageCam = cur.camera;
  const setStageCam = (c: StageCamera | undefined) => update((d) => { if (c) d.stages[stage].camera = c; else delete d.stages[stage].camera; return d; });
  const saveView = (c: Cam) => {
    const d = { x: (centre.x - c.x) / c.k, y: (centre.y - c.y) / c.k };
    setStageCam({ mode: "custom", center: fromDisplay(d, rotated), k: Math.round(Math.min(3, Math.max(1, c.k)) * 100) / 100 });
  };
  const captureView = () => saveView(cam);
  // opening a stage shows its saved framing; stages without a custom framing show the full pitch
  useEffect(() => {
    if (playing) return;
    const sc = docRef.current.stages[stage]?.camera;
    if (sc?.mode === "custom" && sc.center && sc.k) {
      const k = Math.min(3, Math.max(1, sc.k));
      const d = toDisplay(sc.center, rotated);
      setCam(clampCam({ k, x: centre.x - d.x * k, y: centre.y - d.y * k }));
    } else setCam({ k: 1, x: 0, y: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, deckId, rotated]);
  // flat 2D pan (4 directions) and zoom for this stage; the board shows the framing and saves it
  const nudgeView = (dx: number, dy: number, zoom = 1) => {
    stop();
    const k2 = Math.min(3, Math.max(1, cam.k * zoom));
    const r = k2 / cam.k;
    let c: Cam = { k: k2, x: centre.x - (centre.x - cam.x) * r, y: centre.y - (centre.y - cam.y) * r };
    const step = (Math.min(vb.w, vb.h) * 0.08);
    c = clampCam({ ...c, x: c.x - dx * step, y: c.y - dy * step });
    setCam(c);
    saveView(c);
  };

  // ---------- persistence ----------
  const qc = useQueryClient();
  const decks = useQuery({
    queryKey: ["tactics-board", "decks"],
    queryFn: async () => {
      const { data, error } = await supabase.from("tactical_decks").select("id,title,description,updated_at,is_shared,created_by").is("deleted_at", null).order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).filter((d) => parseBoard(d.description));
    },
  });
  const roster = useQuery({
    queryKey: ["tactics-board", "roster"],
    queryFn: async () => {
      const { data, error } = await supabase.from("players").select("id,display_name,full_name,first_name,last_name,jersey_number,photo_path,primary_position").is("deleted_at", null).order("jersey_number", { ascending: true, nullsFirst: false });
      if (error) throw error;
      return (data ?? []).map((p) => ({ id: p.id, number: p.jersey_number, photo: p.photo_path, position: p.primary_position as string | null, name: p.display_name || p.full_name || `${p.first_name} ${p.last_name}`.trim() }));
    },
    staleTime: 5 * 60_000,
  });
  // player photos as data URLs so they also render in downloaded pictures/videos
  const photoPaths = [...new Set(doc.items.flatMap((i) => [i.photoPath, ...(i.roster ?? []).map((r) => r.photoPath)]).filter((x): x is string => !!x))].sort();
  const photos = useQuery({
    queryKey: ["tactics-board", "photos", photoPaths],
    enabled: photoPaths.length > 0,
    staleTime: 30 * 60_000,
    queryFn: async () => {
      const out: Record<string, string> = {};
      await Promise.all(photoPaths.map(async (path) => {
        try {
          const { url } = await getPlayerPhotoSignedUrl({ data: { path } });
          if (!url) return;
          const blob = await (await fetch(url)).blob();
          out[path] = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(blob); });
        } catch { /* fall back to number */ }
      }));
      return out;
    },
  });
  const photoOf = (it: BoardItem) => (it.photoPath ? photos.data?.[it.photoPath] : undefined);

  const save = useMutation({
    mutationFn: async () => {
      const description = serializeBoard(doc);
      if (deckId) {
        const { error } = await supabase.from("tactical_decks").update({ title, description }).eq("id", deckId);
        if (error) throw error;
        return deckId;
      }
      const { data: u } = await supabase.auth.getUser();
      const { data, error } = await supabase.from("tactical_decks").insert({ title, description, created_by: u.user!.id, is_shared: true }).select("id").single();
      if (error) throw error;
      return data.id as string;
    },
    onSuccess: (id) => { setDeckId(id); qc.invalidateQueries({ queryKey: ["tactics-board"] }); toast.success("Board saved"); },
    onError: (e: Error) => toast.error(`Could not save: ${e.message}`),
  });
  const openDeck = (id: string) => {
    const d = decks.data?.find((x) => x.id === id);
    const parsed = parseBoard(d?.description);
    if (!d || !parsed) return;
    stop(); setDoc(parsed); setDeckId(d.id); setTitle(d.title); setStage(0); setSel(null); resetCam();
  };

  // ---------- export ----------
  const exportPng = async () => {
    const svg = svgRef.current!;
    const c = document.createElement("canvas");
    c.width = 1920; c.height = Math.round((1920 * frame.h) / frame.w);
    await svgToCanvas(svg, c);
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `${title || "tactics-board"}-stage-${stage + 1}.png`;
    a.click();
  };
  const exportVideo = async () => {
    if (duration === 0) return toast.info("Add a second stage to export an animation");
    if (typeof VideoEncoder === "undefined") return toast.error("This browser cannot export video. Try Chrome or Edge.");
    setRecording(true); setPlaying(false); setSel(null); trailRef.current = []; setIntro({});
    const tid = toast.loading("Rendering video… 0%");
    try {
      const { canEncodeVideo, BufferTarget, Output, Mp4OutputFormat, WebMOutputFormat, CanvasSource } = await import("@/lib/tactics-board/video-encoder");
      const c = document.createElement("canvas");
      // Full HD 16:9 so the file fills TVs and projectors edge to edge
      c.width = 1920; c.height = 1080;
      await embeddedFontCss();
      const useMp4 = await canEncodeVideo("avc", { width: c.width, height: c.height, bitrate: 12_000_000 });
      const ext = useMp4 ? "mp4" : "webm";
      const target = new BufferTarget();
      const output = new Output({ format: useMp4 ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat(), target });
      const src = new CanvasSource(c, { codec: useMp4 ? "avc" : "vp9", bitrate: 12_000_000 });
      const fps = 60;
      output.addVideoTrack(src, { frameRate: fps });
      await output.start();
      const playSpeed = speed > 0 ? speed : 1;
      // every frame gets an exact timestamp, so the file plays at the same speed as the app
      const frames = Math.ceil((duration / playSpeed + 0.8) * fps);
      for (let f = 0; f <= frames; f++) {
        flushSync(() => setTime(Math.min(duration, (f / fps) * playSpeed)));
        await svgToCanvas(svgRef.current!, c, true);
        await src.add(f / fps, 1 / fps);
        if (f % 20 === 0) toast.loading(`Rendering video… ${Math.round((f / frames) * 100)}%`, { id: tid });
      }
      await output.finalize();
      const buf = target.buffer;
      if (!buf) throw new Error("No video frames were recorded");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([buf], { type: `video/${ext}` }));
      a.download = `${(title || "tactics-board").replace(/[^\w\- ]+/g, "")}-${playSpeed}x.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      toast.success(`Video downloaded (${ext.toUpperCase()})`, { id: tid });
    } catch (e) {
      toast.error(`Video export failed: ${(e as Error).message}`, { id: tid });
    } finally {
      setRecording(false); setTime(null); trailRef.current = [];
    }
  };

  // keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (e.defaultPrevented || target?.closest("input, textarea, select, [contenteditable=true], [role=menu], [role=dialog]")) return;
      if (e.key.toLowerCase() === "l" && !e.ctrlKey && !e.metaKey) { setLaser((v) => !v); return; }
      if (e.key === "Escape") {
        setMulti([]); setSel(null); setTool("select"); setBoxMode(false); setMarkDraft([]);
        drag.current = null; quietRef.current = false; setDraftArrow(null); setDragFrom(null);
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && (sel || multi.length)) { e.preventDefault(); removeSel(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") { e.preventDefault(); copySel(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v") { e.preventDefault(); pasteClip(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") { e.preventDefault(); copySel(); pasteClip(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") { e.preventDefault(); selectAll(); }
      if (multi.length && e.key.startsWith("Arrow")) { e.preventDefault(); const st = e.shiftKey ? 2 : 0.5; moveMany(multi, e.key === "ArrowRight" ? st : e.key === "ArrowLeft" ? -st : 0, e.key === "ArrowDown" ? st : e.key === "ArrowUp" ? -st : 0); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); return; }
      if (e.key === " " && !target?.closest("button, [role=button], [role=slider], [role=combobox]")) { e.preventDefault(); playing ? setPlaying(false) : play(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const teamVars = {
    ...Object.fromEntries(Object.entries(doc.teamColors ?? {}).flatMap(([t, c]) => c ? (t === "gk" ? [["--board-gk", c]] : [[`--board-${t}`, c], [`--board-${t}-hi`, lighten(c)]]) : [])),
    ...Object.fromEntries((["home", "away", "gk"] as const).map((t) => [`--board-${t}-num`, doc.teamColors?.[t] ? contrastInk(doc.teamColors[t]!) : "var(--board-ink)"])),
  } as React.CSSProperties;
  const selItem = sel?.type === "item" ? doc.items.find((i) => i.id === sel.id) : undefined;
  const selArrow = sel?.type === "arrow" ? cur.arrows.find((a) => a.id === sel.id) : undefined;
  const patchItem = (p: Partial<BoardItem>) => update((d) => { const it = d.items.find((i) => i.id === sel!.id); if (it) Object.assign(it, p); return d; });
  const patchArrow = (p: { bend?: number; label?: string; color?: string; lofted?: boolean; shape?: ZoneShape; fill?: ZoneFill; to?: Pt; dim?: number }) => update((d) => {
    const a = d.stages[stage].arrows.find((x) => x.id === sel!.id);
    if (!a) return d;
    // the hidden path copy in the next stage drives the movement: keep its curve/height in sync
    const twin = d.stages[stage + 1]?.arrows.find((x) => x.label === "__path" && x.kind === a.kind && Math.hypot(x.from.x - a.from.x, x.from.y - a.from.y) < 0.6 && Math.hypot(x.to.x - a.to.x, x.to.y - a.to.y) < 0.6);
    // zones, areas, distances and lines: the edit carries into later stages too
    editArrowForward(d, stage, a.id, p);
    if (twin) { if (p.bend !== undefined) twin.bend = p.bend; if (p.lofted !== undefined) twin.lofted = p.lofted; }
    return d;
  });

  // draw order: equipment, arrows, players, ball, text
  const order: Record<ItemKind, number> = { goal: 0, bigGoal: 0, cone: 1, pole: 2, hurdle: 2, mannequin: 3, player: 4, ball: 5, text: 6 };
  const items = [...doc.items].sort((a, b) => order[a.kind] - order[b.kind]);

  return (
    <div ref={rootRef} className={cn("grid gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]", isFull && "h-screen overflow-auto bg-background p-3")}>
      <div className="flex min-w-0 flex-col gap-3">
        {/* toolbar */}
        <div role="toolbar" aria-label="Board tools" className={cn("flex min-w-0 flex-wrap items-center gap-1 rounded-lg border border-border/60 bg-card p-1.5 transition-opacity sm:flex-nowrap sm:overflow-x-auto", isFull && "sticky top-0 z-30")}>
          <ToolbarSection>
            <Button size="icon" variant={tool === "select" ? "default" : "ghost"} className="h-9 w-9" title="Select / move" aria-label="Select / move" aria-pressed={tool === "select"} onClick={() => { setTool("select"); setMarkDraft([]); }}><MousePointer2 className="h-4 w-4" /></Button>
            {TOOL_GROUPS.map(({ label, icon: Icon, tools }) => {
              const entries = TOOLS.filter((entry) => tools.includes(entry.tool));
              const shown = tool === "marking" && (markStyle === "overload" || markStyle === "man") ? markStyle : tool;
              const active = entries.find((entry) => entry.tool === shown);
              return <ToolMenu key={label} label={label} icon={active?.icon ?? Icon} active={active?.label} entries={entries} container={isFull ? rootRef.current : null} onSelect={(t) => {
                if (t === "overload" || t === "man") { setTool("marking"); setMarkStyle(t); setMarkDraft([]); return; }
                if (t === "marking") { if (markStyle === "overload" || markStyle === "man") { setMarkStyle("line"); setMarkDraft([]); } setTool("marking"); return; }
                setTool(t as Tool); setMarkDraft([]);
              }} />;
            })}
          </ToolbarSection>
          <div className="mx-1 h-6 w-px shrink-0 bg-border" />
          <ToolbarSection>
          <Button size="icon" variant="ghost" className="h-9 w-9" title="Delete selected" aria-label="Delete selected" onClick={removeSel} disabled={(!sel && !multi.length) || animating || recording}><Trash2 className="h-4 w-4" /></Button>
          <Button size="icon" variant="ghost" className="h-9 w-9" title="Undo (Ctrl+Z)" aria-label="Undo" onClick={undo} disabled={!pastRef.current.length || animating}><Undo2 className="h-4 w-4" /></Button>
          <Button size="icon" variant="ghost" className="h-9 w-9" title="Redo (Ctrl+Shift+Z)" aria-label="Redo" onClick={redo} disabled={!futureRef.current.length || animating}><Redo2 className="h-4 w-4" /></Button>
          <Button size="icon" variant={snapOn ? "secondary" : "ghost"} className="h-9 w-9" title="Smart alignment guides (hold Alt to move freely)" aria-label="Smart alignment guides" aria-pressed={snapOn} onClick={() => setSnapOn((v) => !v)}><Magnet className="h-4 w-4" /></Button>
          <Button size="icon" variant={laser ? "secondary" : "ghost"} className="h-9 w-9" title="Laser pointer – draw to explain, it fades by itself (L)" aria-label="Laser pointer" aria-pressed={laser} onClick={() => setLaser((v) => !v)} disabled={recording}><Highlighter className="h-4 w-4" /></Button>
          <Button size="icon" variant={ghosts ? "secondary" : "ghost"} className="h-9 w-9" title="Ghost players – show where a player left from during playback" aria-label="Ghost players" aria-pressed={ghosts} onClick={() => setGhosts((v) => !v)}><Footprints className="h-4 w-4" /></Button>
          <VideoCompanionButton v={companion} />
          <Popover>
            <PopoverTrigger asChild><Button size="icon" variant="ghost" className="h-9 w-9" title="Highlight pitch lines" aria-label="Highlight pitch lines"><Sparkles className="h-4 w-4" /></Button></PopoverTrigger>
            <PopoverContent className="w-56 space-y-1.5 p-3">
              <p className="text-xs font-medium">Offside line in stage {stage + 1}</p>
              <Select value={doc.stages[stage]?.offside ?? "off"} onValueChange={(v) => update((d) => { const st = d.stages[stage]; if (st) st.offside = v === "off" ? undefined : (v as "right" | "left"); return d; })}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="off">Off</SelectItem>
                  <SelectItem value="right">Our attack (vs. opponents)</SelectItem>
                  <SelectItem value="left">Their attack (vs. our line)</SelectItem>
                </SelectContent>
              </Select>
              <p className="pt-1 text-xs font-medium">Glowing lines in stage {stage + 1}</p>
              {PITCH_LINES.map((l) => (
                <label key={l.id} className="flex items-center justify-between text-xs">{l.label}
                  <Switch checked={(doc.stages[stage]?.glowLines ?? []).includes(l.id)} onCheckedChange={() => update((d) => toggleGlowLine(d, stage, l.id))} />
                </label>
              ))}
            </PopoverContent>
          </Popover>
          </ToolbarSection>
          <div className="ml-auto flex shrink-0 items-center gap-0.5">
            <Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Zoom out" onClick={() => zoomAt(centre, cam.k / 1.25)}><ZoomOut className="h-4 w-4" /></Button>
            <span className="w-11 text-center text-xs tabular-nums text-muted-foreground">{Math.round(cam.k * 100)}%</span>
            <Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Zoom in" onClick={() => zoomAt(centre, cam.k * 1.25)}><ZoomIn className="h-4 w-4" /></Button>
            <Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Reset camera" title="Reset camera" onClick={resetCam}><Maximize className="h-4 w-4" /></Button>
            <div role="group" aria-label="Pitch view" className="ml-1 flex shrink-0 rounded-md border border-border/60 p-0.5">
              {(["2d", "broadcast"] as const).map((m) => (
                <button key={m} type="button" aria-pressed={viewMode === m} onClick={() => setViewMode(m)} className={cn("rounded px-2 py-1 text-xs font-medium", viewMode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>{m === "2d" ? "2D" : "Broadcast"}</button>
              ))}
            </div>
            <Button size="icon" variant="ghost" className="h-9 w-9" title={isFull ? "Exit full screen" : "Full screen"} aria-label="Full screen" onClick={toggleFull}>{isFull ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}</Button>
          </div>
        </div>

        {/* pitch */}
        <div className={companion.url && companion.mode === "split" ? "grid items-stretch gap-3 lg:grid-cols-2" : undefined}>
        <div className={cn("relative overflow-hidden rounded-xl border border-border/60 bg-[var(--board-night-b)]", `board-theme-${doc.theme ?? "night"}`)} style={{ perspective: `${BROADCAST_PERSPECTIVE}px`, perspectiveOrigin: "50% 50%" }}>
          <svg
            ref={svgRef}
            viewBox={`${frame.x} ${frame.y} ${frame.w} ${frame.h}`}
            className="mx-auto block touch-none select-none"
            style={{
              ...teamVars,
              aspectRatio: `${frame.w} / ${frame.h}`,
              maxHeight: tall ? "84vh" : "72vh",
              width: `min(100%, calc(${tall ? 84 : 72}vh * ${frame.w / frame.h}))`,
              cursor: tool === "select" ? "grab" : "crosshair",
              transform: broadcast ? `rotateX(${BROADCAST_TILT_DEG}deg)` : undefined,
              transition: "transform 500ms ease",
              // zoomed pitch spills into the frame margins instead of being cut at the svg edge
              overflow: cam.k > 1 && !animating ? "visible" : undefined,
            }}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerLeave={onUp}
            role="img"
            aria-label="Tactics board"
          >
            <BoardDefs />
            <defs>
              <radialGradient id="cam-vignette" cx="50%" cy="50%" r="75%"><stop offset="55%" stopColor="#000" stopOpacity={0} /><stop offset="100%" stopColor="#000" stopOpacity={0.55} /></radialGradient>
              <linearGradient id="iso-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#000" stopOpacity={0.55} /><stop offset="100%" stopColor="#000" stopOpacity={0} /></linearGradient>
            </defs>
            <g transform={view3d ? `translate(0 ${vb.y + vb.h * 0.56}) scale(1 ${ISO_TILT}) translate(0 ${-(vb.y + vb.h / 2)})` : undefined} style={{ transition: "transform 500ms" }}>
            <g transform={camTransform}>
              <g ref={worldRef} transform={rotated ? ROTATE_MATRIX : undefined}>
              <g onPointerDown={onBgDown}><Grass mode={doc.pitch} /></g>
              <g pointerEvents="none">
                {(doc.stages[shownStage]?.glowLines ?? []).map((id) => {
                  const L = PITCH_LINES.find((l) => l.id === id);
                  if (!L) return null;
                  return <g key={id} fill="none" strokeLinecap="round" className="board-line-glow">
                    <path d={L.d} stroke="var(--board-pass)" strokeWidth={2.4} opacity={0.18} />
                    <path d={L.d} stroke="var(--board-pass)" strokeWidth={1.1} opacity={0.45} />
                    <path d={L.d} stroke="var(--board-ink)" strokeWidth={0.35} pathLength={1} className="board-line-trace" />
                  </g>;
                })}
                {Object.entries(doc.stages[shownStage]?.scans ?? {}).map(([id, ang]) => {
                  const p = livePos(id);
                  if (!p) return null;
                  const gid = `sc-${id}`;
                  return <g key={`scan-${id}`} className="board-shadow-in">
                    <defs>
                      <radialGradient id={gid} gradientUnits="userSpaceOnUse" cx={p.x} cy={p.y} r={14}>
                        <stop offset="0" stopColor="var(--board-pass)" stopOpacity={0.45} />
                        <stop offset="1" stopColor="var(--board-pass)" stopOpacity={0} />
                      </radialGradient>
                    </defs>
                    <path d={scanConePath(p, ang)} fill={`url(#${gid})`} stroke="var(--board-pass)" strokeWidth={0.12} strokeOpacity={0.5} />
                  </g>;
                })}
                {(doc.stages[shownStage]?.waves ?? []).map((id) => {
                  const p = livePos(id);
                  if (!p) return null;
                  return <g key={`wave-${id}`} fill="none" stroke="var(--board-pass)">
                    {[0, 0.6, 1.2].map((delay) => (
                      <circle key={delay} cx={p.x} cy={p.y} r={1.5} strokeWidth={0.35} opacity={0}>
                        <animate attributeName="r" values="1.5;7" dur="1.8s" begin={`${delay}s`} repeatCount="indefinite" />
                        <animate attributeName="opacity" values="0.9;0" dur="1.8s" begin={`${delay}s`} repeatCount="indefinite" />
                        <animate attributeName="stroke-width" values="0.5;0.08" dur="1.8s" begin={`${delay}s`} repeatCount="indefinite" />
                      </circle>
                    ))}
                  </g>;
                })}
                {(() => {
                  const ids = doc.stages[shownStage]?.shadows ?? [];
                  const ballIt = doc.items.find((it) => it.kind === "ball");
                  const bp = ballIt ? livePos(ballIt.id) : null;
                  if (!ids.length || !bp) return null;
                  return ids.map((id) => {
                    const p = livePos(id);
                    const c = p ? coverShadow(bp, p) : null;
                    if (!c) return null;
                    const gid = `cs-${id}`;
                    return <g key={id} className="board-shadow-in">
                      <defs>
                        <radialGradient id={gid} gradientUnits="userSpaceOnUse" cx={c.apex.x} cy={c.apex.y} r={18}>
                          <stop offset="0" stopColor="var(--board-shadow)" stopOpacity={0.8} />
                          <stop offset="1" stopColor="var(--board-shadow)" stopOpacity={0} />
                        </radialGradient>
                      </defs>
                      <path d={`M${c.apex.x} ${c.apex.y} L${c.left.x} ${c.left.y} A18 18 0 0 1 ${c.right.x} ${c.right.y} Z`} fill={`url(#${gid})`} />
                      <g stroke="var(--board-ink)" strokeWidth={0.15} strokeDasharray="0.6 0.6" opacity={0.45}>
                        <line x1={c.apex.x} y1={c.apex.y} x2={c.left.x} y2={c.left.y} />
                        <line x1={c.apex.x} y1={c.apex.y} x2={c.right.x} y2={c.right.y} />
                      </g>
                    </g>;
                  });
                })()}
                {(() => {
                  const side = doc.stages[shownStage]?.offside;
                  if (!side) return null;
                  const o = offsideState(doc.items, livePos, side);
                  if (!o) return null;
                  const gx = side === "right" ? PITCH_W : 0;
                  return <g>
                    <rect x={Math.min(o.x, gx)} y={0} width={Math.abs(gx - o.x)} height={PITCH_H} fill="var(--destructive)" opacity={0.1} />
                    <line x1={o.x} y1={0} x2={o.x} y2={PITCH_H} stroke="var(--destructive)" strokeWidth={1.2} opacity={0.3} />
                    <line x1={o.x} y1={0} x2={o.x} y2={PITCH_H} stroke="var(--destructive)" strokeWidth={0.3} />
                    <g transform={`translate(${o.x} 2.2)${rotated ? " rotate(90)" : ""}`}>
                      <rect x={-4.6} y={-1} width={9.2} height={2} rx={1} fill="var(--destructive)" opacity={0.92} />
                      <text textAnchor="middle" dominantBaseline="central" fontSize={1.15} fontWeight={800} fill="var(--destructive-foreground)">OFFSIDE LINE</text>
                    </g>
                    {o.offside.map((id) => { const p = livePos(id); return p ? <circle key={id} cx={p.x} cy={p.y} r={2.3} fill="none" stroke="var(--destructive)" strokeWidth={0.4} className="board-line-glow" /> : null; })}
                  </g>;
                })()}
              </g>
              {visibleArrows.filter((a) => a.label !== "__path").map((a) => (
                <ArrowShape key={a.id} a={a} clock={animating ? time! : undefined} dims={resizing === a.id} rotated={rotated} selected={sel?.id === a.id && !animating} reveal={animating ? revealAt(arrowFirstStage(doc, shownStage, a), time!) : introReveal(a.id)} onPointerDown={animating ? undefined : (e) => { e.stopPropagation(); setSel({ type: "arrow", id: a.id }); if (tool === "select" && (a.kind === "zone" || a.kind === "area" || a.kind === "light")) { snapshot(); quietRef.current = true; drag.current = { mode: "areaMove", id: a.id, last: toWorld(e) }; } }} />
              ))}
              {!animating && sel?.type === "arrow" && (() => {
                const a = visibleArrows.find((x) => x.id === sel.id);
                if (!a || (a.kind !== "zone" && a.kind !== "area")) return null;
                const x0 = Math.min(a.from.x, a.to.x), x1 = Math.max(a.from.x, a.to.x), y0 = Math.min(a.from.y, a.to.y), y1 = Math.max(a.from.y, a.to.y);
                return [[x0, y0, x1, y1], [x1, y0, x0, y1], [x0, y1, x1, y0], [x1, y1, x0, y0]].map(([hx, hy, fx, fy], i) => (
                  <circle key={i} cx={hx} cy={hy} r={0.9} fill="var(--board-ink)" stroke="var(--board-pass)" strokeWidth={0.3} style={{ cursor: "nwse-resize" }} aria-label="Resize area"
                    onPointerDown={(e) => { e.stopPropagation(); snapshot(); quietRef.current = true; setResizing(a.id); drag.current = { mode: "resize", id: a.id, fx, fy }; (e.target as Element).setPointerCapture?.(e.pointerId); }} />
                ));
              })()}
              {(doc.markings ?? []).filter((m) => markingVisibleAt(m, shownStage)).map((m) => (
                <FormationMarkingShape key={m.id} reveal={animating ? markingRevealAt(m, time!, doc.stages.length) : introReveal(m.id)} points={markingPoints(doc, m, stage, animating ? time! : undefined)} style={m.style} color={m.color} selected={sel?.id === m.id} rotated={rotated} badge={m.style === "overload" && m.showCount !== false ? overloadLabel(doc, m) : undefined}
                  onPointerDown={animating ? undefined : (e) => { e.stopPropagation(); setSel({ type: "marking", id: m.id }); }} />
              ))}
              {markDraft.length > 0 && <FormationMarkingShape points={markDraft.map((id) => cur.positions[id]).filter(Boolean)} style={markStyle} color={markColor} rotated={rotated} badge={markStyle === "overload" ? overloadLabel(doc, { id: "draft", itemIds: markDraft, style: "overload" }) : undefined} selected />}
              {box && <rect x={Math.min(box.a.x, box.b.x)} y={Math.min(box.a.y, box.b.y)} width={Math.abs(box.b.x - box.a.x)} height={Math.abs(box.b.y - box.a.y)} fill="var(--board-pass)" fillOpacity={0.12} stroke="var(--board-pass)" strokeWidth={0.25} strokeDasharray="1 0.6" pointerEvents="none" />}
              {!animating && stage > 0 && items.filter((it) => it.kind === "player" || it.kind === "ball").map((it) => {
                const a = doc.stages[stage - 1].positions[it.id], b = cur.positions[it.id];
                if (!a || !b || Math.hypot(b.x - a.x, b.y - a.y) < 0.5) return null;
                const bend = doc.stages[stage - 1].moves?.[it.id]?.bend ?? 0;
                const c = controlPoint(a, b, bend);
                return <g key={`ghost-${it.id}`} pointerEvents="none" opacity={0.35}>
                  <path d={`M${a.x} ${a.y} Q${c.x} ${c.y} ${b.x} ${b.y}`} fill="none" stroke="var(--board-ink)" strokeWidth={0.22} strokeDasharray="0.5 0.7" />
                  <circle cx={a.x} cy={a.y} r={it.kind === "ball" ? 0.7 : 1.6} fill="none" stroke="var(--board-ink)" strokeWidth={0.2} strokeDasharray="0.4 0.4" />
                </g>;
              })}
              {animating && ghosts && (() => {
                // playback ghost: a faded copy stays where the player started this phase,
                // tied to his destination, so the space he vacated is obvious
                const i = shownStage, from = doc.stages[i], to = doc.stages[i + 1];
                if (!from || !to) return null;
                const local = Math.min(1, Math.max(0, time! / STAGE_SECONDS - i));
                const fade = local < 0.15 ? local / 0.15 : 1;
                return items.filter((it) => it.kind === "player").map((it) => {
                  const a = from.positions[it.id], b = to.positions[it.id];
                  if (!a || !b || Math.hypot(b.x - a.x, b.y - a.y) < 2) return null;
                  const c = controlPoint(a, b, from.moves?.[it.id]?.bend ?? 0);
                  const col = it.team === "away" ? "var(--board-away)" : "var(--board-home)";
                  return <g key={`pghost-${it.id}`} pointerEvents="none" opacity={0.55 * fade}>
                    <path d={`M${a.x} ${a.y} Q${c.x} ${c.y} ${b.x} ${b.y}`} fill="none" stroke={col} strokeWidth={0.25} strokeDasharray="0.6 0.6" />
                    <circle cx={a.x} cy={a.y} r={1.7} fill={col} fillOpacity={0.22} stroke={col} strokeWidth={0.22} strokeDasharray="0.45 0.35" />
                  </g>;
                });
              })()}
              {dragFrom && !animating && (() => {
                const a = dragFrom.p, b = cur.positions[dragFrom.id];
                if (!b) return null;
                const len = Math.hypot(b.x - a.x, b.y - a.y);
                if (len < 0.8) return null;
                const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
                const r = 2.2, tx = b.x - ux * r, ty = b.y - uy * r;
                const h = 1.1, w = 0.7;
                return <g pointerEvents="none">
                  <line x1={a.x} y1={a.y} x2={tx} y2={ty} stroke="var(--board-pass)" strokeWidth={0.3} strokeDasharray="0.8 0.6" strokeLinecap="round" />
                  <path d={`M${tx} ${ty} L${tx - ux * h - uy * w} ${ty - uy * h + ux * w} L${tx - ux * h + uy * w} ${ty - uy * h - ux * w} Z`} fill="var(--board-pass)" />
                  <circle cx={a.x} cy={a.y} r={0.45} fill="var(--board-pass)" />
                </g>;
              })()}
              {selItem && !animating && (selItem.kind === "player" || selItem.kind === "ball") && (() => {
                const seg = moveSeg(selItem.id);
                if (!seg.a || !seg.b) return null;
                const a = seg.a, b = seg.b;
                const bend = doc.stages[seg.from].moves?.[selItem.id]?.bend ?? 0;
                const c = controlPoint(a, b, bend);
                const hx = (a.x + 2 * c.x + b.x) / 4, hy = (a.y + 2 * c.y + b.y) / 4;
                return <g>
                  <path d={`M${a.x} ${a.y} Q${c.x} ${c.y} ${b.x} ${b.y}`} fill="none" stroke="var(--board-pass)" strokeWidth={0.3} strokeDasharray="0.8 0.6" opacity={0.85} pointerEvents="none" />
                  <circle cx={hx} cy={hy} r={1.1} fill="var(--board-pass)" fillOpacity={0.9} stroke="var(--board-ink)" strokeWidth={0.2} style={{ cursor: "grab" }}
                    aria-label="Drag to curve the move"
                    onPointerDown={(e) => { e.stopPropagation(); snapshot(); quietRef.current = true; drag.current = { mode: "bend", id: selItem.id, from: seg.from }; (e.target as Element).setPointerCapture?.(e.pointerId); }} />
                </g>;
              })()}
              {guides && <g pointerEvents="none" stroke="var(--board-pass)" strokeWidth={0.18} strokeDasharray="0.9 0.6" opacity={0.95}>
                {guides.gx !== undefined && <line x1={guides.gx} y1={-3} x2={guides.gx} y2={71} />}
                {guides.gy !== undefined && <line x1={-3} y1={guides.gy} x2={108} y2={guides.gy} />}
              </g>}
              {draftArrow && <ArrowShape dims a={{ id: "draft", kind: draftArrow.kind, from: draftArrow.from, to: draftArrow.to, bend: draftArrow.kind === "run" ? 0.22 : 0 }} />}
              {items.filter((it) => it.kind === "text" && it.targetId && textStyleOf(it) === "card").map((it) => {
                const a = livePos(it.id), b = livePos(it.targetId!);
                if (!a || !b) return null;
                const col = it.color && it.color.startsWith("#") ? it.color : "#facc15";
                const r = animating ? revealAt(itemFirstStage(doc, it.id), time!) : introReveal(it.id);
                const e = Math.min(1, r * 1.4);
                const ex = a.x + (b.x - a.x) * e, ey = a.y + (b.y - a.y) * e;
                const ring = 1.6 * (doc.playerScale ?? 1);
                return (
                  <g key={`tether-${it.id}`} pointerEvents="none">
                    <line x1={a.x} y1={a.y} x2={ex} y2={ey} stroke={col} strokeWidth={0.3} strokeDasharray="0.05 0.7" strokeLinecap="round" opacity={0.9} />
                    {e >= 1 && <g opacity={Math.min(1, (r * 1.4 - 1) * 3 + 0.4)}>
                      <circle cx={b.x} cy={b.y + 0.6} r={ring * 1.5} fill="none" stroke={col} strokeWidth={0.18} strokeDasharray="0.6 0.5" />
                      <circle cx={b.x} cy={b.y + 0.6} r={ring} fill={col} fillOpacity={0.18} stroke={col} strokeWidth={0.25} />
                    </g>}
                  </g>
                );
              })}
              {(() => { const goalAt = items.filter((g) => g.kind === "goal" || g.kind === "bigGoal").flatMap((g) => { const at = livePos(g.id); return at ? [{ kind: g.kind, at }] : []; }); return items.map((it) => {
                const p = livePos(it.id);
                if (!p) return null;
                const mv = animating && (it.kind === "player" || it.kind === "ball") ? velocityAt(doc, it.id, time!) ?? undefined : undefined;
                return (
                  <g key={it.id} onPointerDown={(e) => onItemDown(e, it.id)} style={{ cursor: tool === "select" ? "move" : undefined }}>
                    <ItemShape item={it} p={p} style={doc.style} lift={it.kind === "ball" ? lift : 0} trail={it.kind === "ball" && animating ? trailRef.current : undefined} selected={sel?.id === it.id || markDraft.includes(it.id) || multi.includes(it.id)} spot={isSpotlit(doc, shownStage, it.id)} pulse={isPulsed(doc, shownStage, it.id)} clock={animating ? time! : undefined} motion={mv} facing={it.kind === "player" ? facing(it.id, mv) : undefined} photo={photoOf(it)} reveal={it.kind !== "text" ? 1 : animating ? revealAt(itemFirstStage(doc, it.id), time!) : introReveal(it.id)} rotated={rotated} labelMode={doc.labelMode} stand={broadcast} tilt={broadcast ? Math.cos((BROADCAST_TILT_DEG * Math.PI) / 180) : 1} inNet={it.kind === "ball" && ballInNet(p, goalAt)} photos={it.roster ? photos.data : undefined} playerScale={doc.playerScale ?? 1} ballScale={doc.ballScale ?? 1} />
                  </g>
                );
              }); })()}
              <SpotlightLayer lights={visibleArrows.filter((a) => a.kind === "light")} />
              </g>
            </g>
            </g>
            {view3d && <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h * 0.25} fill="url(#iso-sky)" pointerEvents="none" />}
            {animating && (effCam.k > 1.03 || effCam.yaw !== 0) && <rect x={frame.x} y={frame.y} width={frame.w} height={frame.h} fill="url(#cam-vignette)" opacity={effCam.yaw ? 0.8 : Math.min(1, (effCam.k - 1) * 2.5)} pointerEvents="none" />}
            {items.filter((it) => isSpotlit(doc, shownStage, it.id)).map((it) => {
              const p = livePos(it.id);
              if (!p) return null;
              const d = toDisplay(p, rotated);
              const q = applyView(effCam, frame, d);
              return <CeilingBeam key={`beam-${it.id}`} x={q.x} y={q.y} top={frame.y} k={effCam.k} />;
            })}
            {laser && !recording && <LaserLayer svgRef={svgRef} x={vb.x} y={vb.y} w={vb.w} h={vb.h} />}
          </svg>
          {!hudMin && selItem && !animating && (selItem.kind === "player" || selItem.kind === "ball") && (() => {
            const seg = moveSeg(selItem.id);
            const mv = doc.stages[seg.from].moves?.[selItem.id] ?? { bend: 0 };
            const setMove = (m: Partial<{ bend: number; lofted: boolean }>) => update((d) => { const st = d.stages[seg.from]; st.moves = { ...st.moves, [selItem.id]: { ...(st.moves?.[selItem.id] ?? { bend: 0 }), ...m } }; return d; });
            const hasNext = !!seg.a || stage > 0;
            return (
              <div {...hudProps("Next move")}>{hudHandle}
                <span className="px-1 text-xs font-semibold text-muted-foreground">{seg.a ? (seg.from < stage ? "Move into this stage" : "Next move") : "Move style"}</span>
                {([["Straight", 0], ["↶ Curve left", -0.3], ["Curve right ↷", 0.3]] as const).map(([l, v]) => <Button key={l} size="sm" className="h-7 text-xs" variant={Math.abs(mv.bend - v) < 0.01 ? "default" : "ghost"} onClick={() => setMove({ bend: v })}>{l}</Button>)}
                <div className="w-20 px-1"><Slider value={[mv.bend]} min={-0.6} max={0.6} step={0.02} onValueChange={([v]) => setMove({ bend: v })} aria-label="Move curve" /></div>
                {selItem.kind === "ball" && <>
                  <div className="mx-0.5 h-5 w-px bg-border" />
                  <Button size="sm" className="h-7 text-xs" variant={!mv.lofted ? "default" : "ghost"} onClick={() => setMove({ lofted: false })}>Ground</Button>
                  <Button size="sm" className="h-7 text-xs" variant={mv.lofted ? "default" : "ghost"} onClick={() => setMove({ lofted: true })}>High ball</Button>
                </>}
                {!hasNext && <span className="px-1 text-[11px] text-muted-foreground">Pick a curve, then drag him</span>}{hudMinBtn}
              </div>
            );
          })()}
          {!hudMin && selArrow && !animating && (selArrow.kind === "run" || selArrow.kind === "pass" || selArrow.kind === "dribble") && (
            <div {...hudProps("Arrow options")}>{hudHandle}
              {selArrow.kind === "pass" && <>
                <Button size="sm" className="h-7 text-xs" variant={!selArrow.lofted ? "default" : "ghost"} onClick={() => patchArrow({ lofted: false })}>Ground pass</Button>
                <Button size="sm" className="h-7 text-xs" variant={selArrow.lofted ? "default" : "ghost"} onClick={() => patchArrow({ lofted: true })}>High long ball</Button>
                <div className="mx-0.5 h-5 w-px bg-border" />
              </>}
              {([["↶ Left", -0.3], ["Straight", 0], ["Right ↷", 0.3]] as const).map(([l, v]) => <Button key={l} size="sm" className="h-7 text-xs" variant={Math.abs(selArrow.bend - v) < 0.01 ? "default" : "ghost"} onClick={() => patchArrow({ bend: v })}>{l}</Button>)}
              <div className="w-24 px-1"><Slider value={[selArrow.bend]} min={-0.6} max={0.6} step={0.02} onValueChange={([v]) => patchArrow({ bend: v })} aria-label="Curve amount" /></div>{hudMinBtn}
            </div>
          )}
          {hudMin && !animating && ((selItem && (selItem.kind === "player" || selItem.kind === "ball")) || (selArrow && ["run", "pass", "dribble"].includes(selArrow.kind))) && <button type="button" onClick={() => setHudMin(false)} className="absolute right-2 top-2 z-10 rounded-md border border-border bg-card/70 px-2 py-1 text-xs font-semibold shadow backdrop-blur-sm">Move options</button>}
          {view3d && <p className="pointer-events-none absolute bottom-2 left-3 text-xs text-[var(--board-ink)] opacity-70">3D broadcast view — fully editable</p>}
          {recording && <p className="absolute right-3 top-2 rounded bg-destructive px-2 py-0.5 text-xs font-semibold text-destructive-foreground">Recording…</p>}
          <VideoPip v={companion} />
        </div>
        <VideoSplit v={companion} />
        </div>

        {/* timeline */}
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/60 bg-card p-2">
          <Button size="sm" className="gap-1" onClick={playing ? () => setPlaying(false) : play} disabled={recording || duration === 0} title={duration === 0 ? "Add a second stage to animate" : undefined}>
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{playing ? "Pause" : "Play"}
          </Button>
          {animating && <Button size="sm" variant="ghost" onClick={stop}>Edit</Button>}
          <div className="min-w-40 flex-1 px-2">
            <Slider value={[time ?? stage * STAGE_SECONDS]} min={0} max={Math.max(duration, 0.01)} step={0.01}
              onValueChange={([v]) => { setPlaying(false); trailRef.current = []; setTime(v); }} aria-label="Animation time" />
          </div>
          <Select value={String(speed)} onValueChange={(v) => setSpeed(Number(v))}>
            <SelectTrigger className="h-8 w-20" aria-label="Speed"><SelectValue /></SelectTrigger>
            <SelectContent>{[0.5, 1, 1.5, 2, 3].map((s) => <SelectItem key={s} value={String(s)}>{s}x</SelectItem>)}</SelectContent>
          </Select>
          <Button size="icon" variant={loop ? "default" : "ghost"} className="h-8 w-8" aria-label="Loop" aria-pressed={loop} onClick={() => setLoop((l) => !l)}><Repeat className="h-4 w-4" /></Button>
          <Select value={["off","ball","action"].includes(camMode) ? camMode : "action"} onValueChange={(v) => setCamMode(v as CameraMode)}>
            <SelectTrigger className="h-8 w-48" aria-label="Default camera" title="Used by every stage that has no camera of its own"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="off">Default camera: full pitch</SelectItem>
              <SelectItem value="ball">Follow ball</SelectItem>
              <SelectItem value="action">Follow action (smart)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {editDoc.stages.map((st, i) => (
            <div key={i} className="group relative">
              <Button size="sm" variant={!animating && stage === i ? "default" : "outline"} className={cn("h-8", st.skip && "line-through opacity-50", stage === i && !animating && "pr-7")} title={st.skip ? "Skipped in Play and video" : undefined} onContextMenu={(e) => { e.preventDefault(); stop(); update((d) => { d.stages[i]!.skip = !d.stages[i]!.skip; return d; }); }} onClick={() => { stop(); setStage(i); setSel(null); }}>
                Stage {i + 1}{st.camera && <Video className="ml-1 h-3 w-3" aria-label="Has its own camera" />}
              </Button>
              {stage === i && !animating && editDoc.stages.length > 1 && (
                <button type="button" className="absolute right-1.5 top-1/2 -translate-y-1/2 opacity-80 hover:opacity-100" aria-label={st.skip ? `Show stage ${i + 1} in playback` : `Skip stage ${i + 1} in playback`} title={st.skip ? "Show in Play and video" : "Skip in Play and video (right-click works too)"} onClick={(e) => { e.stopPropagation(); stop(); update((d) => { d.stages[i]!.skip = !d.stages[i]!.skip; return d; }); }}>
                  {st.skip ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              )}
            </div>
          ))}
          <Button size="sm" variant="ghost" className="h-8 gap-1" onClick={() => { stop(); addStage(); }}><Plus className="h-4 w-4" />Stage</Button>
          <Button size="sm" variant="ghost" className="h-8 gap-1" onClick={() => { stop(); addStage(); }} title="Duplicate current stage"><Copy className="h-4 w-4" /></Button>
          {doc.stages.length > 1 && <>
            <Button size="sm" variant="ghost" className="h-8" disabled={stage === 0} onClick={() => { stop(); update((d) => moveStage(d, stage, stage - 1)); setStage(stage - 1); }} title="Move this stage earlier" aria-label="Move stage earlier">◀ Earlier</Button>
            <Button size="sm" variant="ghost" className="h-8" disabled={stage === doc.stages.length - 1} onClick={() => { stop(); update((d) => moveStage(d, stage, stage + 1)); setStage(stage + 1); }} title="Move this stage later" aria-label="Move stage later">Later ▶</Button>
          </>}
          {doc.stages.length > 1 && <Button size="sm" variant="ghost" className="h-8 text-destructive" onClick={() => { stop(); deleteStage(); }}>Delete stage</Button>}
          <Select value={stageCam ? (["off","ball","action","custom"].includes(stageCam.mode) ? stageCam.mode : "action") : "default"} onValueChange={(v) => {
            if (v === "default") setStageCam(undefined);
            else if (v === "custom") captureView();
            else setStageCam({ mode: v as CameraMode });
          }}>
            <SelectTrigger className="h-8 w-52" aria-label={`Stage ${stage + 1} camera`}><span className="truncate">Stage {stage + 1} camera: <SelectValue /></span></SelectTrigger>
            <SelectContent>
              <SelectItem value="default">Default</SelectItem>
              <SelectItem value="off">Full pitch</SelectItem>
              <SelectItem value="ball">Follow ball</SelectItem>
              <SelectItem value="action">Follow action (smart)</SelectItem>
              <SelectItem value="custom">Custom framing (current zoom)</SelectItem>
            </SelectContent>
          </Select>
          {stageCam?.mode === "custom" && (
            <Button size="sm" variant="outline" className="h-8 gap-1" onClick={captureView} title="Zoom and pan the board, then save that framing for this stage">
              <Video className="h-4 w-4" />Use current view
            </Button>
          )}
          <Button size="sm" variant={boxMode ? "default" : "outline"} className="h-8" onClick={() => { setTool("select"); setBoxMode((v) => !v); }} title="Drag a box on the pitch to select several items (or hold Shift)">Box select</Button>
          <Button size="sm" variant="outline" className="h-8" onClick={() => { setTool("select"); selectAll(); }} title="Select everything (Ctrl+A)">Select all</Button>
          {multi.length > 0 && <span className="text-xs text-muted-foreground">{multi.length} selected — drag any of them to move together <button type="button" className="underline" onClick={() => setMulti([])}>clear</button> · <button type="button" className="underline" onClick={copySel}>copy</button></span>}
        </div>
      </div>

      {/* side panel */}
      <aside className="flex flex-col gap-4 rounded-xl border border-border/60 bg-card p-4 text-sm lg:sticky lg:top-2 lg:max-h-[calc(100vh-1rem)] lg:overflow-y-auto">
        <div className="space-y-2">
          <Label htmlFor="board-title">Board name</Label>
          <Input id="board-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" className="gap-1" onClick={() => save.mutate()} disabled={save.isPending || !title.trim()}><Save className="h-4 w-4" />Save</Button>
            <Button size="sm" variant="outline" className="gap-1" onClick={() => { stop(); setDoc(emptyBoard()); setDeckId(null); setTitle("New drill"); setStage(0); }}>New</Button>
          </div>
          <Button size="sm" variant="outline" className="w-full gap-1" onClick={() => setLibOpen(true)}><FolderOpen className="h-4 w-4" />Saved boards &amp; folders ({decks.data?.length ?? 0})</Button>
          <BoardsManager open={libOpen} onOpenChange={setLibOpen} decks={decks.data ?? []} currentId={deckId} onOpen={openDeck}
            onDeleted={(id) => { if (id === deckId) setDeckId(null); }}
            onRenamed={(id, t, f) => { if (id === deckId) { setTitle(t); setDoc((d) => ({ ...d, folder: f || undefined })); } }} />
        </div>

        <div className="space-y-2">
          <Label>Pitch</Label>
          <div className="grid grid-cols-3 gap-1">
            {(["full", "half", "drill"] as const).map((m) => (
              <Button key={m} size="sm" variant={doc.pitch === m ? "default" : "outline"} className="capitalize" onClick={() => { update((d) => ({ ...d, pitch: m })); resetCam(); }}>{m}</Button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1">
            {(["horizontal", "vertical"] as Orientation[]).map((o) => (
              <Button key={o} size="sm" variant={(doc.orientation ?? "horizontal") === o ? "default" : "outline"} className="capitalize" onClick={() => { update((d) => ({ ...d, orientation: o })); resetCam(); }}>{o}</Button>
            ))}
          </div>
          <Label>Pitch colour</Label>
          <div className="grid grid-cols-4 gap-1">
            {([["emerald", "Grass"], ["night", "Night"], ["blueprint", "Blue"], ["chalk", "Chalk"], ["noir", "Noir"]] as [PitchTheme, string][]).map(([t, l]) => (
              <button key={t} type="button" onClick={() => update((d) => ({ ...d, theme: t }))} aria-pressed={(doc.theme ?? "night") === t}
                className={cn(`board-theme-${t}`, "flex h-9 items-end justify-center rounded-md border-2 bg-[var(--board-night-a)] pb-0.5 text-[10px] font-semibold text-[var(--board-ink)]", (doc.theme ?? "night") === t ? "border-primary" : "border-transparent")}>{l}</button>
            ))}
          </div>
          <Label>Kit colours</Label>
          <div className="grid grid-cols-3 gap-1">
            {([["home", "Ours"], ["away", "Opponent"], ["gk", "GK"]] as [Team, string][]).map(([t, l]) => (
              <ColorPick key={t} label={l} value={doc.teamColors?.[t]} fallback={`var(--board-${t})`} onChange={(c) => update((d) => ({ ...d, teamColors: { ...d.teamColors, [t]: c } }))} />
            ))}
          </div>
          <Label>Players</Label>
          <div className="grid grid-cols-2 gap-1">
            <Button size="sm" variant={doc.style === "token" ? "default" : "outline"} onClick={() => update((d) => ({ ...d, style: "token" }))}>3D tokens</Button>
            <Button size="sm" variant={doc.style === "kit" ? "default" : "outline"} onClick={() => update((d) => ({ ...d, style: "kit" }))}>Kits</Button>
          </div>
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Player size</span><span>{Math.round((doc.playerScale ?? 1) * 100)}%</span></div>
          <Slider aria-label="Player size" min={50} max={150} step={5} value={[Math.round((doc.playerScale ?? 1) * 100)]} onValueChange={([v]) => update((d) => ({ ...d, playerScale: v / 100 }))} />
          <div className="grid grid-cols-3 gap-1">
            {([[0.7, "Small"], [1, "Normal"], [1.25, "Large"]] as [number, string][]).map(([v, l]) => (
              <Button key={l} size="sm" variant={(doc.playerScale ?? 1) === v ? "default" : "outline"} onClick={() => update((d) => ({ ...d, playerScale: v }))}>{l}</Button>
            ))}
          </div>
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Ball size</span><span>{Math.round((doc.ballScale ?? 1) * 100)}%</span></div>
          <Slider aria-label="Ball size" min={50} max={200} step={5} value={[Math.round((doc.ballScale ?? 1) * 100)]} onValueChange={([v]) => update((d) => ({ ...d, ballScale: v / 100 }))} />
          <div className="grid grid-cols-3 gap-1">
            {([[0.7, "Small"], [1, "Normal"], [1.4, "Large"]] as [number, string][]).map(([v, l]) => (
              <Button key={l} size="sm" variant={(doc.ballScale ?? 1) === v ? "default" : "outline"} onClick={() => update((d) => ({ ...d, ballScale: v }))}>{l}</Button>
            ))}
          </div>
          <Select value={doc.labelMode ?? "both"} onValueChange={(v) => update((d) => ({ ...d, labelMode: v as LabelMode }))}>
            <SelectTrigger className="h-9" aria-label="Player labels"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="both">Name + number</SelectItem>
              <SelectItem value="number">Number only</SelectItem>
              <SelectItem value="name">Name only</SelectItem>
              <SelectItem value="photo">Photo only</SelectItem>
              <SelectItem value="photo-name">Photo + name</SelectItem>
              <SelectItem value="none">No labels</SelectItem>
            </SelectContent>
          </Select>
          <Label>Formations</Label>
          <div className="grid grid-cols-2 gap-1">
            <Select value={homeF} onValueChange={setHomeF}>
              <SelectTrigger className="h-9" aria-label="Our formation"><SelectValue /></SelectTrigger>
              <SelectContent>{FORMATION_NAMES.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={awayF} onValueChange={setAwayF}>
              <SelectTrigger className="h-9" aria-label="Opponent formation"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="none">No opponent</SelectItem>{FORMATION_NAMES.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <Button size="sm" variant="outline" className="w-full gap-1" onClick={() => { stop(); setDoc((d) => formationBoard(homeF, awayF === "none" ? null : awayF, { pitch: d.pitch, style: d.style, orientation: d.orientation, theme: d.theme, labelMode: d.labelMode })); setStage(0); setSel(null); }}><LayoutTemplate className="h-4 w-4" />Apply formations</Button>
        </div>

        {tool === "marking" && (
          <div className="space-y-2 rounded-lg border border-primary/50 p-3">
            <Label>{markStyle === "overload" ? "Overload zone" : markStyle === "man" ? "Man-to-man marking" : "Formation marking"}</Label>
            <p className="text-xs text-muted-foreground">{markStyle === "man"
              ? "Click a defender, then the opponent he marks. Add more pairs if you like. The link follows both players and shows the live distance."
              : markStyle === "overload"
              ? "Click our players and the opponents involved. The zone wraps them, follows them in every stage and counts the overload (e.g. 3 v 2)."
              : "Click players in order (e.g. the back four). The line moves with them in every stage."} Selected: {markDraft.length}</p>
            <MarkStylePicker value={markStyle} onChange={setMarkStyle} />
            <ColorPick label="Colour" value={markColor} onChange={setMarkColor} />
            <div className="grid grid-cols-2 gap-1">
              <Button size="sm" onClick={finishMarking}>Done</Button>
              <Button size="sm" variant="ghost" onClick={() => { setMarkDraft([]); setTool("select"); }}>Cancel</Button>
            </div>
          </div>
        )}
        <div className="space-y-2 border-t border-border/60 pt-3">
          <Label>Selection</Label>
          {!sel && <p className="text-xs text-muted-foreground">Click a player, item or arrow to edit it.</p>}
          {selItem && (
            <div className="space-y-2">
              {selItem.kind === "player" && (
                <>
                  <Select value={selItem.playerId ?? "custom"} onValueChange={(v) => {
                    if (v === "custom") return patchItem({ playerId: undefined, photoPath: undefined });
                    const pl = roster.data?.find((r) => r.id === v);
                    if (pl) patchItem({ playerId: pl.id, label: pl.name, number: pl.number ?? undefined, photoPath: pl.photo ?? undefined });
                  }}>
                    <SelectTrigger className="h-9" aria-label="Squad player"><SelectValue placeholder="Pick from squad" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="custom">Custom player</SelectItem>
                      {(roster.data ?? []).map((r) => <SelectItem key={r.id} value={r.id}>{r.number != null ? `#${r.number} ` : ""}{r.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <div className="grid grid-cols-[4rem_1fr] gap-2">
                    <Input type="number" min={1} max={99} aria-label="Shirt number" value={selItem.number ?? ""} onChange={(e) => { const n = Math.round(Number(e.target.value)); patchItem({ number: n >= 1 && n <= 99 ? n : undefined }); }} />
                    <Input aria-label="Player name" placeholder="Name" value={selItem.label ?? ""} onChange={(e) => patchItem({ label: e.target.value })} />
                  </div>
                  <Select value={selItem.team} onValueChange={(v) => patchItem({ team: v as Team })}>
                    <SelectTrigger className="h-9" aria-label="Team"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="home">Our team</SelectItem><SelectItem value="away">Opponent</SelectItem><SelectItem value="gk">Goalkeeper</SelectItem></SelectContent>
                  </Select>
                  <label className="flex items-center justify-between text-xs">Ceiling light in stage {stage + 1}<Switch checked={isSpotlit(doc, stage, selItem.id)} onCheckedChange={(v) => update((d) => setSpotlight(d, stage, selItem.id, v))} /></label>
                  {selItem.kind === "player" && <label className="flex items-center justify-between text-xs">Pressure heat-spot<Switch checked={!!selItem.heat} onCheckedChange={(v) => patchItem({ heat: v })} /></label>}
                  <label className="flex items-center justify-between text-xs">Pulse ring in stage {stage + 1}<Switch checked={isPulsed(doc, stage, selItem.id)} onCheckedChange={(v) => update((d) => setPulse(d, stage, selItem.id, v))} /></label>
                  {selItem.kind === "player" && <label className="flex items-center justify-between text-xs" title="Shows the passing lane this player blocks, away from the ball">Cover shadow in stage {stage + 1}<Switch checked={(doc.stages[stage]?.shadows ?? []).includes(selItem.id)} onCheckedChange={(v) => update((d) => setShadow(d, stage, selItem.id, v))} /></label>}
                  {selItem.kind === "player" && (() => {
                    const ang = doc.stages[stage]?.scans?.[selItem.id];
                    const ballIt = doc.items.find((it) => it.kind === "ball");
                    const me = cur.positions[selItem.id], bp = ballIt ? cur.positions[ballIt.id] : undefined;
                    const towardBall = me && bp ? angleTo(me, bp) : 0;
                    return <>
                      <label className="flex items-center justify-between text-xs" title="Shows where the player is looking">Scan cone in stage {stage + 1}<Switch checked={ang !== undefined} onCheckedChange={(v) => update((d) => setScan(d, stage, selItem.id, v ? towardBall : null))} /></label>
                      {ang !== undefined && <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">Looking direction {ang}°
                          <button type="button" className="underline" onClick={() => update((d) => setScan(d, stage, selItem.id, towardBall))}>Face ball</button>
                        </div>
                        <Slider min={0} max={359} step={5} value={[ang]} onValueChange={([v]) => update((d) => setScan(d, stage, selItem.id, v ?? 0))} />
                      </div>}
                      <label className="flex items-center justify-between text-xs" title="Pulsing rings for a pressing trigger or key action">Shockwave in stage {stage + 1}<Switch checked={(doc.stages[stage]?.waves ?? []).includes(selItem.id)} onCheckedChange={(v) => update((d) => setWave(d, stage, selItem.id, v))} /></label>
                    </>;
                  })()}
                </>
              )}
              {selItem.kind === "text" && (
                <>
                  <Input aria-label="Text" value={selItem.label ?? ""} onChange={(e) => patchItem({ label: e.target.value })} />
                  <Select value={selItem.textFx ?? "none"} onValueChange={(v) => patchItem({ textFx: v as BoardItem["textFx"] })}>
                    <SelectTrigger className="h-9" aria-label="Text entrance"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Appears instantly</SelectItem>
                      <SelectItem value="fade">Fade in</SelectItem>
                      <SelectItem value="rise">Rise + fade</SelectItem>
                      <SelectItem value="type">Typewriter</SelectItem>
                      <SelectItem value="pop">Pop</SelectItem>
                      <SelectItem value="slide">Slide in</SelectItem>
                    </SelectContent>
                  </Select>
                  <div className="grid grid-cols-3 gap-1">
                    {([["S", 1.5], ["M", 2], ["L", 3]] as const).map(([l, v]) => <Button key={l} size="sm" variant={(selItem.textSize ?? 2) === v ? "default" : "outline"} onClick={() => patchItem({ textSize: v })}>{l}</Button>)}
                  </div>
                  <Select value={textStyleOf(selItem)} onValueChange={(v) => patchItem({ textStyle: v as TextStyle, text3d: v === "painted", ...(v === "roster" && !selItem.roster ? { roster: [], label: "Bench", textSize: 2, textFx: "fade" } : {}) })}>
                    <SelectTrigger className="h-9" aria-label="Text style"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="plain">Plain</SelectItem>
                      <SelectItem value="pill">Callout pill</SelectItem>
                      <SelectItem value="pointer">Callout + pointer</SelectItem>
                      <SelectItem value="count">Count badge (2 v 2)</SelectItem>
                      <SelectItem value="painted">Painted on pitch</SelectItem>
                      <SelectItem value="roster">Squad list (lineup / bench)</SelectItem>
                      <SelectItem value="card">Broadcast card (title + line)</SelectItem>
                      <SelectItem value="status">Status pill (Bench / Suspended)</SelectItem>
                    </SelectContent>
                  </Select>
                  {(textStyleOf(selItem) === "card" || textStyleOf(selItem) === "status") && (
                    <div className="space-y-1.5">
                      <Input className="h-8 text-xs" placeholder={textStyleOf(selItem) === "card" ? "Second line (optional)" : "Small caption, e.g. Bench"} value={selItem.subtitle ?? ""} onChange={(e) => patchItem({ subtitle: e.target.value })} aria-label="Second line" />
                      {textStyleOf(selItem) === "card" && (
                        <Select value={selItem.targetId ?? "none"} onValueChange={(v) => patchItem({ targetId: v === "none" ? undefined : v })}>
                          <SelectTrigger className="h-8 text-xs" aria-label="Point to player"><SelectValue placeholder="Point to player" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">No pointer line</SelectItem>
                            {doc.items.filter((i) => i.kind === "player").map((i) => <SelectItem key={i.id} value={i.id}>{`${i.team === "away" ? "Opp" : "Our"} #${i.number ?? ""} ${i.label ?? ""}`}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      )}
                    </div>
                  )}
                  {textStyleOf(selItem) === "roster" && (() => {
                    const rows = selItem.roster ?? [];
                    const has = (id: string) => rows.some((r) => r.playerId === id);
                    const toRow = (r: NonNullable<typeof roster.data>[number]) => ({ playerId: r.id, name: r.name, number: r.number, position: r.position, photoPath: r.photo });
                    const onPitch = new Set(doc.items.filter((i) => i.kind === "player" && i.playerId && cur.positions[i.id]).map((i) => i.playerId!));
                    return (
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-2 gap-1">
                          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => patchItem({ roster: sortRosterRows((roster.data ?? []).filter((r) => onPitch.has(r.id)).map(toRow)), label: "Starting XI" })}>Players on pitch</Button>
                          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => patchItem({ roster: sortRosterRows((roster.data ?? []).filter((r) => !onPitch.has(r.id)).map(toRow)).slice(0, 12), label: "Bench" })}>Auto-fill bench</Button>
                        </div>
                        <div className="max-h-56 space-y-0.5 overflow-y-auto rounded-md border border-border p-1" aria-label="Squad list players">
                          {(roster.data ?? []).map((r) => (
                            <label key={r.id} className="flex items-center gap-2 rounded px-1 py-0.5 text-xs hover:bg-muted">
                              <input type="checkbox" checked={has(r.id)} onChange={(e) => patchItem({ roster: sortRosterRows(e.target.checked ? [...rows, toRow(r)] : rows.filter((x) => x.playerId !== r.id)) })} />
                              <span className="w-6 text-muted-foreground">{r.number ?? ""}</span><span className="flex-1 truncate">{r.name}</span><span className="text-muted-foreground">{r.position ?? ""}</span>
                            </label>
                          ))}
                        </div>
                        <p className="text-[11px] text-muted-foreground">{rows.length} players · title is the text above.</p>
                      </div>
                    );
                  })()}
                  {["pill", "pointer", "count", "roster"].includes(textStyleOf(selItem)) && (
                    <div className="flex gap-1" aria-label="Badge colour presets">
                      {([["Yellow", "#facc15"], ["Red", "#ef4444"], ["Cyan", "#22d3ee"], ["Green", "#10b981"], ["Grey", "#94a3b8"]] as const).map(([n, c]) => (
                        <button key={n} type="button" title={n} aria-label={`${n} badge`} onClick={() => patchItem({ color: c })} className={`h-7 flex-1 rounded-full border-2 ${selItem.color === c ? "border-foreground" : "border-transparent"}`} style={{ background: c }} />
                      ))}
                    </div>
                  )}
                  {textStyleOf(selItem) === "plain" && <label className="flex items-center justify-between text-xs">Dark background<Switch checked={!!selItem.textBg} onCheckedChange={(v) => patchItem({ textBg: v })} /></label>}
                  <ColorPick label="Colour" value={selItem.color} onChange={(c) => patchItem({ color: c })} />
                </>
              )}
              {!["player", "ball", "text"].includes(selItem.kind) && (
                <div className="space-y-1">
                  <Label className="text-xs">Direction · {Math.round(selItem.angle ?? 0)}°</Label>
                  <div className="flex items-center gap-2">
                    <Slider value={[selItem.angle ?? 0]} min={-180} max={180} step={5} onValueChange={([v]) => patchItem({ angle: v })} aria-label="Equipment direction" />
                    <Button size="sm" variant="outline" className="h-8 px-2" onClick={() => patchItem({ angle: (((selItem.angle ?? 0) + 90 + 180) % 360) - 180 })}>+90°</Button>
                  </div>
                </div>
              )}
              {(["cone", "hurdle", "pole", "mannequin"] as string[]).includes(selItem.kind) && (
                <>
                  {(selItem.kind === "cone" || selItem.kind === "pole") && (
                    <div className="grid grid-cols-2 gap-1">
                      <Button size="sm" variant={selItem.variant !== "tall" ? "default" : "outline"} onClick={() => patchItem({ variant: "flat" })}>2D marker</Button>
                      <Button size="sm" variant={selItem.variant === "tall" ? "default" : "outline"} onClick={() => patchItem({ variant: "tall" })}>3D standing</Button>
                    </div>
                  )}
                  <ColorPick label="Colour" value={equipColor(selItem.color)} onChange={(c) => patchItem({ color: c })} />
                </>
              )}
            </div>
          )}
          {sel?.type === "marking" && (() => {
            const m = doc.markings?.find((x) => x.id === sel.id);
            if (!m) return null;
            const setStyle = (st: FormationMarkingStyle) => update((d) => { const x = d.markings?.find((y) => y.id === m.id); if (x) x.style = st; return d; });
            return (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">{m.style === "overload" ? "Overload zone" : "Formation marking"} · {m.itemIds.length} players</p>
                <MarkStylePicker value={m.style} onChange={setStyle} />
                {m.style === "overload" && (
                  <>
                    <label className="flex items-center justify-between text-xs">Count badge<Switch checked={m.showCount !== false} onCheckedChange={(v) => update((d) => { const x = d.markings?.find((y) => y.id === m.id); if (x) x.showCount = v; return d; })} /></label>
                    {m.showCount !== false && <Input aria-label="Overload badge text" placeholder={`Auto: ${overloadLabel(doc, { ...m, label: undefined })}`} value={m.label ?? ""} onChange={(e) => update((d) => { const x = d.markings?.find((y) => y.id === m.id); if (x) x.label = e.target.value || undefined; return d; })} />}
                  </>
                )}
                <ColorPick label="Colour" value={m.color ?? BOARD_COLORS[0]} onChange={(c) => update((d) => { const x = d.markings?.find((y) => y.id === m.id); if (x) x.color = c; return d; })} />
              </div>
            );
          })()}
          {selArrow && (
            <div className="space-y-2">
              {(selArrow.kind === "run" || selArrow.kind === "pass" || selArrow.kind === "dribble") && <Label className="text-xs">Curve</Label>}
              {(selArrow.kind === "run" || selArrow.kind === "pass" || selArrow.kind === "dribble") && (
                <div className="grid grid-cols-3 gap-1">
                  {([["↶ Left", -0.3], ["Straight", 0], ["Right ↷", 0.3]] as const).map(([l, v]) => <Button key={l} size="sm" variant={Math.abs(selArrow.bend - v) < 0.01 ? "default" : "outline"} onClick={() => patchArrow({ bend: v })}>{l}</Button>)}
                </div>
              )}
              {selArrow.kind === "pass" && (
                <div className="grid grid-cols-2 gap-1">
                  <Button size="sm" variant={!selArrow.lofted ? "default" : "outline"} onClick={() => patchArrow({ lofted: false })}>Ground pass</Button>
                  <Button size="sm" variant={selArrow.lofted ? "default" : "outline"} onClick={() => patchArrow({ lofted: true })}>High long ball</Button>
                </div>
              )}
              {!isAnnotation(selArrow.kind) && <Slider value={[selArrow.bend]} min={-0.6} max={0.6} step={0.02} onValueChange={([v]) => patchArrow({ bend: v })} aria-label="Arrow curve" />}
              {selArrow.kind === "zone" && (
                <>
                  <div className="grid grid-cols-2 gap-1">
                    <Button size="sm" variant={(selArrow.shape ?? "rect") === "rect" ? "default" : "outline"} onClick={() => patchArrow({ shape: "rect" })}>Rectangle</Button>
                    <Button size="sm" variant={selArrow.shape === "ellipse" ? "default" : "outline"} onClick={() => patchArrow({ shape: "ellipse" })}>Ellipse</Button>
                  </div>
                  <Select value={selArrow.fill ?? "hatch"} onValueChange={(v) => patchArrow({ fill: v as ZoneFill })}>
                    <SelectTrigger className="h-9" aria-label="Zone fill"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="hatch">Hatched</SelectItem>
                      <SelectItem value="solid">Solid tint</SelectItem>
                      <SelectItem value="outline">Dashed outline</SelectItem>
                      <SelectItem value="glow">Soft glow</SelectItem>
                    </SelectContent>
                  </Select>
                </>
              )}
              {selArrow.kind === "light" && (() => {
                const rr = Math.round(Math.hypot(selArrow.to.x - selArrow.from.x, selArrow.to.y - selArrow.from.y));
                return <>
                  <Label className="text-xs">Light size · {rr} m</Label>
                  <Slider value={[rr]} min={3} max={40} step={1} onValueChange={([v]) => patchArrow({ to: { x: selArrow.from.x + (v ?? rr), y: selArrow.from.y } })} aria-label="Light size" />
                  <Label className="text-xs">Darkness · {Math.round((selArrow.dim ?? 0.6) * 100)}%</Label>
                  <Slider value={[selArrow.dim ?? 0.6]} min={0.2} max={0.85} step={0.05} onValueChange={([v]) => patchArrow({ dim: v ?? 0.6 })} aria-label="Darkness" />
                  <p className="text-xs text-muted-foreground">Drag the light to move it.</p>
                </>;
              })()}
              {selArrow.kind !== "light" && <Input aria-label="Arrow label" placeholder={selArrow.kind === "zone" ? "Label e.g. Pressing trap" : "Label e.g. Curved run"} value={selArrow.label ?? ""} onChange={(e) => patchArrow({ label: e.target.value })} />}
              {(selArrow.kind === "zone" || selArrow.kind === "area" || selArrow.kind === "line") && <ColorPick label="Colour" value={selArrow.color} onChange={(c) => patchArrow({ color: c })} />}
            </div>
          )}
        </div>

        <div className="mt-auto grid grid-cols-2 gap-2 border-t border-border/60 pt-3">
          <Button size="sm" variant="outline" className="gap-1" onClick={exportPng}><ImageIcon className="h-4 w-4" />Image</Button>
          <Button size="sm" variant="outline" className={cn("gap-1")} onClick={exportVideo} disabled={recording}><Video className="h-4 w-4" />Video</Button>
        </div>
      </aside>
    </div>
  );
}

function ColorPick({ label, value, fallback, onChange }: { label: string; value?: string; fallback?: string; onChange: (c: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline" className="h-8 justify-start gap-1.5 px-2 text-xs" aria-label={`${label} colour`}>
          <span className="h-4 w-4 shrink-0 rounded-full border border-border" style={{ background: value ?? fallback ?? "transparent" }} />
          <span className="truncate">{label}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-2" align="start">
        <ColorSwatches value={value} onChange={(c) => { onChange(c); setOpen(false); }} />
      </PopoverContent>
    </Popover>
  );
}

function ColorSwatches({ value, onChange }: { value?: string; onChange: (c: string) => void }) {
  return (
    <div className="grid grid-cols-10 gap-1" role="radiogroup" aria-label="Colour">
      {BOARD_COLORS.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value === c} aria-label={`Colour ${c}`} onClick={() => onChange(c)}
          className={cn("h-5 w-5 rounded-full border border-border ring-offset-2 ring-offset-card", value === c && "ring-2 ring-primary")} style={{ background: c }} />
      ))}
    </div>
  );
}
