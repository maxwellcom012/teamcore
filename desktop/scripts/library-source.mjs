import { realpathSync } from "node:fs";

// Homebrew's opt links and Cellar paths can identify the same physical dylib.
// Keep rejecting different files with the same name; only aliases are accepted.
export function registerLibrarySource(sources, basename, dependency) {
  const canonical = realpathSync(dependency);
  const previous = sources.get(basename);
  if (previous && previous !== canonical) {
    throw new Error(`Conflicting FFmpeg library ${basename}`);
  }
  sources.set(basename, canonical);
  return canonical;
}