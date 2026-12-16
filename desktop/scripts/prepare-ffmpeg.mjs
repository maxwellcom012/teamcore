import { copyFileSync, chmodSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const triples = {
  "darwin-arm64": "aarch64-apple-darwin",
  "darwin-x64": "x86_64-apple-darwin",
  "linux-x64": "x86_64-unknown-linux-gnu",
  "win32-x64": "x86_64-pc-windows-msvc",
};

const triple = process.env.TAURI_TARGET_TRIPLE || triples[`${process.platform}-${process.arch}`];
if (!triple) throw new Error(`No FFmpeg sidecar target for ${process.platform}/${process.arch}`);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.join(root, "src-tauri", "binaries");
mkdirSync(output, { recursive: true });

for (const name of ["ffmpeg", "ffprobe"]) {
  const executable = process.platform === "win32" ? `${name}.exe` : name;
  const locator = process.platform === "win32" ? "where" : "which";
  const source = execFileSync(locator, [executable], { encoding: "utf8" })
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);
  if (!source) throw new Error(`${executable} was not found on PATH`);
  const suffix = process.platform === "win32" ? ".exe" : "";
  const destination = path.join(output, `${name}-${triple}${suffix}`);
  copyFileSync(source, destination);
  if (process.platform !== "win32") chmodSync(destination, 0o755);
  console.log(`Bundled ${name}: ${path.basename(destination)}`);
}
