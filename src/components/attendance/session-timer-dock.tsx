// App-wide live session timer dock. Mobile-first floating pill (thumb
// reachable, safe-area aware) that lets a coach/admin start the real training
// clock, pause it for rain breaks, and end it — which writes the measured
// duration used by sRPE session load, ACWR, monotony and strain.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, GripHorizontal, Pause, Play, Square, Timer } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { usePermissions } from "@/hooks/use-permissions";
import { SessionTimeAdjustDialog } from "@/components/attendance/session-time-adjust-dialog";
import { qk } from "@/lib/query-keys";
import {
  endSessionTimer,
  getActiveSessionTimer,
  listStartableSessions,
  pauseSessionTimer,
  resumeSessionTimer,
  startSessionTimer,
  type SessionTimer,
} from "@/lib/attendance-timer.functions";

export function formatElapsed(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

function formatClock(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/** Local ticker that re-anchors on every server response. */
function useLiveElapsed(timer: SessionTimer | null | undefined): number {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (timer?.live_state !== "running") return;
    const t = window.setInterval(() => setTick((v) => v + 1), 1000);
    return () => window.clearInterval(t);
  }, [timer?.live_state]);

  const anchor = useMemo(
    () => ({ at: Date.now(), elapsed: timer?.elapsed_seconds ?? 0 }),
    [timer?.elapsed_seconds, timer?.live_state],
  );
  if (!timer) return 0;
  if (timer.live_state !== "running") return timer.elapsed_seconds;
  return anchor.elapsed + Math.floor((Date.now() - anchor.at) / 1000);
}

const POS_KEY = "session-dock-pos";
const COLLAPSED_KEY = "session-dock-collapsed";

type DockPos = { x: number; y: number };

