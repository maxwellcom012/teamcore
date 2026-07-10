export const qk = {
  me: ["me"] as const,
  users: {
    all: ["users"] as const,
    list: (filters: { q?: string; status?: string; role?: string }) =>
      ["users", "list", filters] as const,
    detail: (id: string) => ["users", "detail", id] as const,
  },
  roles: {
    all: ["roles"] as const,
    list: () => ["roles", "list"] as const,
    permissions: (roleId: string) => ["roles", "permissions", roleId] as const,
    catalog: ["permissions", "catalog"] as const,
  },
  settings: {
    site: ["settings", "site"] as const,
    modules: ["settings", "modules"] as const,
  },
  seasons: ["seasons"] as const,
  preferences: ["preferences", "me"] as const,
  avatar: (path: string | null) => ["avatar-url", path] as const,
};
