// Pitch perspective calibration: the analyst clicks four corners of a real
// ground rectangle in the frame (penalty box, centre-circle box, six-yard box)
// and every ground drawing after that follows the camera angle.
//
// The calibration is kept per match and half on this device, because the camera
// position does not change inside a half.

import { useCallback, useEffect, useRef, useState } from "react";
import {
  homographyFromPoints,
  type CalibrationPoints,
  type Homography,
} from "@/lib/telestration/homography";
import { clamp01, type Point } from "@/lib/telestration/shapes";

const STORAGE_PREFIX = "telestration-perspective";

function storageKey(matchId: string, period: string) {
  return `${STORAGE_PREFIX}:${matchId}:${period}`;
}

function readStored(matchId: string, period: string): CalibrationPoints | null {
  try {
    const raw = window.localStorage.getItem(storageKey(matchId, period));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Point[];
    if (!Array.isArray(parsed) || parsed.length !== 4) return null;
    if (parsed.some((p) => !Number.isFinite(p?.x) || !Number.isFinite(p?.y))) return null;
    return parsed as unknown as CalibrationPoints;
  } catch {
    return null;
  }
}

export const CALIBRATION_STEPS = [
  "Click the near-left corner of a pitch rectangle (for example the penalty box)",
  "Click the near-right corner",
  "Click the far-right corner",
  "Click the far-left corner",
] as const;

/** Stores and exposes the pitch calibration for one match half. */
export function usePerspective(matchId: string, period: string) {
  const [points, setPoints] = useState<CalibrationPoints | null>(null);
  const [homography, setHomography] = useState<Homography | null>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const stored = readStored(matchId, period);
    setPoints(stored);
    const h = stored ? homographyFromPoints(stored) : null;
    setHomography(h);
    setEnabled(!!h);
  }, [matchId, period]);

  const save = useCallback(
    (next: CalibrationPoints | null) => {
      setPoints(next);
      const h = next ? homographyFromPoints(next) : null;
      setHomography(h);
      setEnabled(!!h);
      try {
        if (next) window.localStorage.setItem(storageKey(matchId, period), JSON.stringify(next));
        else window.localStorage.removeItem(storageKey(matchId, period));
      } catch {
        // A blocked storage is not a failure: the calibration stays for this view.
      }
    },
    [matchId, period],
  );

  return {
    points,
    /** Null when there is no usable calibration or the analyst turned it off. */
    homography: enabled ? homography : null,
    hasCalibration: !!homography,
    enabled,
    setEnabled,
    save,
  };
}

/** Full-surface click catcher used while the four corners are being marked. */
export function CalibrationOverlay({
  onDone,
  onCancel,
}: {
  onDone: (points: CalibrationPoints) => void;
  onCancel: () => void;
}) {
  const [marked, setMarked] = useState<Point[]>([]);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const onClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const point = {
      x: clamp01((e.clientX - rect.left) / Math.max(1, rect.width)),
      y: clamp01((e.clientY - rect.top) / Math.max(1, rect.height)),
    };
    const next = [...marked, point];
    if (next.length === 4) onDone(next as unknown as CalibrationPoints);
    else setMarked(next);
  };

  return (
    <div
      ref={ref}
      onClick={onClick}
      className="absolute inset-0 cursor-crosshair bg-black/30"
      role="presentation"
    >
      <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded bg-black/80 px-3 py-1.5 text-center text-xs font-medium text-white">
        {CALIBRATION_STEPS[marked.length]} ({marked.length + 1}/4) — Esc to cancel
      </div>
      {marked.map((p, i) => (
        <span
          key={`${p.x}-${p.y}-${i}`}
          className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-amber-400"
          style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
        />
      ))}
    </div>
  );
}