function readPos(): DockPos | null {
  try {
    const raw = localStorage.getItem(POS_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as DockPos;
    return typeof p.x === "number" && typeof p.y === "number" ? p : null;
  } catch {
    return null;
  }
}

function clampPos(p: DockPos, w: number, h: number): DockPos {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  return {
    x: Math.min(Math.max(p.x, 0), Math.max(0, vw - w)),
    y: Math.min(Math.max(p.y, 0), Math.max(0, vh - h)),
  };
}

export function SessionTimerDock() {
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("attendance.manage");
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [pos, setPos] = useState<DockPos | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ offsetX: number; offsetY: number; pointerId: number } | null>(null);

  // Restore + clamp the saved position once mounted (and on resize).
  useEffect(() => {
    const saved = readPos();
    if (saved && boxRef.current) {
      setPos(clampPos(saved, boxRef.current.offsetWidth, boxRef.current.offsetHeight));
    }
    const onResize = () => {
      setPos((p) =>
        p && boxRef.current
          ? clampPos(p, boxRef.current.offsetWidth, boxRef.current.offsetHeight)
          : p,
      );
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      const next = !c;
      try {
        localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const onGripDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const box = boxRef.current;
      if (!box) return;
      e.preventDefault();
      const rect = box.getBoundingClientRect();
      dragRef.current = { offsetX: e.clientX - rect.left, offsetY: e.clientY - rect.top, pointerId: e.pointerId };
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    },
    [],
  );
  const onGripMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const d = dragRef.current;
    const box = boxRef.current;
    if (!d || !box) return;
    const next = clampPos(
      { x: e.clientX - d.offsetX, y: e.clientY - d.offsetY },
      box.offsetWidth,
      box.offsetHeight,
    );
    setPos(next);
  }, []);
  const onGripUp = useCallback(() => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setPos((p) => {
      if (p) {
        try {
          localStorage.setItem(POS_KEY, JSON.stringify(p));
        } catch {
          /* ignore */
        }
      }
      return p;
    });
  }, []);

  const activeQ = useQuery({
    queryKey: qk.attendance.activeTimer,
    queryFn: () => getActiveSessionTimer(),
    enabled: canManage,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
  const startableQ = useQuery({
    queryKey: qk.attendance.startable,
    queryFn: () => listStartableSessions(),
    enabled: canManage && !activeQ.data,
    refetchOnWindowFocus: true,
  });

  const active = activeQ.data ?? null;
  const elapsed = useLiveElapsed(active);

  const invalidate = useCallback(() => {
    qc.invalidateQueries({ queryKey: qk.attendance.all });
    qc.invalidateQueries({ queryKey: qk.attendance.activeTimer });
    qc.invalidateQueries({ queryKey: qk.attendance.startable });
  }, [qc]);

  const start = useMutation({
    mutationFn: (id: string) => startSessionTimer({ data: { id } }),
    onSuccess: () => {
      toast.success("Session started");
      setOpen(false);
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const pause = useMutation({
    mutationFn: (id: string) => pauseSessionTimer({ data: { id } }),
    onSuccess: () => {
      toast.success("Session paused");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const resume = useMutation({
    mutationFn: (id: string) => resumeSessionTimer({ data: { id } }),
    onSuccess: () => {
      toast.success("Session resumed");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const end = useMutation({
    mutationFn: (id: string) => endSessionTimer({ data: { id } }),
    onSuccess: (t) => {
      toast.success(`Session ended — ${t.duration_minutes} min recorded`);
      setOpen(false);
      invalidate();
      navigate({ to: "/attendance/$id", params: { id: t.id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!canManage) return null;
  const startable = startableQ.data ?? [];
  if (!active && startable.length === 0) return null;

  const busy = start.isPending || pause.isPending || resume.isPending || end.isPending;

  const floating = pos !== null;

  return (
    <div
      className={
        floating
          ? "pointer-events-none fixed z-40"
          : "pointer-events-none fixed inset-x-0 z-40 flex justify-center px-3"
      }
      style={
        floating
          ? { left: pos.x, top: pos.y }
          : { bottom: "max(0.75rem, env(safe-area-inset-bottom))" }
      }
    >
      <div
        ref={boxRef}
        className="pointer-events-auto w-[min(28rem,calc(100vw-1.5rem))] max-w-md rounded-2xl border border-border bg-card/95 shadow-lg backdrop-blur"
      >
        <div className="flex items-center gap-1 border-b border-border/60 px-2 py-1">
          <button
            type="button"
            aria-label="Drag the session timer anywhere on the screen"
            className="flex cursor-grab touch-none items-center gap-1 rounded px-2 py-1 text-xs text-muted-foreground active:cursor-grabbing"
            onPointerDown={onGripDown}
            onPointerMove={onGripMove}
            onPointerUp={onGripUp}
            onPointerCancel={onGripUp}
          >
            <GripHorizontal className="h-4 w-4" />
            <span className="hidden sm:inline">Drag me</span>
          </button>
          <button
            type="button"
            aria-label={collapsed ? "Expand the session timer" : "Collapse the session timer"}
            className="ml-auto flex items-center gap-1 rounded px-2 py-1 text-xs text-muted-foreground"
            onClick={toggleCollapsed}
          >
            {collapsed ? (
              <>
                <ChevronUp className="h-4 w-4" /> Expand
              </>
            ) : (
              <>
                <ChevronDown className="h-4 w-4" /> Collapse
              </>
            )}
          </button>
        </div>
        {collapsed ? (
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <Timer className="h-4 w-4 shrink-0" />
              <span className="truncate font-medium">
                {active ? active.title : "Session timer"}
              </span>
              {active && (
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  {formatElapsed(elapsed)}
                </span>
              )}
            </div>
            {active && (
              <Badge variant={active.live_state === "running" ? "default" : "secondary"}>
                {active.live_state === "running" ? "Live" : "Paused"}
              </Badge>
            )}
          </div>
        ) : null}
        <div className={collapsed ? "hidden" : "p-3"}>
        {active ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{active.title}</div>
                <div className="text-xs text-muted-foreground">
                  Started {formatClock(active.started_at)} ·{" "}
                  <span className="font-mono tabular-nums">{formatElapsed(elapsed)}</span> elapsed
                </div>
              </div>
              <Badge variant={active.live_state === "running" ? "default" : "secondary"}>
                {active.live_state === "running" ? "Live" : "Paused"}
              </Badge>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {active.live_state === "running" ? (
                <Button
                  variant="outline"
                  onClick={() => pause.mutate(active.id)}
                  disabled={busy}
                  className="h-11"
                >
                  <Pause className="mr-1.5 h-4 w-4" /> Pause session
                </Button>
              ) : (
                <Button
                  variant="outline"
                  onClick={() => resume.mutate(active.id)}
                  disabled={busy}
                  className="h-11"
                >
                  <Play className="mr-1.5 h-4 w-4" /> Resume session
                </Button>
              )}
              <Button
                variant="destructive"
                onClick={() => end.mutate(active.id)}
                disabled={busy}
                className="h-11"
              >
                <Square className="mr-1.5 h-4 w-4" /> End session now
              </Button>
            </div>
            <SessionTimeAdjustDialog
              sessionId={active.id}
              startedAt={active.started_at}
              endedAt={active.ended_at}
              durationMinutes={active.duration_minutes}
              sessionDate={active.session_date}
              trigger={
                <Button variant="ghost" size="sm" className="h-8 w-full text-xs">
                  Forgot to end it? Set the real end time
                </Button>
              }
            />
          </div>
        ) : (
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <Button className="h-12 w-full text-base" disabled={busy}>
                <Timer className="mr-2 h-5 w-5" /> Start session now
              </Button>
            </PopoverTrigger>
            <PopoverContent align="center" side="top" className="w-[min(22rem,90vw)]">
              <p className="mb-2 text-xs text-muted-foreground">
                Pick the session that is starting now. Attendance must be recorded first — the clock
                then records real elapsed minutes.
              </p>
              <div className="flex flex-col gap-1.5">
                {startable.map((s) => {
                  const needsAttendance = s.attendance_recorded === false;
                  return (
                    <Button
                      key={s.id}
                      variant="outline"
                      className="h-11 justify-start"
                      disabled={busy}
                      onClick={() => {
                        if (needsAttendance) {
                          setOpen(false);
                          toast.info("Take attendance first, then start the session.");
                          navigate({ to: "/attendance/$id/mark", params: { id: s.id } });
                          return;
                        }
                        start.mutate(s.id);
                      }}
                    >
                      <span className="truncate">{s.title}</span>
                      <span className="ml-auto text-xs text-muted-foreground">
                        {needsAttendance ? "Take attendance" : s.session_date}
                      </span>
                    </Button>
                  );
                })}
              </div>
            </PopoverContent>
          </Popover>
        )}
        </div>
      </div>
    </div>
  );
}
