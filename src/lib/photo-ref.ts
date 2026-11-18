/**
 * One shared photo for a player and their linked account.
 * A stored pointer is either a plain path in its "home" bucket, or
 * "<bucket>:<path>" when it points at the other bucket.
 */
export type PhotoBucket = "player-photos" | "avatars";

export function parsePhotoRef(ref: string, home: PhotoBucket): { bucket: PhotoBucket; path: string } {
  for (const b of ["player-photos", "avatars"] as const) {
    if (ref.startsWith(`${b}:`)) return { bucket: b, path: ref.slice(b.length + 1) };
  }
  return { bucket: home, path: ref };
}

/** Pointer to store in the *other* table so both sides show the same file. */
export function crossRef(bucket: PhotoBucket, path: string): string {
  return `${bucket}:${path}`;
}
