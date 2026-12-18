import { copyFileSync, chmodSync, mkdirSync, existsSync, readdirSync, statSync, writeFileSync } from "node:fs";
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
// Keeps the bundled resource folder non-empty on platforms with self-contained FFmpeg builds.
writeFileSync(path.join(libraries, "README.txt"), "Shared libraries required by the bundled FFmpeg tools.\n");

// Chocolatey puts small launcher shims on PATH that only work on the build machine;
// the installer must ship the real program, so look it up inside the package folder.
const MIN_REAL_BINARY_BYTES = 1024 * 1024;
function findLargest(directory, filename) {
  let best = null;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      const nested = findLargest(full, filename);
      if (nested && (!best || nested.size > best.size)) best = nested;
    } else if (entry.name.toLowerCase() === filename.toLowerCase()) {
      const size = statSync(full).size;
      if (!best || size > best.size) best = { file: full, size };
    }
  }
  return best;
}
function resolveWindowsBinary(found, executable) {
  if (statSync(found).size >= MIN_REAL_BINARY_BYTES) return found;
  const chocolatey = process.env.ChocolateyInstall || "C:\\ProgramData\\chocolatey";
  const packages = path.join(chocolatey, "lib");
  let best = null;
  if (existsSync(packages)) {
    for (const entry of readdirSync(packages, { withFileTypes: true })) {
      if (!entry.isDirectory() || !entry.name.toLowerCase().startsWith("ffmpeg")) continue;
      const candidate = findLargest(path.join(packages, entry.name), executable);
      if (candidate && (!best || candidate.size > best.size)) best = candidate;
    }
  }
  if (!best || best.size < MIN_REAL_BINARY_BYTES) {
    throw new Error(`${executable} on PATH is a launcher shim and the real program was not found`);
  }
  return best.file;
}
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
  const located = execFileSync(locator, [executable], { encoding: "utf8" })
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);
  if (!located) throw new Error(`${executable} was not found on PATH`);
  const source = process.platform === "win32" ? resolveWindowsBinary(located, executable) : located;
  const suffix = process.platform === "win32" ? ".exe" : "";
  const destination = path.join(output, `${name}-${triple}${suffix}`);
  copyFileSync(source, destination);
  if (process.platform !== "win32") chmodSync(destination, 0o755);
  if (process.platform === "darwin") bundleMacDependencies(source, destination, true);
  console.log(`Bundled ${name}: ${path.basename(destination)}`);
}
