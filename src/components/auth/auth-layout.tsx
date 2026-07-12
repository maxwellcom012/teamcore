import type { ReactNode } from "react";
import { useClubBranding, useClubBrandingReady } from "@/hooks/use-club-branding";

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  const { name, tagline, logoUrl } = useClubBranding();
  const ready = useClubBrandingReady();
  if (!ready) {
    return <div className="min-h-screen bg-background" aria-hidden />;
  }
  const initials = (name || "TC")
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 3)
    .toUpperCase();

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-4">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.05]"
        style={{
          backgroundImage:
            "repeating-linear-gradient(90deg, transparent 0 80px, oklch(1 0 0) 80px 81px)",
        }}
      />
      <div
        className="pointer-events-none absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full opacity-30 blur-3xl"
        style={{ background: "var(--gradient-pitch)" }}
      />

      <div className="relative w-full max-w-md">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl bg-gradient-pitch shadow-glow">
            {logoUrl ? (
              <img src={logoUrl} alt={name} className="h-full w-full object-cover" />
            ) : (
              <span className="font-display text-xl font-bold text-primary-foreground">
                {initials}
              </span>
            )}
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight">{name}</h1>
            <p className="text-xs uppercase tracking-widest text-muted-foreground">{tagline}</p>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-card md:p-8">
          <div className="mb-6 flex flex-col gap-1">
            <h2 className="font-display text-xl font-semibold">{title}</h2>
            <p className="text-sm text-muted-foreground">{subtitle}</p>
          </div>
          {children}
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} {name}. All rights reserved.
        </p>
      </div>
    </div>
  );
}
