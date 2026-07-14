import { supabase } from "@/integrations/supabase/client";

/**
 * Proactively refresh the Supabase session:
 * - on window focus / tab visibility change
 * - every 30 minutes while the app is open
 *
 * This keeps the refresh token "recently used" so iOS Safari / PWA
 * storage isn't wiped by ITP (7-day inactive cap), and mitigates
 * background token expiry.
 */
export function startSessionKeepalive(): () => void {
  if (typeof window === "undefined") return () => {};

  let disposed = false;

  async function tryRefresh() {
    if (disposed) return;
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return;
      // Only refresh if token expires within the next 10 minutes.
      const expiresAt = (data.session.expires_at ?? 0) * 1000;
      const tenMinutes = 10 * 60 * 1000;
      if (expiresAt - Date.now() < tenMinutes) {
        await supabase.auth.refreshSession();
      }
    } catch {
      // ignore transient errors
    }
  }

  const onVisibility = () => {
    if (document.visibilityState === "visible") void tryRefresh();
  };
  const onFocus = () => void tryRefresh();

  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("focus", onFocus);
  const interval = window.setInterval(() => void tryRefresh(), 30 * 60 * 1000);

  // Kick once on start
  void tryRefresh();

  return () => {
    disposed = true;
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("focus", onFocus);
    window.clearInterval(interval);
  };
}
