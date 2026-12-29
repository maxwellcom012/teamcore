import { mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { afterEach, describe, expect, it } from "vitest";

const { registerLibrarySource } = createRequire(import.meta.url)("../../scripts/library-source.mjs") as {
  registerLibrarySource(sources: Map<string, string>, basename: string, dependency: string): string;
};
const directories: string[] = [];
function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), "teamcore-dylib-"));
  directories.push(root);
  const cellar = path.join(root, "Cellar");
  mkdirSync(cellar);
  const library = path.join(cellar, "libcrypto.4.dylib");
  writeFileSync(library, "fixture library");
  // Directory junctions work without Windows symlink privileges too.
  const opt = path.join(root, "opt");
  symlinkSync(cellar, opt, process.platform === "win32" ? "junction" : "dir");
  return { root, library, alias: path.join(opt, "libcrypto.4.dylib") };
}
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }); });

describe("native installer packaging regressions", () => {
  it.each([false, true])("accepts a Homebrew alias regardless of encounter order (alias first: %s)", aliasFirst => {
    const { library, alias } = fixture();
    const sources = new Map<string, string>();
    const paths = aliasFirst ? [alias, library] : [library, alias];
    for (const source of paths) {
      expect(registerLibrarySource(sources, "libcrypto.4.dylib", source)).toBe(realpathSync(library));
    }
    expect(sources.size).toBe(1);
  });

  it("still rejects genuinely different libraries with the same basename", () => {
    const { root, library } = fixture();
    const other = path.join(root, "libcrypto.4.dylib");
    writeFileSync(other, "different version");
    const sources = new Map<string, string>();
    registerLibrarySource(sources, "libcrypto.4.dylib", library);
    expect(() => registerLibrarySource(sources, "libcrypto.4.dylib", other)).toThrow("Conflicting FFmpeg library libcrypto.4.dylib");
    expect(sources.get("libcrypto.4.dylib")).toBe(realpathSync(library));
  });

  it("keeps the shell plugin pinned to the exact Rust version", () => {
    const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { dependencies: Record<string, string> };
    const cargo = readFileSync(new URL("../../src-tauri/Cargo.toml", import.meta.url), "utf8");
    const rustVersion = cargo.match(/^tauri-plugin-shell\s*=\s*"=([^"]+)"/m)?.[1];
    expect(rustVersion).toBe("2.3.3");
    expect(pkg.dependencies["@tauri-apps/plugin-shell"]).toBe(rustVersion);
  });
});