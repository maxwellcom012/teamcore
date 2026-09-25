"""SAM 2 player segmentation + tracking over windows of a local video file.

The video never leaves the machine: frames are read straight from disk with
OpenCV, a short window is decoded to a temporary JPEG folder (the input SAM 2's
video predictor expects), and each tracked player is an independent SAM 2
object. Long matches are handled window by window: the last mask of each
player seeds the next window, so tracking continues through the video.

There is deliberately no colour/grass fallback. If the model cannot load, the
service reports it and the desktop app shows that plainly.
"""
from __future__ import annotations

import os
import shutil
import tempfile
import threading
import time
import uuid
from dataclasses import dataclass, field

import cv2
import numpy as np

from .rle import encode_rle


def pick_device() -> str:
    import torch

    if torch.cuda.is_available():
        return "cuda"
    if getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
        return "mps"
    return "cpu"


@dataclass
class Window:
    start_frame: int
    frame_count: int
    folder: str
    state: object


@dataclass
class Session:
    id: str
    path: str
    fps: float
    total_frames: int
    width: int
    height: int
    scale: float
    window: Window | None = None
    # object id (int, SAM 2) <-> tracking id (str, app)
    objects: dict[str, int] = field(default_factory=dict)
    # tracking id -> {absolute frame: bool mask (work resolution)}
    masks: dict[str, dict[int, np.ndarray]] = field(default_factory=dict)
    lock: threading.Lock = field(default_factory=threading.Lock)


