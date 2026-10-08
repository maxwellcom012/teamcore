import { useEffect, useState } from "react";
import { useClubBranding, useClubBrandingReady } from "@/hooks/use-club-branding";
import { AnimatedSlogan } from "@/components/common/animated-slogan";

/**
 * Full-screen splash shown briefly on first mount. Displays the club logo,
 * the club name, and a subtle motion effect. Fades out after ~1.1s.
 */
export function SplashScreen() {
  const branding = useClubBranding();
  const ready = useClubBrandingReady();
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);
  // Wait (max 2.5s) for the logo image itself to load before showing the splash.
  const [logoReady, setLogoReady] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (!branding.logoUrl) {
      setLogoReady(true);
      return;
    }
    const img = new Image();
    const done = () => setLogoReady(true);
    img.onload = done;
    img.onerror = done;
    img.src = branding.logoUrl;
    if (img.complete) done();
    const t = setTimeout(done, 2500);
    return () => clearTimeout(t);
  }, [ready, branding.logoUrl]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!ready || !logoReady) return;
    const key = "teamcore.splash.shownAt";
    if (typeof window === "undefined") return;
    try {
      const last = Number(sessionStorage.getItem(key) || 0);
      if (Date.now() - last < 5 * 60_000) {
        setVisible(false);
        return;
      }
      sessionStorage.setItem(key, String(Date.now()));
    } catch {
      /* ignore */
    }
    const fadeTimer = setTimeout(() => setFading(true), 1100);
    const hideTimer = setTimeout(() => setVisible(false), 1700);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, [ready, logoReady]);

  // Avoid SSR/client hydration mismatch: render nothing on the server pass.
  if (!mounted) return null;
  if (!visible) return null;
  if (!ready || !logoReady) return null;

  const initials = (branding.name || "TC")
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 3)
    .toUpperCase();

  return (
    <div
      aria-hidden
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-background transition-opacity duration-500 ${
        fading ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <div className="flex flex-col items-center gap-4 animate-splash-in">
        <div className="relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-3xl bg-gradient-pitch shadow-glow">
          {branding.logoUrl ? (
            <img
              src={branding.logoUrl}
              alt={branding.name}
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="font-display text-3xl font-bold text-primary-foreground">
              {initials}
            </span>
          )}
          <span className="pointer-events-none absolute inset-0 animate-splash-pulse rounded-3xl ring-2 ring-primary/40" />
        </div>
        <div className="text-center">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">
            {branding.name}
          </h1>
          <p className="mt-1 text-xs uppercase tracking-[0.25em] text-muted-foreground">
            {branding.tagline}
          </p>
          <AnimatedSlogan className="mt-3 text-sm tracking-[0.35em]">
            {branding.slogan}
          </AnimatedSlogan>
        </div>
        <div className="mt-2 flex gap-1.5">
          <span
            className="h-1.5 w-1.5 animate-splash-dot rounded-full bg-primary"
            style={{ animationDelay: "0ms" }}
          />
          <span
            className="h-1.5 w-1.5 animate-splash-dot rounded-full bg-primary"
            style={{ animationDelay: "150ms" }}
          />
          <span
            className="h-1.5 w-1.5 animate-splash-dot rounded-full bg-primary"
            style={{ animationDelay: "300ms" }}
          />
        </div>
      </div>
    </div>
  );
}
