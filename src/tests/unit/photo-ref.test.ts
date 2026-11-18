import { describe, expect, it } from "vitest";
import { crossRef, parsePhotoRef } from "@/lib/photo-ref";

describe("shared player/account photo pointer", () => {
  it("plain path stays in its home bucket", () => {
    expect(parsePhotoRef("p1/photo.webp", "player-photos")).toEqual({ bucket: "player-photos", path: "p1/photo.webp" });
  });
  it("admin-uploaded photo is read from player-photos on the account side", () => {
    expect(parsePhotoRef(crossRef("player-photos", "p1/x.webp"), "avatars")).toEqual({ bucket: "player-photos", path: "p1/x.webp" });
  });
  it("player-uploaded photo is read from avatars on the squad side", () => {
    expect(parsePhotoRef(crossRef("avatars", "u1/a.webp"), "player-photos")).toEqual({ bucket: "avatars", path: "u1/a.webp" });
  });
});
