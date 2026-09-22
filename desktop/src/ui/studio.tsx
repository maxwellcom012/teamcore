import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { StudioRuntime } from "../runtime";
import type {
  LocalMediaFile,
  SegmentationAvailability,
  StudioSession,
  TelestrationScene,
  VideoClipInfo,
  VideoEngine,
} from "../core/contracts";
import { createElementVideoEngine } from "../services/video/element-video-engine";
import { createStillExportEngine } from "../services/export/still-export";

const FREEZE_OPTIONS = [500, 1000, 2000, 3000, 5000];

export function Studio({
  runtime,
  session,
  onSignOut,
}: {
  runtime: StudioRuntime;
  session: StudioSession;
  onSignOut: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<VideoEngine | null>(null);

  const [file, setFile] = useState<LocalMediaFile | null>(null);
  const [clip, setClip] = useState<VideoClipInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [availability, setAvailability] = useState<SegmentationAvailability | null>(null);
  const [freezeMs, setFreezeMs] = useState(1000);
  const [time, setTime] = useState(0);

  const scene = useMemo<TelestrationScene>(
    () => ({
      id: "scene-draft",
      clipPath: file?.path ?? "",
      shapes: [],
      updatedAt: new Date().toISOString(),
    }),
    [file],
  );

  const exporter = useMemo(
    () => createStillExportEngine(runtime.telestration, () => videoRef.current),
    [runtime],
  );

  useEffect(() => {
    void runtime.segmentation.availability().then(setAvailability);
  }, [runtime]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    engineRef.current = createElementVideoEngine(video, runtime.logger);
    const onTime = () => setTime(video.currentTime);
    video.addEventListener("timeupdate", onTime);
    return () => video.removeEventListener("timeupdate", onTime);
  }, [runtime]);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.width = canvas.clientWidth;
    canvas.height = canvas.clientHeight;
    const result = runtime.telestration.draw(ctx, {
      scene,
      timeSeconds: time,
      masks: [],
      occlusionEnabled: true,
      size: { width: canvas.width, height: canvas.height },
    });
    if (!result.ok) setError(result.error.userMessage);
  }, [runtime, scene, time]);

  useEffect(redraw, [redraw]);

  const openFile = async () => {
    setError(null);
    const picked = await runtime.shell.pickVideoFile();
    if (!picked.ok) {
      setError(picked.error.userMessage);
      return;
    }
    if (!picked.value) return;
    setFile(picked.value);
    const opened = await engineRef.current?.open(picked.value);
    if (opened && !opened.ok) setError(opened.error.userMessage);
    else if (opened) setClip(opened.value);
  };

  const step = async (frames: number) => {
    engineRef.current?.pause();
    const result = await engineRef.current?.stepFrames(frames);
    if (result && !result.ok) setError(result.error.userMessage);
  };

  const freeze = async () => {
    engineRef.current?.pause();
    await new Promise((resolve) => setTimeout(resolve, freezeMs));
    const result = await engineRef.current?.play();
    if (result && !result.ok) setError(result.error.userMessage);
  };

  const exportStill = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const result = await exporter.exportStill({
      scene,
      timeSeconds: time,
      masks: [],
      occlusionEnabled: true,
      size: { width: canvas.width, height: canvas.height },
    });
    if (!result.ok) {
      setError(result.error.userMessage);
      return;
    }
    const saved = await runtime.shell.writeBinary(
      `exports/frame-${Math.round(time * 1000)}.png`,
      result.value.bytes ?? new Uint8Array(),
    );
    if (!saved.ok) setError(saved.error.userMessage);
    else runtime.logger.info("Exported still", { path: saved.value });
  };

  const capabilities = runtime.shell.capabilities();

  return (
    <div className="shell">
      <header className="topbar">
        <span className="brand">TeamCore Studio</span>
        <button type="button" onClick={openFile}>
          Open local video
        </button>
        <button type="button" onClick={() => void engineRef.current?.play()} disabled={!clip}>
          Play
        </button>
        <button type="button" onClick={() => engineRef.current?.pause()} disabled={!clip}>
          Pause
        </button>
        <button type="button" onClick={() => void step(-1)} disabled={!clip}>
          ◀ Frame
        </button>
        <button type="button" onClick={() => void step(1)} disabled={!clip}>
          Frame ▶
        </button>
        <span className="spacer" />
        <span style={{ fontSize: 11, color: "var(--muted)" }}>{session.email ?? session.userId}</span>
        <button type="button" onClick={onSignOut}>
          Sign out
        </button>
      </header>

      <div className="body">
        <aside className="sidebar">
          <div className="card">
            <div className="label">Clip</div>
            {clip ? (
              <p style={{ fontSize: 12, margin: 0, lineHeight: 1.6 }}>
                {file?.name}
                <br />
                {clip.width}×{clip.height} · {clip.durationSeconds.toFixed(1)}s
              </p>
            ) : (
              <p style={{ fontSize: 12, color: "var(--muted)", margin: 0 }}>
                No video open yet.
              </p>
            )}
          </div>

          <div className="card">
            <div className="label">Freeze frame</div>
            <div className="row">
              {FREEZE_OPTIONS.map((ms) => (
                <button
                  key={ms}
                  type="button"
                  onClick={() => setFreezeMs(ms)}
                  style={{ borderColor: freezeMs === ms ? "var(--accent)" : undefined }}
                >
                  {ms / 1000}s
                </button>
              ))}
            </div>
            <div className="row" style={{ marginTop: 8 }}>
              <button type="button" onClick={() => void freeze()} disabled={!clip}>
                Freeze now
              </button>
            </div>
          </div>

          <div className="card">
            <div className="label">Player isolation</div>
            {availability?.available ? (
              <p className="notice">
                Connected: {availability.modelId ?? "segmentation service"} ({availability.runtime})
              </p>
            ) : (
              <p className="notice warn">
                {availability?.reason ??
                  "Automatic player isolation is not connected yet. Draw a manual player mask instead."}
              </p>
            )}
          </div>

          <div className="card">
            <div className="label">Export</div>
            <div className="row">
              <button type="button" onClick={() => void exportStill()} disabled={!clip}>
                Export still
              </button>
              <button type="button" disabled title="Needs the video processor">
                Export video
              </button>
            </div>
          </div>

          {error && <p className="notice error">{error}</p>}
        </aside>

        <main className="stage">
          <div className="viewer">
            <video ref={videoRef} playsInline />
            <canvas ref={canvasRef} />
            {!clip && (
              <div className="empty">
                <div>Open a match video from this computer to start.</div>
              </div>
            )}
          </div>
        </main>
      </div>

      <footer className="statusbar">
        <span className={`dot ${runtime.native ? "on" : ""}`} />
        {runtime.native ? "Desktop window" : "Browser preview"}
        <span>·</span>
        <span>Local files {capabilities.localFileAccess ? "ready" : "unavailable"}</span>
        <span>·</span>
        <span>Video processing {capabilities.ffmpeg ? "ready" : "not installed"}</span>
        <span>·</span>
        <span>Pending uploads {runtime.sync.pendingCount()}</span>
        <span className="spacer" />
        <span>{time.toFixed(2)}s</span>
      </footer>
    </div>
  );
}
