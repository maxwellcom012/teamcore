import * as Menu from "@radix-ui/react-dropdown-menu";
import type { ComponentType, ReactNode } from "react";
import { ChevronDown, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ToolMenu({ label, icon: Icon, active, entries, container, onSelect, valueLabel }: {
  label: string;
  icon: ComponentType<{ className?: string }>;
  active?: string;
  entries: { tool: string; label: string; icon: ComponentType<{ className?: string }> }[];
  container: HTMLElement | null;
  onSelect: (tool: string) => void;
  valueLabel?: string;
}) {
  return (
    <Menu.Root>
      <Menu.Trigger asChild>
        <Button variant={active ? "secondary" : "ghost"} className="h-9 shrink-0 gap-1.5 px-2" aria-label={`${label} tools`} title={active ?? label}>
          {valueLabel ? <span className="text-xs tabular-nums">{valueLabel}</span> : <><Icon className="h-4 w-4" /><span className="hidden 2xl:inline">{label}</span></>}<ChevronDown className="h-3 w-3" />
        </Button>
      </Menu.Trigger>
      <Menu.Portal container={container ?? undefined}>
        <Menu.Content align="start" sideOffset={6} className="z-50 min-w-48 rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-lg" onCloseAutoFocus={(e) => e.preventDefault()}>
          <Menu.Label className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">{label}</Menu.Label>
          {entries.map(({ tool, label: name, icon: EntryIcon }) => (
            <Menu.Item key={tool} onSelect={() => onSelect(tool)} className={cn("flex cursor-default items-center gap-2 rounded-sm px-2 py-2 text-sm outline-none focus:bg-accent focus:text-accent-foreground", active === name && "bg-accent")}>
              <EntryIcon className="h-4 w-4" /><span className="flex-1">{name}</span>{active === name && <Check className="h-3.5 w-3.5" />}
            </Menu.Item>
          ))}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function ToolbarSection({ children }: { children: ReactNode }) {
  return <div className="flex shrink-0 items-center gap-0.5">{children}</div>;
}