// Athlete-friendly label mappings for known wellness questions.
// Keys are question `key` values; each map: numeric scale value -> label.
export const WELLNESS_LABELS: Record<string, Record<number, string>> = {
  sleep_quality: {
    1: "<4h",
    2: "4-6h",
    3: "6-8h",
    4: "8-10h",
    5: "10+h",
  },
  fatigue: {
    1: "Very Fatigued",
    2: "Fatigued",
    3: "Moderate",
    4: "Fresh",
    5: "Very Fresh",
  },
  muscle_soreness: {
    1: "Severe soreness",
    2: "Moderate soreness",
    3: "Mild soreness",
    4: "Minimal soreness",
    5: "No soreness",
  },
  stress: {
    1: "Very high stress",
    2: "High stress",
    3: "Moderate stress",
    4: "Low stress",
    5: "No stress",
  },
  mood: {
    1: "Very poor",
    2: "Poor",
    3: "Neutral",
    4: "Good",
    5: "Excellent",
  },
};

export function labelForAnswer(
  key: string,
  value: number,
  scaleMin = 1,
  scaleMax = 5,
): string {
  const map = WELLNESS_LABELS[key];
  if (map && map[value]) return map[value];
  return `${value}/${scaleMax - scaleMin + 1 === scaleMax ? scaleMax : scaleMax}`;
}

export function labelsFor(
  key: string,
  scaleMin: number,
  scaleMax: number,
): { value: number; label: string }[] {
  const map = WELLNESS_LABELS[key];
  const out: { value: number; label: string }[] = [];
  for (let v = scaleMin; v <= scaleMax; v++) {
    out.push({ value: v, label: map?.[v] ?? String(v) });
  }
  return out;
}

// Short display key used in breakdowns
export const QUESTION_SHORT_LABEL: Record<string, string> = {
  sleep_quality: "Sleep",
  fatigue: "Fatigue",
  muscle_soreness: "Soreness",
  stress: "Stress",
  mood: "Mood",
};

export function shortLabelFor(key: string, fallback: string): string {
  return QUESTION_SHORT_LABEL[key] ?? fallback;
}
