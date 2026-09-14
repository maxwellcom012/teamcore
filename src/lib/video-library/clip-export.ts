// Video Library — pure naming and manifest helpers for clip downloads.
//
// Nothing here touches video: it only turns a resolved clip into the file name
// and the text line that go inside the downloaded folder.

export interface ClipExportRow {
  /** 1-based position in the playlist. */
  order: number;
  playerName: string | null;
  matchLabel: string;
  eventLabel: string;
  outcome?: string | null;
  period?: string | null;
  /** Match clock, e.g. "49:40". */
  matchTime?: string | null;
  /** Video window actually cut, in milliseconds. */
  startMs?: number | null;
  endMs?: number | null;
  status?: "ready" | "skipped" | "failed";
  reason?: string | null;
}

export function slug(value: string): string {
  return (
    value
      .normalize("NFKD")
      .replace(/[^\w\s-]+/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .replace(/-{2,}/g, "-")
      .slice(0, 60) || "unknown"
  );
}

/** `01_Collins-Okumu_TEST-vs-SHABANA-FC_Pass.mp4` */
export function clipFileName(row: ClipExportRow, extension = "mp4"): string {
  const order = String(Math.max(1, Math.round(row.order))).padStart(2, "0");
  const parts = [
    order,
    slug(row.playerName ?? "Unassigned"),
    slug(row.matchLabel),
    slug(row.eventLabel),
  ];
  return `${parts.join("_")}.${extension}`;
}

/** Keeps names unique when two moments share player, match and event type. */
export function uniqueFileName(taken: Set<string>, name: string): string {
  if (!taken.has(name)) {
    taken.add(name);
    return name;
  }
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  let n = 2;
  let candidate = `${base}-${n}${ext}`;
  while (taken.has(candidate)) {
    n += 1;
    candidate = `${base}-${n}${ext}`;
  }
  taken.add(candidate);
  return candidate;
}

export function folderName(playlistName: string): string {
  return slug(playlistName).toLowerCase();
}

const ms = (v: number | null | undefined): string => {
  if (v == null || !Number.isFinite(v)) return "--:--";
  const total = Math.max(0, Math.round(v / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

/** Plain-text clip list shipped inside the ZIP for editing software. */
export function buildClipManifest(playlistName: string, rows: readonly ClipExportRow[]): string {
  const lines = [
    `Playlist: ${playlistName}`,
    `Exported: ${new Date().toISOString()}`,
    `Clips: ${rows.filter((r) => r.status !== "skipped" && r.status !== "failed").length} of ${rows.length}`,
    "",
  ];
  for (const r of rows) {
    const file = clipFileName(r);
    const state =
      r.status === "skipped" || r.status === "failed"
        ? ` [${r.status}${r.reason ? `: ${r.reason}` : ""}]`
        : "";
    lines.push(
      `${String(r.order).padStart(2, "0")}. ${file}${state}`,
      `    Player: ${r.playerName ?? "Unassigned"}`,
      `    Match: ${r.matchLabel}`,
      `    Event: ${r.eventLabel}${r.outcome ? ` (${r.outcome.replace(/_/g, " ")})` : ""}`,
      `    Period: ${r.period ? r.period.replace(/_/g, " ") : "not recorded"} · Match time: ${r.matchTime ?? "not recorded"}`,
      `    Video window: ${ms(r.startMs)} – ${ms(r.endMs)}`,
      "",
    );
  }
  return lines.join("\n");
}
