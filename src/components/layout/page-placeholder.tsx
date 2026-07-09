import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

interface PagePlaceholderProps {
  title: string;
  description: string;
  icon: LucideIcon;
  eyebrow?: string;
}

export function PagePlaceholder({
  title,
  description,
  icon: Icon,
  eyebrow,
}: PagePlaceholderProps) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        {eyebrow && (
          <span className="text-xs font-semibold uppercase tracking-wider text-primary">
            {eyebrow}
          </span>
        )}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight md:text-3xl">
              {title}
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              {description}
            </p>
          </div>
          <Button className="shrink-0" disabled>
            Coming soon
          </Button>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-surface p-10 shadow-card">
        <div className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              "repeating-linear-gradient(90deg, transparent 0 60px, oklch(1 0 0 / 1) 60px 61px)",
          }}
        />
        <div className="relative flex flex-col items-center gap-4 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-pitch shadow-glow">
            <Icon className="h-7 w-7 text-primary-foreground" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold">{title} module</h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              This section is scaffolded and ready. Functionality will be wired up in a
              later iteration.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
