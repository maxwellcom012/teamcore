// Shared authorization for source listing and byte streaming. Permission keys
// held by players (notably video_library.view) never qualify as staff access.
export const STAFF_VIDEO_PERMISSIONS = [
  "match_analysis.view",
  "match_analysis.manage",
  "match_analysis.review",
  "match_analysis.tag",
  "video_library.view",
  "video_library.download",
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function hasStaffVideoAccess(db: any, userId: string): Promise<boolean> {
  let staff = false;
  for (const key of ["admin", "coach", "analyst", "staff"]) {
    const { data, error } = await db.rpc("has_role", { _user_id: userId, _role_key: key });
    if (error) throw new Error("Authorization unavailable");
    if (data) {
      staff = true;
      break;
    }
  }
  if (!staff) return false;
  for (const key of STAFF_VIDEO_PERMISSIONS) {
    const { data, error } = await db.rpc("has_permission", {
      _user_id: userId,
      _permission_key: key,
    });
    if (error) throw new Error("Authorization unavailable");
    if (data) return true;
  }
  return false;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function requirePlayerMatchAccess(db: any, userId: string, matchId: string) {
  const { data, error } = await db.rpc("player_match_access", {
    _user_id: userId,
    _match_id: matchId,
  });
  if (error || data !== true) throw new Error("Forbidden: match is not available to your account.");
}
