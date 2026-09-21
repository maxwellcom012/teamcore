import { attempt, ok, type Result } from "../../core/errors";
import type { DesktopShell, LocalMediaFile, ShellCapabilities } from "../../core/contracts";
import type { Logger } from "../../core/logger";

interface TauriGlobal {
  __TAURI_INTERNALS__?: unknown;
}

export function runningInTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in (window as TauriGlobal);
}

const VIDEO_EXTENSIONS = ["mp4", "mov", "mkv", "m4v", "avi", "webm"];

/** Native shell: real local file access through the Tauri dialog + fs plugins. */
export function createTauriShell(logger: Logger): DesktopShell {
  const log = logger.child("shell:tauri");

  return {
    id: "tauri-shell",
    capabilities(): ShellCapabilities {
      return {
        nativeShell: true,
        localFileAccess: true,
        // Enabled by the future local AI service, not by the shell itself.
        gpuAcceleration: false,
        backgroundProcessing: true,
        ffmpeg: false,
      };
    },
    pickVideoFile() {
      return attempt("filesystem", "The video file could not be opened.", async () => {
        const [{ open }, { convertFileSrc }] = await Promise.all([
          import("@tauri-apps/plugin-dialog"),
          import("@tauri-apps/api/core"),
        ]);
        const selected = await open({
          multiple: false,
          filters: [{ name: "Video", extensions: VIDEO_EXTENSIONS }],
        });
        if (typeof selected !== "string") return null;
        log.info("Selected local video", { path: selected });
        const name = selected.split(/[\\/]/).pop() ?? selected;
        return { path: selected, name, sourceUrl: convertFileSrc(selected) } satisfies LocalMediaFile;
      });
    },
    cacheDirectory() {
      return attempt("filesystem", "The local cache folder is not available.", async () => {
        const { appCacheDir } = await import("@tauri-apps/api/path");
        return appCacheDir();
      });
    },
    writeBinary(relativePath, data) {
      return attempt("filesystem", "The file could not be saved.", async () => {
        const { writeFile, mkdir, BaseDirectory } = await import("@tauri-apps/plugin-fs");
        const folder = relativePath.split("/").slice(0, -1).join("/");
        if (folder) {
          await mkdir(folder, { baseDir: BaseDirectory.AppCache, recursive: true });
        }
        await writeFile(relativePath, data, { baseDir: BaseDirectory.AppCache });
        return relativePath;
      });
    },
  };
}

/** Browser shell used while developing the UI outside the native window. */
export function createBrowserShell(logger: Logger): DesktopShell {
  const log = logger.child("shell:browser");

  return {
    id: "browser-shell",
    capabilities(): ShellCapabilities {
      return {
        nativeShell: false,
        localFileAccess: true,
        gpuAcceleration: false,
        backgroundProcessing: false,
        ffmpeg: false,
      };
    },
    pickVideoFile() {
      return attempt("filesystem", "The video file could not be opened.", async () => {
        const file = await pickWithInput();
        if (!file) return null;
        log.info("Selected local video (browser)", { name: file.name });
        return {
          path: file.name,
          name: file.name,
          sourceUrl: URL.createObjectURL(file),
          sizeBytes: file.size,
        } satisfies LocalMediaFile;
      });
    },
    async cacheDirectory(): Promise<Result<string>> {
      return ok("memory://cache");
    },
    async writeBinary(relativePath): Promise<Result<string>> {
      return ok(relativePath);
    },
  };
}

function pickWithInput(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "video/*";
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

export function createShell(logger: Logger): DesktopShell {
  return runningInTauri() ? createTauriShell(logger) : createBrowserShell(logger);
}
