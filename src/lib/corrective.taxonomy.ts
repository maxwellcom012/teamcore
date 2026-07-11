// Client-safe taxonomy for corrective exercises.
// Controlled vocabularies used in filters, forms, and preview cards.
// Values are stored as free text in the DB — no schema changes required.

export const BODY_AREAS = [
  "Hamstring",
  "Quadriceps",
  "Groin / Adductor",
  "Calf",
  "Achilles",
  "Ankle",
  "Knee",
  "Hip",
  "Glute",
  "Lower Back",
  "Upper Back",
  "Core",
  "Shoulder",
  "Rotator Cuff",
  "Neck",
  "Chest",
  "Elbow",
  "Wrist",
  "Full Body",
] as const;

export const CATEGORIES = [
  "Mobility",
  "Stability",
  "Strength",
  "Activation",
  "Stretching",
  "Balance",
  "Plyometric",
  "Endurance",
  "Neuromuscular",
  "Isometric",
  "Proprioception",
  "Cardio",
] as const;

export const REHAB_PHASES = ["early", "mid", "late"] as const;
export type RehabPhase = (typeof REHAB_PHASES)[number];

export const TAG_SUGGESTIONS = [
  // Rehab phases (advisory scoring in recommendations)
  "early",
  "mid",
  "late",
  "eccentric",
  "concentric",
  "isometric",
  "unilateral",
  "bilateral",
  "single-leg",
  "banded",
  "bodyweight",
  "kettlebell",
  "dumbbell",
  "foam-roll",
  "resistance-band",
  "rehab",
  "prehab",
  "warm-up",
  "cool-down",
  "dynamic",
  "static",
  "functional",
  "sport-specific",
  "low-impact",
  "high-impact",
] as const;

// Extract a YouTube video ID from common URL formats, or null.
export function youtubeIdFrom(url: string | null | undefined): string | null {
  if (!url) return null;
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m) return m[1];
  }
  return null;
}

export function videoThumbnail(url: string | null | undefined): string | null {
  const id = youtubeIdFrom(url);
  if (!id) return null;
  return `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
}
