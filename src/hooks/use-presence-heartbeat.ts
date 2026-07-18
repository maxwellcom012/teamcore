import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Fires a presence heartbeat to the server:
 * - once at mount,
 * - whenever the tab becomes visible,
 * - and at most once per 60s while the tab stays open.
 *
 * Silently skipped in Lovable preview/dev.
 */
export function usePresenceHeartbeat() {
  const lastSent = useRef(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const host = window.location.hostname;
    const inPreview =
      host.startsWith("id-preview--") ||
      host.startsWith("preview--") ||
      host.endsWith(".lovableproject.com") ||
      host === "lovableproject.com" ||
      host.endsWith(".lovableproject-dev.com");
    if (inPreview || !import.meta.env.PROD) return;

    let cancelled = false;

    async function ping() {
      const now = Date.now();
      if (now - lastSent.current < 60_000) return;
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (!token) return;
        lastSent.current = now;
        await fetch("/api/public/hooks/presence-heartbeat", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            user_agent: navigator.userAgent,
            platform: navigator.platform,
          }),
          keepalive: true,
        });
      } catch {
        /* best-effort */
      }
    }

    ping();
    const interval = window.setInterval(() => {
      if (!cancelled && document.visibilityState === "visible") void ping();
    }, 5 * 60_000);
    const onVis = () => {
      if (document.visibilityState === "visible") void ping();
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);
}
