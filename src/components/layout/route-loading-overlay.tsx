import { useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useClubBranding } from "@/hooks/use-club-branding";

/**
 * Shows the app logo with "Loading now…" while a page change takes longer
 * than a short delay, so fast navigations never flash an overlay.
 */
export function RouteLoadingOverlay() {
  const pending = useRouterState({ select: (s) => s.status === "pending" || s.isLoading });
  const branding = useClubBranding();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!pending) {
      setShow(false);
      return;
    }
    const t = setTimeout(() => setShow(true), 250);
    return () => clearTimeout(t);
  }, [pending]);

  if (!show) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[9000] flex items-center justify-center bg-background/70 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div className="flex flex-col items-center gap-3">
        <div className="relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-gradient-pitch shadow-glow">
          {branding.logoUrl ? (
            <img src={branding.logoUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="font-display text-xl font-bold text-primary-foreground">TC</span>
          )}
          <span className="pointer-events-none absolute inset-0 animate-splash-pulse rounded-2xl ring-2 ring-primary/40" />
        </div>
        <p className="text-sm font-medium tracking-wide text-foreground">Loading now…</p>
      </div>
    </div>
  );
}
