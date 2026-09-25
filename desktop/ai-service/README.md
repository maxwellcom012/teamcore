# TeamCore local player tracker (SAM 2)

Local AI service used by TeamCore Studio for real, pixel-level player masks
and tracking. Runs on the analyst's machine; video is read from disk, never
uploaded.

```
Studio (React/Tauri)  ⇄  http://127.0.0.1:8765  ⇄  SAM 2 video predictor (PyTorch)
```

## Setup

```bash
cd desktop/ai-service
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
mkdir checkpoints
curl -L -o checkpoints/sam2.1_hiera_small.pt \
  https://dl.fbaipublicfiles.com/segment_anything_2/092824/sam2.1_hiera_small.pt
python -m teamcore_tracker.server
```

Then set `VITE_SEGMENTATION_SERVICE_URL=http://127.0.0.1:8765` for the Studio.

- GPU: CUDA (NVIDIA) or Apple MPS used automatically; CPU fallback works but is slow.
- `SAM2_CHECKPOINT`, `SAM2_CONFIG` pick a larger model (`base_plus`, `large`).
- `TRACKER_WORK_HEIGHT` (default 540) and `TRACKER_WINDOW_FRAMES` (default 150) trade quality for speed/memory.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | model, device, error |
| POST | `/sessions` `{path}` | open local video |
| POST | `/sessions/{id}/players` `{frame, points, labels}` | click a player → mask |
| PUT | `/sessions/{id}/players/{tid}/mask` `{frame, width, height, rle}` | manual correction; tracking resumes from it |
| POST | `/sessions/{id}/propagate` `{frame, count}` | track all players |
| DELETE | `/sessions/{id}/players/{tid}` | stop tracking a player |

Masks are row-major RLE (`counts[0]` = leading zeros). Each player is an
independent SAM 2 object; the design scales to 22+ players (memory grows per
object). No colour/grass keying exists anywhere in this service.
