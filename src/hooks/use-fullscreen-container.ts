import { useEffect, useState } from "react";

/** Portal target that stays visible in browser fullscreen (top layer). */
export function useFullscreenContainer(): HTMLElement | undefined {
  const [el, setEl] = useState<HTMLElement | undefined>(undefined);
  useEffect(() => {
    const on = () => setEl((document.fullscreenElement as HTMLElement | null) ?? undefined);
    on();
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  return el;
}
