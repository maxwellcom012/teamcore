import { useEffect, useState } from "react";
import { outboxCount } from "@/lib/offline/attendance-outbox";

/**
 * Reactive online + outbox status for UI badges.
 * Polls the outbox every 2s (cheap: IndexedDB count).
 */
export function useSyncStatus() {
  const [online, setOnline] = useState(
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [pending, setPending] = useState(0);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function tick() {
      const n = await outboxCount();
      if (!cancelled) setPending(n);
    }
    void tick();
    const id = window.setInterval(tick, 2000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  return { online, pending };
}
