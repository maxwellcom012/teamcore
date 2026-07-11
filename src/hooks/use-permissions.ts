import { useEffect, useState } from "react";
import { queryOptions, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { getMe, type Me } from "@/lib/me.functions";
import { qk } from "@/lib/query-keys";
import { supabase } from "@/integrations/supabase/client";

export const meQueryOptions = () =>
  queryOptions({
    queryKey: qk.me,
    queryFn: () => getMe(),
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
  return { ...build(data), isLoading, error, refetch };
}

export function usePermissionsSuspense() {
  const { data, refetch } = useSuspenseQuery(meQueryOptions());
  return { ...build(data), refetch };
}
