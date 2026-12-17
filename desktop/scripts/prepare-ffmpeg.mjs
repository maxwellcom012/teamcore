import { copyFileSync, chmodSync, mkdirSync, existsSync } from "node:fs";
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

// Tauri preserves these resources inside Contents/Resources/ffmpeg-libs on macOS.
const libraries = path.join(root, "src-tauri", "ffmpeg-libs");
mkdirSync(libraries, { recursive: true });
const visited = new Set();
const librarySources = new Map();
function macDependencies(file) {
  return execFileSync("otool", ["-L", file], { encoding: "utf8" }).split(/\r?\n/).slice(1)
    .map(line => line.trim().split(" (compatibility")[0]).filter(Boolean);
}
function resolveLibrary(reference, source) {
  const candidate = reference.replace("@loader_path", path.dirname(source));
  if (path.isAbsolute(candidate) && existsSync(candidate)) return candidate;
  if (reference.startsWith("@rpath/")) {
    const commands = execFileSync("otool", ["-l", source], { encoding: "utf8" });
    const rpaths = [...commands.matchAll(/cmd LC_RPATH\s+cmdsize \d+\s+path (.+?) \(offset/g)].map(match => match[1]);
    for (const rpath of rpaths) {
      const resolved = path.join(rpath.replace("@loader_path", path.dirname(source)), reference.slice(7));
      if (existsSync(resolved)) return resolved;
    }
  }
  throw new Error(`Cannot resolve FFmpeg library ${reference} from ${source}`);
}
function bundleMacDependencies(source, destination, isExecutable) {
  if (visited.has(destination)) return;
  visited.add(destination);
  for (const reference of macDependencies(source)) {
    if (reference.startsWith("/usr/lib/") || reference.startsWith("/System/Library/")) continue;
    if (!isExecutable && path.basename(reference) === path.basename(source)) continue;
    const dependency = resolveLibrary(reference, source);
    if (dependency === source) continue; // dylib's own install ID
    const basename = path.basename(dependency);
    const previous = librarySources.get(basename);
    if (previous && previous !== dependency) throw new Error(`Conflicting FFmpeg library ${basename}`);
    librarySources.set(basename, dependency);
    const target = path.join(libraries, basename);
    if (!existsSync(target)) { copyFileSync(dependency, target); chmodSync(target, 0o755); }
    bundleMacDependencies(dependency, target, false);
    const rewritten = isExecutable ? `@executable_path/../Resources/ffmpeg-libs/${basename}` : `@loader_path/${basename}`;
    execFileSync("install_name_tool", ["-change", reference, rewritten, destination]);
  }
  if (!isExecutable) execFileSync("install_name_tool", ["-id", `@loader_path/${path.basename(destination)}`, destination]);
  // Re-sign after loader rewrites so Apple Silicon accepts the modified Mach-O files.
  execFileSync("codesign", ["--force", "--sign", "-", destination]);
}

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
  if (process.platform === "darwin") bundleMacDependencies(source, destination, true);
  console.log(`Bundled ${name}: ${path.basename(destination)}`);
}
