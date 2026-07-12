import { useEffect } from "react";
import { useClubBranding } from "@/hooks/use-club-branding";

/** Applies the club theme to <html data-theme="..."> */
export function ThemeApplier() {
  const { theme } = useClubBranding();
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);
  return null;
}
