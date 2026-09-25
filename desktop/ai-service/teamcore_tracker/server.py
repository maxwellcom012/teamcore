"""Local HTTP API between TeamCore Studio (React/Tauri) and the SAM 2 model.

Bound to 127.0.0.1 only. The app sends a file *path*; frames are read from
disk here, so nothing is uploaded to the cloud.
"""
from __future__ import annotations

import os

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .engine import TrackerEngine
from .rle import decode_rle

engine = TrackerEngine(
    checkpoint=os.environ.get("SAM2_CHECKPOINT", "checkpoints/sam2.1_hiera_small.pt"),
    config=os.environ.get("SAM2_CONFIG", "configs/sam2.1/sam2.1_hiera_s.yaml"),
    work_height=int(os.environ.get("TRACKER_WORK_HEIGHT", "540")),
    window_frames=int(os.environ.get("TRACKER_WINDOW_FRAMES", "150")),
)
app = FastAPI(title="TeamCore local player tracker", version="1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:1420", "tauri://localhost", "http://tauri.localhost", "https://tauri.localhost"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def _load() -> None:
    engine.load()


class OpenBody(BaseModel):
    path: str


class PlayerBody(BaseModel):
    frame: int = Field(ge=0)
    points: list[list[float]] = []  # work-pixel [x, y]
    labels: list[int] = []  # 1 = player, 0 = not player
    box: list[float] | None = None
    trackingId: str | None = None


class MaskBody(BaseModel):
    frame: int = Field(ge=0)
    width: int
    height: int
    rle: list[int]


class PropagateBody(BaseModel):
    frame: int = Field(ge=0)
    count: int = Field(ge=1, le=3000)
    reverse: bool = False


def _fail(exc: Exception):
    if isinstance(exc, KeyError):
        raise HTTPException(404, str(exc))
    if isinstance(exc, RuntimeError):
        raise HTTPException(503, str(exc))
    raise HTTPException(400, str(exc))


@app.get("/health")
def health():
    return {
        "ok": engine.predictor is not None,
        "runtime": engine.runtime,
        "device": engine.device,
        "modelId": engine.model_id,
        "error": engine.error,
        "maxPlayers": 32,
    }


@app.post("/sessions")
def open_session(body: OpenBody):
    try:
        s = engine.open(body.path)
    except Exception as exc:
        _fail(exc)
    w, h = engine.work_size(s)
    return {"sessionId": s.id, "fps": s.fps, "totalFrames": s.total_frames, "workWidth": w, "workHeight": h}


@app.delete("/sessions/{sid}")
def close_session(sid: str):
    engine.close(sid)
    return {"ok": True}


@app.post("/sessions/{sid}/players")
def add_player(sid: str, body: PlayerBody):
    try:
        tid, mask = engine.add_player(sid, body.frame, body.points, body.labels, body.box, body.trackingId)
        s = engine.get(sid)
    except Exception as exc:
        _fail(exc)
    if mask is None:
        raise HTTPException(422, "No mask produced")
    return {"frame": body.frame, "instance": engine.mask_payload(s, tid, mask, "detector")}


@app.put("/sessions/{sid}/players/{tid}/mask")
def correct(sid: str, tid: str, body: MaskBody):
    try:
        mask = decode_rle(body.rle, body.width, body.height)
        engine.correct_mask(sid, tid, body.frame, mask)
    except Exception as exc:
        _fail(exc)
    return {"ok": True}


@app.delete("/sessions/{sid}/players/{tid}")
def remove(sid: str, tid: str):
    try:
        engine.remove_player(sid, tid)
    except Exception as exc:
        _fail(exc)
    return {"ok": True}


@app.post("/sessions/{sid}/propagate")
def propagate(sid: str, body: PropagateBody):
    try:
        results, ms = engine.propagate(sid, body.frame, body.count, body.reverse)
        s = engine.get(sid)
    except Exception as exc:
        _fail(exc)
    return {
        "modelId": engine.model_id,
        "computeMs": ms,
        "frames": [
            {"frame": f, "instances": [engine.mask_payload(s, tid, m, "propagated") for tid, m in masks.items()]}
            for f, masks in results
        ],
    }


def main() -> None:
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=int(os.environ.get("TRACKER_PORT", "8765")))


if __name__ == "__main__":
    main()
