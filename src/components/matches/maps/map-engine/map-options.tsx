// Per-map controls: numeric options (e.g. Pass Network's minimum-pass
// threshold) and choice options (e.g. the heatmap's touch family).
//
// Presentation only: an option never changes stored data or metric
// methodology, it only decides how much of the already-filtered event set a
// map draws. A map declares its options in its registry entry and reads them
// with `useMapOption` / `useMapChoice`; the workspace renders the controls.

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

export interface MapOptionDef {
  key: string;
  label: string;
  min: number;
  max: number;
  step?: number;
  default: number;
}

export interface MapChoiceDef {
  key: string;
  label: string;
  choices: readonly { value: string; label: string }[];
  default: string;
}

interface MapOptionsCtx {
  values: Record<string, number>;
  setValue: (key: string, value: number) => void;
  choiceValues: Record<string, string>;
  setChoice: (key: string, value: string) => void;
}

const Ctx = createContext<MapOptionsCtx>({
  values: {},
  setValue: () => {},
  choiceValues: {},
  setChoice: () => {},
});

export function MapOptionsProvider({
  options,
  choices,
  children,
}: {
  options?: readonly MapOptionDef[];
  choices?: readonly MapChoiceDef[];
  children: ReactNode;
}) {
  const [values, setValues] = useState<Record<string, number>>(() =>
    Object.fromEntries((options ?? []).map((o) => [o.key, o.default])),
  );
  const [choiceValues, setChoiceValues] = useState<Record<string, string>>(() =>
    Object.fromEntries((choices ?? []).map((c) => [c.key, c.default])),
  );
  const ctx = useMemo<MapOptionsCtx>(
    () => ({
      values,
      setValue: (key, value) => setValues((prev) => ({ ...prev, [key]: value })),
      choiceValues,
      setChoice: (key, value) => setChoiceValues((prev) => ({ ...prev, [key]: value })),
    }),
    [values, choiceValues],
  );
  return <Ctx.Provider value={ctx}>{children}</Ctx.Provider>;
}

export function useMapOption(key: string, fallback: number): number {
  const { values } = useContext(Ctx);
  return values[key] ?? fallback;
}

export function useMapChoice(key: string, fallback: string): string {
  const { choiceValues } = useContext(Ctx);
  return choiceValues[key] ?? fallback;
}

/** Control row per declared option. Rendered above the pitch by the workspace. */
export function MapOptionControls({
  options,
  choices,
  className,
}: {
  options?: readonly MapOptionDef[];
  choices?: readonly MapChoiceDef[];
  className?: string;
}) {
  const { values, setValue, choiceValues, setChoice } = useContext(Ctx);
  if (!options?.length && !choices?.length) return null;
  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-4">
        {choices?.map((c) => {
          const active = choiceValues[c.key] ?? c.default;
          return (
            <div key={c.key} className="flex items-center gap-2 text-xs font-medium">
              <span className="text-muted-foreground">{c.label}</span>
              <div className="flex flex-wrap gap-1" role="group" aria-label={c.label}>
                {c.choices.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => setChoice(c.key, o.value)}
                    aria-pressed={active === o.value}
                    className={
                      active === o.value
                        ? "rounded-full border border-primary bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground"
                        : "rounded-full border bg-background px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                    }
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        {options?.map((o) => {
          const value = values[o.key] ?? o.default;
          return (
            <label key={o.key} className="flex items-center gap-2 text-xs font-medium">
              <span className="text-muted-foreground">{o.label}</span>
              <input
                type="range"
                min={o.min}
                max={o.max}
                step={o.step ?? 1}
                value={value}
                onChange={(e) => setValue(o.key, Number(e.target.value))}
                className="h-1.5 w-32 accent-primary"
                aria-label={o.label}
              />
              <span className="w-6 tabular-nums font-semibold">{value}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}
