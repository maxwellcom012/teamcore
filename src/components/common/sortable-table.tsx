// Reusable client-side sorting for list tables.
// Usage:
//   const sort = useTableSort<Row>("full_name", "asc");
//   const rows = sort.apply(data.rows, {
//     full_name: (r) => r.full_name,
//     score: (r) => r.score,
//   });
//   <SortableHead sort={sort} field="full_name">Player</SortableHead>

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

import { TableHead } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export type SortDir = "asc" | "desc";

type SortValue = string | number | boolean | null | undefined;

export interface TableSort<F extends string = string> {
  field: F;
  dir: SortDir;
  toggle: (field: F) => void;
  apply: <T>(rows: readonly T[], accessors: Partial<Record<F, (row: T) => SortValue>>) => T[];
}

function compare(a: SortValue, b: SortValue): number {
  const an = a == null || a === "" ? null : a;
  const bn = b == null || b === "" ? null : b;
  if (an === null && bn === null) return 0;
  if (an === null) return 1; // nulls always last
  if (bn === null) return -1;
  if (typeof an === "number" && typeof bn === "number") return an - bn;
  if (typeof an === "boolean" && typeof bn === "boolean") return Number(an) - Number(bn);
  return String(an).localeCompare(String(bn), undefined, { numeric: true, sensitivity: "base" });
}

export function useTableSort<F extends string = string>(
  defaultField: F,
  defaultDir: SortDir = "asc",
): TableSort<F> {
  const [field, setField] = useState<F>(defaultField);
  const [dir, setDir] = useState<SortDir>(defaultDir);

  const toggle = useCallback(
    (next: F) => {
      setField((cur) => {
        if (cur === next) {
          setDir((d) => (d === "asc" ? "desc" : "asc"));
          return cur;
        }
        setDir("asc");
        return next;
      });
    },
    [],
  );

  const apply = useCallback(
    <T,>(rows: readonly T[], accessors: Partial<Record<F, (row: T) => SortValue>>): T[] => {
      const get = accessors[field];
      const copy = [...rows];
      if (!get) return copy;
      const sign = dir === "asc" ? 1 : -1;
      return copy.sort((a, b) => {
        const c = compare(get(a), get(b));
        // keep nulls last regardless of direction
        const av = get(a);
        const bv = get(b);
        const aNull = av == null || av === "";
        const bNull = bv == null || bv === "";
        if (aNull !== bNull) return aNull ? 1 : -1;
        return c * sign;
      });
    },
    [field, dir],
  );

  return useMemo(() => ({ field, dir, toggle, apply }), [field, dir, toggle, apply]);
}

export interface SortableHeadProps<F extends string> {
  sort: TableSort<F>;
  field: F;
  children: ReactNode;
  className?: string;
  align?: "left" | "right";
}

export function SortableHead<F extends string>({
  sort,
  field,
  children,
  className,
  align = "left",
}: SortableHeadProps<F>) {
  const active = sort.field === field;
  return (
    <TableHead className={cn(align === "right" && "text-right", className)}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          sort.toggle(field);
        }}
        className={cn(
          "inline-flex items-center gap-1 select-none rounded px-1 -mx-1 text-left transition-colors hover:text-foreground",
          active ? "text-foreground font-medium" : "text-muted-foreground",
          align === "right" && "ml-auto",
        )}
        aria-label={`Sort by ${typeof children === "string" ? children : field}`}
      >
        {children}
        {!active ? (
          <ArrowUpDown className="h-3 w-3 opacity-50" />
        ) : sort.dir === "asc" ? (
          <ArrowUp className="h-3 w-3" />
        ) : (
          <ArrowDown className="h-3 w-3" />
        )}
      </button>
    </TableHead>
  );
}
