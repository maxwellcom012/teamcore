import { queryOptions, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { getMe, type Me } from "@/lib/me.functions";
import { qk } from "@/lib/query-keys";

export const meQueryOptions = () =>
  queryOptions({
    queryKey: qk.me,
    queryFn: () => getMe(),
    staleTime: 60_000,
  });

function build(me: Me | undefined) {
  const permissionKeys = me?.permissionKeys ?? [];
  const roleKeys = me?.roleKeys ?? [];
  const activeModules = me?.activeModules ?? [];
  return {
    me,
    profile: me?.profile ?? null,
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
  const { data, isLoading, error, refetch } = useQuery(meQueryOptions());
  return { ...build(data), isLoading, error, refetch };
}

export function usePermissionsSuspense() {
  const { data, refetch } = useSuspenseQuery(meQueryOptions());
  return { ...build(data), refetch };
}
