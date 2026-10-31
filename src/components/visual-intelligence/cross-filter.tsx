// Reusable cross-filter pattern for Visual Football Intelligence workspaces.
//
// One selection object per workspace; every linked view reads from it and
// writes to it. Views never hold their own filtered copy of the data — they
// receive records already filtered by the shared selection (optionally
// skipping their own dimension, so a chart can still show its siblings).

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface CrossFilter<S extends object> {
  selection: S;
  /** Sets the key, or clears it when the same value is chosen again. */
  toggle: <K extends keyof S>(key: K, value: S[K]) => void;
  set: (patch: Partial<S>) => void;
  clear: (...keys: (keyof S)[]) => void;
  reset: () => void;
  active: number;
}

export function useCrossFilterState<S extends object>(initial: S): CrossFilter<S> {
  const [selection, setSelection] = useState<S>(initial);
  const toggle = useCallback(<K extends keyof S>(key: K, value: S[K]) => {
    setSelection((s) => {
      const next = { ...s };
      if (s[key] === value) delete next[key];
      else next[key] = value;
      return next;
    });
  }, []);
  const set = useCallback((patch: Partial<S>) => setSelection((s) => ({ ...s, ...patch })), []);
  const clear = useCallback((...keys: (keyof S)[]) => {
    setSelection((s) => {
      const next = { ...s };
      for (const k of keys) delete next[k];
      return next;
    });
  }, []);
  const reset = useCallback(() => setSelection(initial), [initial]);
  const active = Object.values(selection).filter((v) => v !== undefined).length;
  return useMemo(() => ({ selection, toggle, set, clear, reset, active }), [selection, toggle, set, clear, reset, active]);
}

export function makeCrossFilterContext<V>() {
  const Ctx = createContext<V | null>(null);
  const Provider = ({ value, children }: { value: V; children: ReactNode }) => (
    <Ctx.Provider value={value}>{children}</Ctx.Provider>
  );
  const use = () => {
    const v = useContext(Ctx);
    if (!v) throw new Error("Cross-filter context missing");
    return v;
  };
  return { Provider, use };
}

export interface Chip {
  key: string;
  label: string;
  onClear: () => void;
}

export function SelectionChips({ chips, onReset }: { chips: Chip[]; onReset: () => void }) {
  if (chips.length === 0) {
    return <div className="text-xs text-muted-foreground">Click a zone, reason, player, period or outcome to filter every view.</div>;
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-live="polite">
      {chips.map((c) => (
        <button
          key={c.key}
          type="button"
          onClick={c.onClear}
          className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-foreground hover:bg-primary/20"
          aria-label={`Remove filter ${c.label}`}
        >
          {c.label}
          <X className="h-3 w-3" aria-hidden />
        </button>
      ))}
      <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={onReset}>
        Reset all
      </Button>
    </div>
  );
}
