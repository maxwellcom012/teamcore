// Header for a dashboard view. Presentation only.
export interface DashboardHeaderProps {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  generatedAt?: string;
}

export function DashboardHeader({
  title,
  subtitle,
  eyebrow,
  generatedAt,
}: DashboardHeaderProps) {
  return (
    <header className="flex flex-col gap-1">
      {eyebrow ? (
        <span className="text-xs font-semibold uppercase tracking-wider text-primary">
          {eyebrow}
        </span>
      ) : null}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 sm:flex sm:items-baseline sm:justify-between">
        <h1 className="truncate font-display text-2xl font-bold tracking-tight md:text-3xl">
          {title}
        </h1>
        {generatedAt ? (
          <span className="shrink-0 text-xs text-muted-foreground">
            {new Date(generatedAt).toLocaleString()}
          </span>
        ) : null}
      </div>
      {subtitle ? (
        <p className="text-sm text-muted-foreground">{subtitle}</p>
      ) : null}
    </header>
  );
}
