/**
 * Server-side permission gate for use inside `createServerFn` handlers.
 * Throws if the caller does not hold the given permission key(s).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function requirePermission(supabase: any, userId: string, key: string) {
  const { data, error } = await supabase.rpc("has_permission", {
    _user_id: userId,
    _permission_key: key,
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error(`Forbidden: missing permission "${key}"`);
}

export async function requireAnyPermission(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  userId: string,
  keys: string[],
) {
  for (const key of keys) {
    const { data, error } = await supabase.rpc("has_permission", {
      _user_id: userId,
      _permission_key: key,
    });
    if (error) throw new Error(error.message);
    if (data) return;
  }
  throw new Error(`Forbidden: missing one of [${keys.join(", ")}]`);
}
