// Formation slots. Coordinates are 0-100 in "own attacking to the right" orientation.
// x: 0 = own goal-line, 100 = opponent goal-line. y: 0 top, 100 bottom.

export interface FormationSlot {
  code: string;      // unique per formation (used as match_squads.position_code hint)
  label: string;     // display label, e.g. "CB", "LW"
  x: number;
  y: number;
}

export interface Formation {
  key: string;
  label: string;
  slots: FormationSlot[]; // exactly 11
}

export const FORMATIONS: Formation[] = [
  {
    key: "4-3-3",
    label: "4-3-3",
    slots: [
      { code: "GK",  label: "GK",  x: 6,  y: 50 },
      { code: "RB",  label: "RB",  x: 22, y: 15 },
      { code: "RCB", label: "CB",  x: 20, y: 38 },
      { code: "LCB", label: "CB",  x: 20, y: 62 },
      { code: "LB",  label: "LB",  x: 22, y: 85 },
      { code: "CDM", label: "CDM", x: 40, y: 50 },
      { code: "RCM", label: "CM",  x: 52, y: 32 },
      { code: "LCM", label: "CM",  x: 52, y: 68 },
      { code: "RW",  label: "RW",  x: 75, y: 20 },
      { code: "ST",  label: "ST",  x: 82, y: 50 },
      { code: "LW",  label: "LW",  x: 75, y: 80 },
    ],
  },
  {
    key: "4-4-2",
    label: "4-4-2",
    slots: [
      { code: "GK",  label: "GK",  x: 6,  y: 50 },
      { code: "RB",  label: "RB",  x: 22, y: 15 },
      { code: "RCB", label: "CB",  x: 20, y: 38 },
      { code: "LCB", label: "CB",  x: 20, y: 62 },
      { code: "LB",  label: "LB",  x: 22, y: 85 },
      { code: "RM",  label: "RM",  x: 55, y: 15 },
      { code: "RCM", label: "CM",  x: 50, y: 38 },
      { code: "LCM", label: "CM",  x: 50, y: 62 },
      { code: "LM",  label: "LM",  x: 55, y: 85 },
      { code: "RST", label: "ST",  x: 80, y: 38 },
      { code: "LST", label: "ST",  x: 80, y: 62 },
    ],
  },
  {
    key: "4-2-3-1",
    label: "4-2-3-1",
    slots: [
      { code: "GK",  label: "GK",  x: 6,  y: 50 },
      { code: "RB",  label: "RB",  x: 22, y: 15 },
      { code: "RCB", label: "CB",  x: 20, y: 38 },
      { code: "LCB", label: "CB",  x: 20, y: 62 },
      { code: "LB",  label: "LB",  x: 22, y: 85 },
      { code: "RDM", label: "CDM", x: 40, y: 38 },
      { code: "LDM", label: "CDM", x: 40, y: 62 },
      { code: "RAM", label: "RAM", x: 62, y: 20 },
      { code: "CAM", label: "CAM", x: 62, y: 50 },
      { code: "LAM", label: "LAM", x: 62, y: 80 },
      { code: "ST",  label: "ST",  x: 82, y: 50 },
    ],
  },
  {
    key: "3-5-2",
    label: "3-5-2",
    slots: [
      { code: "GK",  label: "GK",  x: 6,  y: 50 },
      { code: "RCB", label: "CB",  x: 20, y: 25 },
      { code: "CCB", label: "CB",  x: 18, y: 50 },
      { code: "LCB", label: "CB",  x: 20, y: 75 },
      { code: "RWB", label: "RWB", x: 45, y: 12 },
      { code: "RCM", label: "CM",  x: 50, y: 35 },
      { code: "CDM", label: "CDM", x: 45, y: 50 },
      { code: "LCM", label: "CM",  x: 50, y: 65 },
      { code: "LWB", label: "LWB", x: 45, y: 88 },
      { code: "RST", label: "ST",  x: 80, y: 38 },
      { code: "LST", label: "ST",  x: 80, y: 62 },
    ],
  },
];

export const FORMATION_MAP: Record<string, Formation> =
  Object.fromEntries(FORMATIONS.map((f) => [f.key, f]));

export function getFormation(key: string | null | undefined): Formation {
  if (key && FORMATION_MAP[key]) return FORMATION_MAP[key];
  return FORMATIONS[0];
}
