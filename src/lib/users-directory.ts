export type UserDirectoryFilters = {
  q?: string;
  status?: string;
  role?: string;
  accountType?: string;
  page?: number;
  pageSize?: number;
  sort?: string;
};

export function normalizeUserFilters(input: UserDirectoryFilters) {
  return {
    q: (input.q ?? "").trim().slice(0, 200),
    status: ["active", "invited", "suspended", "archived"].includes(input.status ?? "") ? input.status : "all",
    role: input.role || "all",
    accountType: ["staff", "players", "pending", "archived"].includes(input.accountType ?? "") ? input.accountType : "all",
    page: Number.isFinite(input.page) ? Math.max(1, Math.min(100000, Math.floor(input.page ?? 1))) : 1,
    pageSize: [10, 25, 50].includes(input.pageSize ?? 25) ? input.pageSize ?? 25 : 25,
    sort: ["name", "last_login"].includes(input.sort ?? "") ? input.sort : "newest",
  };
}

export function assertAccountRemoval(callerId: string, targetId: string, isAdmin: boolean, otherActiveAdmins: number) {
  if (callerId === targetId) throw new Error("You cannot remove access to your own account.");
  if (isAdmin && otherActiveAdmins === 0) throw new Error("Cannot remove the last active administrator.");
}

export function assertPermanentDeletion(dependencies: { table: string; count: number }[]) {
  if (dependencies.some((d) => d.count > 0)) {
    throw new Error("This account has linked records. Archive it or remove its login to preserve team history.");
  }
}