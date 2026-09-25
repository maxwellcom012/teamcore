"""Row-major run-length masks shared with the desktop app.

counts[0] = number of leading 0 pixels, then alternating runs of 1s and 0s.
"""
import numpy as np


def encode_rle(mask: np.ndarray) -> list[int]:
    flat = mask.astype(np.uint8).ravel()
    if flat.size == 0:
        return []
    changes = np.flatnonzero(np.diff(flat)) + 1
    bounds = np.concatenate(([0], changes, [flat.size]))
    runs = np.diff(bounds).tolist()
    if flat[0] == 1:
        runs = [0] + runs
    return [int(r) for r in runs]


def decode_rle(counts: list[int], width: int, height: int) -> np.ndarray:
    flat = np.zeros(width * height, dtype=bool)
    pos, value = 0, False
    for run in counts:
        if value:
            flat[pos : pos + run] = True
        pos += run
        value = not value
    if pos != width * height:
        raise ValueError("RLE does not match mask size")
    return flat.reshape(height, width)
