import type { ReactNode } from "react";
import { usePermissions } from "@/hooks/use-permissions";

interface PermissionGateProps {
  permission?: string | string[];
  module?: string;
  fallback?: ReactNode;
  children: ReactNode;
}

export function PermissionGate({
  permission,
  module,
  fallback = null,
  children,
}: PermissionGateProps) {
  const { hasPermission, isModuleActive, isLoading } = usePermissions();
  if (isLoading) return null;

  if (permission) {
    const required = Array.isArray(permission) ? permission : [permission];
    if (!required.some((p) => hasPermission(p))) return <>{fallback}</>;
  }
  if (module && !isModuleActive(module)) return <>{fallback}</>;
  return <>{children}</>;
}
