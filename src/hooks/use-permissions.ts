import { useEffect, useState } from "react";
import { queryOptions, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { getMe, type Me } from "@/lib/me.functions";
import { qk } from "@/lib/query-keys";
import { supabase } from "@/integrations/supabase/client";

export const OFFLINE_ME_STORAGE_KEY = "SHABANA_FC_OFFLINE_ME";

export function readOfflineMe(): Me | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = window.localStorage.getItem(OFFLINE_ME_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Me) : undefined;
  } catch {
    return undefined;
  }
}

function writeOfflineMe(me: Me | undefined) {
  if (typeof window === "undefined" || !me) return;
  try {
    window.localStorage.setItem(OFFLINE_ME_STORAGE_KEY, JSON.stringify(me));
  } catch {
    // Storage can be unavailable/private; the app still works online.
  }
}

export const meQueryOptions = () =>
  queryOptions({
    queryKey: qk.me,
    queryFn: async () => {
      const offline = typeof navigator !== "undefined" && navigator.onLine === false;
      if (offline) {
        const cached = readOfflineMe();
        if (cached) return cached;
      }
      const me = await getMe();
      writeOfflineMe(me);
      return me;
    },
    staleTime: 60_000,
    retry: false,
  });

function useHasSession() {
  const [hasSession, setHasSession] = useState<boolean>(false);
  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) setHasSession(!!data.session);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setHasSession(!!session);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);
  return hasSession;
}

function build(me: Me | undefined) {
  const permissionKeys = me?.permissionKeys ?? [];
  const roleKeys = me?.roleKeys ?? [];
  const activeModules = me?.activeModules ?? [];
  return {
    me,
    profile: me?.profile ?? null,
    player: me?.player ?? null,
    permissionKeys,
    roleKeys,
    activeModules,
    currentSeason: me?.currentSeason ?? null,
    hasPermission: (key: string) => permissionKeys.includes(key),
    hasAnyPermission: (keys: string[]) => keys.some((k) => permissionKeys.includes(k)),
    hasRole: (key: string) => roleKeys.includes(key),
    isModuleActive: (m: string) => activeModules.includes(m),
  };
}

export function usePermissions() {
  const hasSession = useHasSession();
  const { data, isLoading, error, refetch } = useQuery({
    ...meQueryOptions(),
    enabled: hasSession,
  });
  const offlineData = data ?? readOfflineMe();
  return { ...build(offlineData), isLoading: isLoading && !offlineData, error, refetch };
}

export function usePermissionsSuspense() {
  const { data, refetch } = useSuspenseQuery(meQueryOptions());
  return { ...build(data), refetch };
}
