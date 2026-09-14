import { describe, expect, it } from "vitest";
import {
  buildClipManifest,
  clipFileName,
  folderName,
  slug,
  uniqueFileName,
  type ClipExportRow,
} from "@/lib/video-library/clip-export";

const row = (over: Partial<ClipExportRow> = {}): ClipExportRow => ({
  order: 3,
  playerName: "Collins Okumu",
  matchLabel: "vs SHABANA FC 12 Sep",
  eventLabel: "Pass",
  outcome: "successful",
  period: "second_half",
  matchTime: "49:40",
  startMs: 2_001_000,
  endMs: 2_007_200,
  ...over,
});

describe("clip export naming", () => {
  it("names files order_player_match_event", () => {
    expect(clipFileName(row())).toBe("03_Collins-Okumu_vs-SHABANA-FC-12-Sep_Pass.mp4");
  });

  it("says so instead of inventing a player", () => {
    expect(clipFileName(row({ playerName: null }))).toContain("Unassigned");
  });

  it("keeps duplicate names unique", () => {
    const taken = new Set<string>();
    const a = uniqueFileName(taken, "01_x_y_Pass.mp4");
    const b = uniqueFileName(taken, "01_x_y_Pass.mp4");
    expect(a).not.toBe(b);
    expect(b).toBe("01_x_y_Pass-2.mp4");
  });

  it("slugs and folder-names safely", () => {
    expect(slug("Build-up / final third!!")).toBe("Build-up-final-third");
    expect(folderName("Pressing Wins")).toBe("pressing-wins");
  });

  it("reports skipped and failed clips in the manifest", () => {
    const text = buildClipManifest("Pressing Wins", [
      row({ order: 1 }),
      row({ order: 2, status: "skipped", reason: "no video timing" }),
    ]);
    expect(text).toContain("Playlist: Pressing Wins");
    expect(text).toContain("[skipped: no video timing]");
    expect(text).toContain("Clips: 1 of 2");
  });
});
