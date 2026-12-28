import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("hardware phase isolation", () => {
  it("registers detection without calling it on startup or from export", () => {
    const main = readFileSync(new URL("../../src-tauri/src/main.rs", import.meta.url), "utf8");
    expect(main.match(/\bdetect_hardware\b/g)).toHaveLength(2); // definition + command registry
    expect(main).toMatch(/generate_handler!\[\s*detect_hardware,/);
    expect(main).not.toMatch(/detect_hardware\(app\)/);
    const command = main.slice(main.indexOf("async fn detect_hardware"), main.indexOf("#[derive(Serialize)]"));
    expect(command).toContain("spawn_blocking");
    expect(command).toContain("app_cache_dir()");
    expect(command).not.toContain("make_proxy");
    expect(command).not.toContain("convert_sequence_to_mp4");
  });
});