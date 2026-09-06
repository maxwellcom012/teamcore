// Per-map numeric options (e.g. Pass Network's minimum-pass threshold).
//
// Presentation only: an option never changes stored data or metric
// methodology, it only decides how much of the already-filtered event set a
// map draws. A map declares its options in its registry entry and reads them
// with `useMapOption`; the workspace renders the controls.

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

export interface MapOptionDef {
  key: string;
  label: string;
  min: number;
  max: number;
  step?: number;
  default: number;
}

interface MapOptionsCtx {
  values: Record<string, number>;
  setValue: (key: string, value: number) => void;
}

const Ctx = createContext<MapOptionsCtx>({ values: {}, setValue: () => {} });

export function MapOptionsProvider({
  options,
  children,
}: {
  options?: readonly MapOptionDef[];
  children: ReactNode;
}) {
  const [values, setValues] = useState<Record<string, number>>(() =>
    Object.fromEntries((options ?? []).map((o) => [o.key, o.default])),
  );
  const ctx = useMemo<MapOptionsCtx>(
    () => ({
      values,
      setValue: (key, value) => setValues((prev) => ({ ...prev, [key]: value })),
    }),
    [values],
  );
  return <Ctx.Provider value={ctx}>{children}</Ctx.Provider>;
}

export function useMapOption(key: string, fallback: number): number {
  const { values } = useContext(Ctx);
  return values[key] ?? fallback;
}

/** Slider row per declared option. Rendered above the pitch by the workspace. */
export function MapOptionControls({
  options,
  className,
}: {
  options?: readonly MapOptionDef[];
  className?: string;
}) {
  const { values, setValue } = useContext(Ctx);
  if (!options?.length) return null;
  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-4">
        {options.map((o) => {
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
