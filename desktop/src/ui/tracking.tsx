import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { VideoEngine } from "../core/contracts";
import type { PlayerTracker, TrackedMask, TrackerHealth, TrackerSession } from "../services/segmentation/player-tracker";
import { MAX_TRACKED_PLAYERS, type TrackStore } from "../services/segmentation/track-store";
import { useVideoState } from "./player";

export type TrackMode = "off" | "pick" | "add" | "erase";

interface Props {
  tracker: PlayerTracker;
  store: TrackStore;
  engine: VideoEngine;
  path: string | null;
  mode: TrackMode;
  onMode: (mode: TrackMode) => void;
  selected: string | null;
  onSelect: (id: string | null) => void;
  session: TrackerSession | null;
  onSession: (s: TrackerSession | null) => void;
}

export function useTrackStore(store: TrackStore) {
  useSyncExternalStore(store.subscribe, store.version);
  return store.players();
}

export function TrackingPanel({ tracker, store, engine, path, mode, onMode, selected, onSelect, session, onSession }: Props) {
  const players = useTrackStore(store);
  const video = useVideoState(engine.store);
  const [health, setHealth] = useState<TrackerHealth | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(4);

  useEffect(() => {
    let alive = true;
    const check = () =>
      void tracker.health().then((r) => {
        if (!alive) return;
        setHealth(r.ok ? r.value : null);
        if (!r.ok) setMessage(r.error.userMessage);
      });
    check();
    const id = window.setInterval(check, 15000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [tracker]);

  // One tracker session per opened video path.
  useEffect(() => {
    if (!health?.ok || !path) return;
    let current: TrackerSession | null = null;
    void tracker.open(path).then((r) => {
      if (r.ok) onSession((current = r.value));
      else setMessage(r.error.userMessage);
    });
    store.clear();
    return () => {
      if (current) void tracker.close(current.sessionId);
      onSession(null);
    };
  }, [health?.ok, path, tracker, store, onSession]);

  const ready = !!health?.ok && !!session;

  const track = async (reverse: boolean) => {
    if (!session) return;
    engine.pause();
    setBusy(true);
    setMessage(null);
    const count = Math.max(1, Math.round(seconds * (video.frameRate || session.fps)));
    const r = await tracker.propagate(session.sessionId, video.frame, count, reverse);
    setBusy(false);
    if (!r.ok) return setMessage(r.error.userMessage);
    store.put(r.value);
    const lost = new Set(r.value.filter((m) => m.empty).map((m) => m.trackingId));
    setMessage(lost.size ? `Lost ${lost.size} player(s) in some frames — pause there and correct the mask.` : `Tracked ${count} frames.`);
  };

  const remove = async (id: string) => {
    if (session) await tracker.remove(session.sessionId, id);
    store.remove(id);
    if (selected === id) onSelect(null);
  };

  return (
    <div className="card">
      <div className="label">Player isolation (SAM 2)</div>
      {!health?.ok ? (
        <p className="notice warn">{health?.error ? `Model not loaded: ${health.error}` : (message ?? "Local tracker not running.")}</p>
      ) : !path ? (
        <p className="notice warn">Open the video from disk in the desktop app — the tracker reads it locally.</p>
      ) : (
        <p className="notice">
          {health.modelId} · {health.device.toUpperCase()}
        </p>
      )}
      <div className="row">
        <button type="button" disabled={!ready || players.length >= MAX_TRACKED_PLAYERS} className={mode === "pick" ? "active" : ""} onClick={() => onMode(mode === "pick" ? "off" : "pick")}>
          Select player
        </button>
        <button type="button" disabled={!ready || !selected} className={mode === "add" ? "active" : ""} onClick={() => onMode(mode === "add" ? "off" : "add")}>
          Add to mask
        </button>
        <button type="button" disabled={!ready || !selected} className={mode === "erase" ? "active" : ""} onClick={() => onMode(mode === "erase" ? "off" : "erase")}>
          Erase mask
        </button>
      </div>
      <p className="hint">Click a player to isolate. Shift+click marks “not this player”. Brush corrections apply at the current frame; tracking resumes from them.</p>
      <div className="row">
        <select value={seconds} onChange={(e) => setSeconds(Number(e.target.value))} disabled={!ready}>
          {[1, 2, 4, 6, 10].map((s) => (
            <option key={s} value={s}>
              {s}s
            </option>
          ))}
        </select>
        <button type="button" disabled={!ready || busy || players.length === 0} onClick={() => void track(true)}>
          ◀ Track back
        </button>
        <button type="button" disabled={!ready || busy || players.length === 0} onClick={() => void track(false)}>
          {busy ? "Tracking…" : "Track ▶"}
        </button>
      </div>
      {message && ready && <p className="hint">{message}</p>}
      {players.map((p) => {
        const here = store.maskAt(p.trackingId, video.frame);
        return (
          <div className="recent" key={p.trackingId}>
            <button type="button" className={selected === p.trackingId ? "active" : ""} onClick={() => onSelect(selected === p.trackingId ? null : p.trackingId)}>
              <span style={{ color: p.color }}>●</span> {p.label}
            </button>
            <span className="muted">{here ? (here.empty ? "lost" : here.source) : "no mask"} · {store.trackedFrames(p.trackingId)}f</span>
            <button type="button" onClick={() => store.toggle(p.trackingId)}>{p.visible ? "Hide" : "Show"}</button>
            <button type="button" onClick={() => void remove(p.trackingId)}>✕</button>
          </div>
        );
      })}
    </div>
  );
}

/** Click / brush surface over the video for selecting and correcting players. */
export function TrackingOverlay({
  tracker,
  store,
  engine,
  session,
  mode,
  selected,
  onSelect,
  onError,
  width,
  height,
}: {
  tracker: PlayerTracker;
  store: TrackStore;
  engine: VideoEngine;
  session: TrackerSession;
  mode: TrackMode;
  selected: string | null;
  onSelect: (id: string) => void;
  onError: (msg: string) => void;
  width: number;
  height: number;
}) {
  const players = useTrackStore(store);
  const video = useVideoState(engine.store);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draft = useRef<TrackedMask | null>(null);
  const painting = useRef(false);
  const brush = Math.max(3, Math.round(session.workHeight / 60));

  // Outline of the selected player's mask.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = session.workWidth;
    canvas.height = session.workHeight;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const p = players.find((x) => x.trackingId === selected);
    const m = selected ? (draft.current?.trackingId === selected ? draft.current : store.maskAt(selected, video.frame, 0)) : null;
    if (!p || !m || m.width !== canvas.width) return;
    const img = ctx.createImageData(m.width, m.height);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(p.color.slice(i, i + 2), 16));
    for (let i = 0; i < m.alpha.length; i += 1) {
      if (m.alpha[i]! < 128) continue;
      img.data[i * 4] = r!;
      img.data[i * 4 + 1] = g!;
      img.data[i * 4 + 2] = b!;
      img.data[i * 4 + 3] = 90;
    }
    ctx.putImageData(img, 0, 0);
  });

  const toWork = (e: React.PointerEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * session.workWidth,
      y: ((e.clientY - rect.top) / rect.height) * session.workHeight,
    };
  };

  const paint = (pt: { x: number; y: number }) => {
    const m = draft.current;
    if (!m) return;
    const value = mode === "add" ? 255 : 0;
    const r2 = brush * brush;
    for (let y = Math.max(0, Math.floor(pt.y - brush)); y < Math.min(m.height, pt.y + brush); y += 1)
      for (let x = Math.max(0, Math.floor(pt.x - brush)); x < Math.min(m.width, pt.x + brush); x += 1)
        if ((x - pt.x) ** 2 + (y - pt.y) ** 2 <= r2) m.alpha[y * m.width + x] = value;
  };

  const down = async (e: React.PointerEvent) => {
    if (mode === "off") return;
    engine.pause();
    const pt = toWork(e);
    const frame = video.frame;
    if (mode === "pick") {
      const r = await tracker.addPlayer(session.sessionId, frame, [{ ...pt, positive: !e.shiftKey }], e.shiftKey ? selected ?? undefined : undefined);
      if (!r.ok) return onError(r.error.userMessage);
      store.upsertPlayer(r.value.trackingId);
      store.put([r.value], { dropAfter: true });
      onSelect(r.value.trackingId);
      return;
    }
    if (!selected) return;
    const base = store.maskAt(selected, frame, 0);
    draft.current = {
      trackingId: selected,
      frame,
      width: session.workWidth,
      height: session.workHeight,
      source: "manual",
      empty: false,
      alpha: base && base.width === session.workWidth ? new Uint8Array(base.alpha) : new Uint8Array(session.workWidth * session.workHeight),
    };
    painting.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    paint(pt);
    store.put([draft.current], { dropAfter: false });
  };

  const move = (e: React.PointerEvent) => {
    if (!painting.current) return;
    paint(toWork(e));
    store.put([draft.current!]);
  };

  const up = async () => {
    if (!painting.current || !draft.current) return;
    painting.current = false;
    const m = { ...draft.current, empty: !draft.current.alpha.some((v) => v > 0) };
    draft.current = null;
    store.put([m], { dropAfter: true });
    const r = await tracker.correct(session.sessionId, m);
    if (!r.ok) onError(r.error.userMessage);
  };

  return (
    <div
      style={{ position: "absolute", inset: 0, width, height, cursor: mode === "off" ? "default" : "crosshair", pointerEvents: mode === "off" ? "none" : "auto" }}
      onPointerDown={(e) => void down(e)}
      onPointerMove={move}
      onPointerUp={() => void up()}
    >
      <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block" }} />
    </div>
  );
}
