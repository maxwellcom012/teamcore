// "H:MM:SS" or "MM:SS" -> seconds. Returns null on invalid.
export function parseTimestampToSeconds(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === "number" && Number.isFinite(v)) {
    // Excel time serials are fractions of a day
    if (v > 0 && v < 1) return Math.round(v * 86400);
    return Math.round(v);
  }
  const s = String(v).trim();
  if (!s) return null;
  const parts = s.split(":").map((p) => p.trim());
  if (parts.some((p) => p === "" || !/^\d+$/.test(p))) return null;
  const nums = parts.map(Number);
  if (nums.length === 3) return nums[0]! * 3600 + nums[1]! * 60 + nums[2]!;
  if (nums.length === 2) return nums[0]! * 60 + nums[1]!;
  if (nums.length === 1) return nums[0]!;
  return null;
}

export function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const pad = (n: number) => n.toString().padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(ss)}` : `${m}:${pad(ss)}`;
}
