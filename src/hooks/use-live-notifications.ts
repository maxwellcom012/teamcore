// Keeps the notification inbox live: a realtime channel on the caller's own
// notification rows, plus a slow poll as a fallback for offline/blocked
// websockets. Nothing is invented here — it only refetches the existing list.

import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { qk } from "@/lib/query-keys";
import { listMyNotifications, type MyNotification } from "@/lib/notifications.functions";

export function useMyNotifications(enabled: boolean, live = false) {
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: qk.notifications.mine,
    queryFn: () => listMyNotifications(),
    enabled,
    // Fallback for environments where the realtime socket cannot connect.
    refetchInterval: enabled ? 60_000 : false,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (!enabled || !live) return;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;

    void supabase.auth.getUser().then(({ data }) => {
      const userId = data.user?.id;
      if (!userId || cancelled) return;
      channel = supabase
        .channel(`notifications-${userId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: `recipient_user_id=eq.${userId}`,
          },
          () => {
            void qc.invalidateQueries({ queryKey: qk.notifications.all });
          },
        )
        .subscribe();
    });

    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [enabled, live, qc]);

  const items: MyNotification[] = query.data ?? [];
  return {
    ...query,
    items,
    unreadCount: items.filter((n) => !n.opened_at && !n.archived_at).length,
  };
}