class TrackerEngine:
    def __init__(self, checkpoint: str, config: str, work_height: int = 540, window_frames: int = 150):
        self.checkpoint = checkpoint
        self.config = config
        self.work_height = work_height
        self.window_frames = window_frames
        self.device = "cpu"
        self.predictor = None
        self.error: str | None = None
        self.sessions: dict[str, Session] = {}
        self.model_id = f"sam2:{os.path.basename(checkpoint)}"

    # ---------- model ----------
    def load(self) -> None:
        try:
            import torch
            from sam2.build_sam import build_sam2_video_predictor

            self.device = pick_device()
            if not os.path.exists(self.checkpoint):
                raise FileNotFoundError(f"SAM 2 checkpoint not found: {self.checkpoint}")
            self.predictor = build_sam2_video_predictor(self.config, self.checkpoint, device=self.device)
            if self.device == "cuda":
                torch.backends.cuda.matmul.allow_tf32 = True
            self.error = None
        except Exception as exc:  # reported through /health, never faked
            self.predictor = None
            self.error = str(exc)

    @property
    def runtime(self) -> str:
        return "local-cpu" if self.device == "cpu" else "local-gpu"

    def _autocast(self):
        import contextlib

        import torch

        if self.device == "cuda":
            return torch.autocast("cuda", dtype=torch.bfloat16)
        return contextlib.nullcontext()

    # ---------- sessions ----------
    def open(self, path: str) -> Session:
        if not os.path.isfile(path):
            raise FileNotFoundError(path)
        cap = cv2.VideoCapture(path)
        if not cap.isOpened():
            raise ValueError("Video could not be opened")
        fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
        total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        cap.release()
        scale = min(1.0, self.work_height / max(1, height))
        session = Session(uuid.uuid4().hex, path, fps, total, width, height, scale)
        self.sessions[session.id] = session
        return session

    def close(self, session_id: str) -> None:
        session = self.sessions.pop(session_id, None)
        if session and session.window:
            shutil.rmtree(session.window.folder, ignore_errors=True)

    def get(self, session_id: str) -> Session:
        session = self.sessions.get(session_id)
        if session is None:
            raise KeyError("Unknown session")
        return session

    def work_size(self, s: Session) -> tuple[int, int]:
        return max(1, round(s.width * s.scale)), max(1, round(s.height * s.scale))

    def _load_window(self, s: Session, start: int) -> Window:
        if s.window and s.window.start_frame <= start < s.window.start_frame + s.window.frame_count:
            return s.window
        if s.window:
            shutil.rmtree(s.window.folder, ignore_errors=True)
            s.window = None
        folder = tempfile.mkdtemp(prefix="teamcore-sam2-")
        cap = cv2.VideoCapture(s.path)
        cap.set(cv2.CAP_PROP_POS_FRAMES, start)
        w, h = self.work_size(s)
        count = 0
        while count < self.window_frames:
            ok, frame = cap.read()
            if not ok:
                break
            if s.scale < 1.0:
                frame = cv2.resize(frame, (w, h), interpolation=cv2.INTER_AREA)
            cv2.imwrite(os.path.join(folder, f"{count:05d}.jpg"), frame, [cv2.IMWRITE_JPEG_QUALITY, 92])
            count += 1
        cap.release()
        if count == 0:
            shutil.rmtree(folder, ignore_errors=True)
            raise ValueError("No frames at that position")
        with self._autocast():
            state = self.predictor.init_state(video_path=folder, offload_video_to_cpu=True)
        s.window = Window(start, count, folder, state)
        # Re-seed every known player into the new window from its nearest mask.
        for tid, oid in s.objects.items():
            known = s.masks.get(tid, {})
            prior = [f for f in known if f <= start]
            if prior:
                seed = known[max(prior)]
                with self._autocast():
                    self.predictor.add_new_mask(state, frame_idx=0, obj_id=oid, mask=seed)
        return s.window

    def _require_model(self) -> None:
        if self.predictor is None:
            raise RuntimeError(self.error or "Model not loaded")

    def _masks_from_logits(self, s: Session, obj_ids, logits, abs_frame: int) -> dict[str, np.ndarray]:
        inverse = {v: k for k, v in s.objects.items()}
        out: dict[str, np.ndarray] = {}
        for i, oid in enumerate(obj_ids):
            tid = inverse.get(int(oid))
            if tid is None:
                continue
            mask = (logits[i] > 0.0).cpu().numpy().squeeze().astype(bool)
            s.masks.setdefault(tid, {})[abs_frame] = mask
            out[tid] = mask
        return out

    # ---------- prompts ----------
    def add_player(self, session_id: str, frame: int, points, labels, box=None, tracking_id: str | None = None):
        """Click (positive/negative points, work-pixel coords) → individual mask."""
        self._require_model()
        s = self.get(session_id)
        with s.lock:
            window = self._load_window(s, frame)
            tid = tracking_id or f"p{len(s.objects) + 1:02d}"
            oid = s.objects.setdefault(tid, len(s.objects) + 1)
            kwargs = {}
            if points:
                kwargs["points"] = np.array(points, dtype=np.float32)
                kwargs["labels"] = np.array(labels, dtype=np.int32)
            if box is not None:
                kwargs["box"] = np.array(box, dtype=np.float32)
            with self._autocast():
                _, obj_ids, logits = self.predictor.add_new_points_or_box(
                    window.state, frame_idx=frame - window.start_frame, obj_id=oid, **kwargs
                )
            masks = self._masks_from_logits(s, obj_ids, logits, frame)
            return tid, masks.get(tid)

    def correct_mask(self, session_id: str, tracking_id: str, frame: int, mask: np.ndarray):
        """Analyst-corrected mask replaces the model's; tracking resumes from it."""
        self._require_model()
        s = self.get(session_id)
        with s.lock:
            window = self._load_window(s, frame)
            oid = s.objects.setdefault(tracking_id, len(s.objects) + 1)
            with self._autocast():
                self.predictor.add_new_mask(window.state, frame_idx=frame - window.start_frame, obj_id=oid, mask=mask)
            s.masks.setdefault(tracking_id, {})[frame] = mask
            # Masks after the correction are stale until re-propagated.
            for f in [f for f in s.masks[tracking_id] if f > frame]:
                del s.masks[tracking_id][f]

    def remove_player(self, session_id: str, tracking_id: str) -> None:
        s = self.get(session_id)
        with s.lock:
            oid = s.objects.pop(tracking_id, None)
            s.masks.pop(tracking_id, None)
            if oid is not None and s.window is not None:
                try:
                    self.predictor.remove_object(s.window.state, oid)
                except Exception:
                    pass

    def propagate(self, session_id: str, frame: int, count: int, reverse: bool = False):
        """Track every player from `frame` for `count` frames; yields per-frame masks."""
        self._require_model()
        s = self.get(session_id)
        started = time.time()
        results: list[tuple[int, dict[str, np.ndarray]]] = []
        with s.lock:
            if not s.objects:
                return results, 0.0
            cursor = frame
            remaining = count
            while remaining > 0:
                window = self._load_window(s, cursor)
                local = cursor - window.start_frame
                span = min(remaining, window.frame_count - local) if not reverse else min(remaining, local + 1)
                with self._autocast():
                    for idx, obj_ids, logits in self.predictor.propagate_in_video(
                        window.state, start_frame_idx=local, max_frame_num_to_track=span - 1, reverse=reverse
                    ):
                        abs_frame = window.start_frame + idx
                        results.append((abs_frame, self._masks_from_logits(s, obj_ids, logits, abs_frame)))
                remaining -= span
                if reverse:
                    cursor = window.start_frame - 1
                    if cursor < 0:
                        break
                    # load the previous window so it ends at `cursor`
                    self._load_window(s, max(0, cursor - self.window_frames + 1))
                else:
                    cursor = window.start_frame + window.frame_count
                    if cursor >= s.total_frames:
                        break
        return results, (time.time() - started) * 1000

    def mask_payload(self, s: Session, tid: str, mask: np.ndarray, source: str) -> dict:
        ys, xs = np.nonzero(mask)
        h, w = mask.shape
        bbox = (
            {"x": int(xs.min()), "y": int(ys.min()), "width": int(xs.max() - xs.min() + 1), "height": int(ys.max() - ys.min() + 1)}
            if len(xs)
            else {"x": 0, "y": 0, "width": 0, "height": 0}
        )
        area = float(mask.mean())
        return {
            "trackingId": tid,
            "width": w,
            "height": h,
            "bbox": bbox,
            # SAM 2 exposes no calibrated per-frame score; empty masks = lost player.
            "confidence": 0.0 if area == 0 else 1.0,
            "source": source,
            "rle": encode_rle(mask),
        }
