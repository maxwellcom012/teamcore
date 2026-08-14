// Shared 0–10 RPE scale descriptors + a mobile-friendly picker with a visual
// intensity indicator. Presentation only — no data logic here.

import { cn } from "@/lib/utils";

export type RpeDescriptor = {
  value: number;
  label: string;
  example: string;
  /** Coarse band used for tinting and group captions. */
  band: "easy" | "moderate" | "hard" | "max";
};

export const RPE_SCALE: RpeDescriptor[] = [
  { value: 0, label: "Rest", example: "No effort at all", band: "easy" },
  { value: 1, label: "Very easy", example: "Barely any effort", band: "easy" },
  { value: 2, label: "Easy", example: "Could keep going for hours", band: "easy" },
  { value: 3, label: "Moderate", example: "Comfortable, easy to talk", band: "moderate" },
  { value: 4, label: "Somewhat hard", example: "Breathing harder, still easy to talk", band: "moderate" },
  { value: 5, label: "Hard", example: "Breathing hard, talking takes effort", band: "moderate" },
  { value: 6, label: "Hard+", example: "Can only speak short sentences", band: "hard" },
  { value: 7, label: "Very hard", example: "Can only speak a few words", band: "hard" },
  { value: 8, label: "Very hard+", example: "Can barely speak, hard to sustain", band: "hard" },
  { value: 9, label: "Extremely hard", example: "Almost everything you have", band: "max" },
  { value: 10, label: "Maximal", example: "Absolute maximum, cannot continue", band: "max" },
];

/** Selectable values: 0 (rest) is not a valid session rating. */
export const RPE_SELECTABLE: RpeDescriptor[] = RPE_SCALE.filter((d) => d.value >= 1);

export function rpeDescriptor(value: number): RpeDescriptor {
  return RPE_SCALE[Math.max(0, Math.min(10, Math.round(value)))]!;
}

export function rpeLabel(value: number): string {
  return rpeDescriptor(value).label;
}

const BAND_CAPTION: Array<{ band: RpeDescriptor["band"]; range: string; text: string }> = [
  { band: "easy", range: "1–2", text: "Easy" },
  { band: "moderate", range: "3–5", text: "Moderate" },
  { band: "hard", range: "6–8", text: "Hard" },
  { band: "max", range: "9–10", text: "Maximal" },
];

const BAND_TINT: Record<RpeDescriptor["band"], string> = {
  easy: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  moderate: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  hard: "border-orange-500/45 bg-orange-500/15 text-orange-700 dark:text-orange-300",
  max: "border-destructive/50 bg-destructive/15 text-destructive",
};

const BAND_DOT: Record<RpeDescriptor["band"], string> = {
  easy: "bg-emerald-500",
  moderate: "bg-amber-500",
  hard: "bg-orange-500",
  max: "bg-destructive",
};

/** Green → amber → red gradient bar with 0 / 5 / 10 anchors. */
export function RpeIntensityBar({ value, className }: { value: number | null; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <div className="relative h-2 w-full overflow-hidden rounded-full bg-gradient-to-r from-emerald-500 via-amber-500 to-destructive">
        {value !== null && (
          <span
            aria-hidden
            className="absolute top-[-3px] h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-background bg-foreground shadow"
            style={{ left: `${((Math.max(1, value) - 1) / 9) * 100}%` }}
          />
        )}
      </div>
      <div className="flex justify-between text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        <span>1 · Very easy</span>
        <span>5 · Hard</span>
        <span>10 · Maximal</span>
      </div>
    </div>
  );
}

export function RpeBandLegend({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-x-3 gap-y-1", className)}>
      {BAND_CAPTION.map((b) => (
        <span key={b.band} className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className={cn("h-2 w-2 rounded-full", BAND_DOT[b.band])} />
          <span className="font-medium text-foreground">{b.range}</span> {b.text}
        </span>
      ))}
    </div>
  );
}

/**
 * Tap-friendly 0–10 picker. Wraps to multiple rows on mobile instead of
 * squeezing 11 tiny columns into the viewport.
 */
export function RpeScalePicker({
  value,
  onChange,
  disabled,
  className,
}: {
  value: number | null;
  onChange: (v: number) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
        {RPE_SELECTABLE.map((d) => {
          const active = value === d.value;
          return (
            <button
              key={d.value}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              aria-label={`${d.value} — ${d.label}`}
              onClick={() => onChange(d.value)}
              className={cn(
                "h-12 rounded-md border text-base font-semibold transition sm:h-11 sm:text-sm",
                active
                  ? "border-primary bg-primary text-primary-foreground shadow-sm ring-2 ring-primary/30"
                  : BAND_TINT[d.band] + " hover:brightness-105",
                "disabled:cursor-not-allowed disabled:opacity-50",
              )}
            >
              {d.value}
            </button>
          );
        })}
      </div>

      <RpeIntensityBar value={value} />
      <RpeBandLegend />
    </div>
  );
}

/** Selected-value explanation line. */
export function RpeSelectionSummary({
  value,
  durationMinutes,
  className,
}: {
  value: number;
  durationMinutes?: number | null;
  className?: string;
}) {
  const d = rpeDescriptor(value);
  return (
    <div className={cn("rounded-md border border-border bg-muted/40 px-3 py-2", className)}>
      <p className="flex flex-wrap items-center gap-x-2 text-sm font-medium">
        <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", BAND_DOT[d.band])} />
        <span>
          {d.value} · {d.label}
        </span>
        {durationMinutes ? (
          <span className="text-xs font-normal text-muted-foreground">
            Load ≈ <span className="font-mono">{d.value * durationMinutes}</span> AU
          </span>
        ) : null}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">{d.example}</p>
    </div>
  );
}
