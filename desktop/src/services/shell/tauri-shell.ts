import { attempt, fail, ok, StudioError, type Result } from "../../core/errors";
import type { DesktopShell, LocalMediaFile, ShellCapabilities } from "../../core/contracts";
import type { Logger } from "../../core/logger";

interface TauriGlobal {
  __TAURI_INTERNALS__?: unknown;
}

export function runningInTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in (window as TauriGlobal);
}

const VIDEO_EXTENSIONS = ["mp4", "mov", "mkv", "m4v", "avi", "webm"];
/** Whether a dropped file is a video this program opens. */
export function isVideoName(name: string): boolean {
  const dot = name.lastIndexOf(".");
  return dot > 0 && VIDEO_EXTENSIONS.includes(name.slice(dot + 1).toLowerCase());
}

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
        return describeNativeFile(selected, convertFileSrc);
      });
    },
    pickVideoFiles() {
      return attempt("filesystem", "The videos could not be opened.", async () => {
        const [{ open }, { convertFileSrc }] = await Promise.all([import("@tauri-apps/plugin-dialog"), import("@tauri-apps/api/core")]);
        const selected = await open({ multiple: true, filters: [{ name: "Video", extensions: VIDEO_EXTENSIONS }] });
        const paths = Array.isArray(selected) ? selected : typeof selected === "string" ? [selected] : [];
        return Promise.all(paths.map(path => describeNativeFile(path, convertFileSrc)));
      });
    },
    openPath(path) {
      return attempt("filesystem", "That video is no longer at its saved location.", async () => {
        const { convertFileSrc } = await import("@tauri-apps/api/core");
        return describeNativeFile(path, convertFileSrc);
      });
    },
    canReopenByPath: () => true,
    async onFileDrop(handler) {
      const [{ getCurrentWebview }, { convertFileSrc }] = await Promise.all([import("@tauri-apps/api/webview"), import("@tauri-apps/api/core")]);
      return getCurrentWebview().onDragDropEvent((event) => {
        const payload = event.payload;
        if (payload.type === "leave") return handler({ type: "leave", files: [], skipped: 0 });
        if (payload.type !== "drop") return handler({ type: "over", files: [], skipped: 0 });
        const videos = payload.paths.filter(isVideoName);
        void Promise.all(videos.map((path) => describeNativeFile(path, convertFileSrc))).then(
          (files) => handler({ type: "drop", files, skipped: payload.paths.length - videos.length }),
          () => handler({ type: "drop", files: [], skipped: payload.paths.length }),
        );
      });
    },
    readText(relativePath) {
      return attempt("filesystem", "A local cache file could not be read.", async () => {
        const { readFile, exists, BaseDirectory } = await import("@tauri-apps/plugin-fs");
        if (await exists(relativePath, { baseDir: BaseDirectory.AppLocalData })) return new TextDecoder().decode(await readFile(relativePath, { baseDir: BaseDirectory.AppLocalData }));
        // Read earlier versions from cache; the next write migrates them to durable app data.
        if (await exists(relativePath, { baseDir: BaseDirectory.AppCache })) return new TextDecoder().decode(await readFile(relativePath, { baseDir: BaseDirectory.AppCache }));
        return null;
      });
    },
    async writeText(relativePath, text) {
      return attempt("filesystem", "Your local workspace could not be saved.", async () => {
        const { writeFile, mkdir, BaseDirectory } = await import("@tauri-apps/plugin-fs");
        const folder = relativePath.split("/").slice(0, -1).join("/");
        if (folder) await mkdir(folder, { baseDir: BaseDirectory.AppLocalData, recursive: true });
        await writeFile(relativePath, new TextEncoder().encode(text), { baseDir: BaseDirectory.AppLocalData });
        return relativePath;
      });
    },
    setFullscreen(_element, on) {
      return attempt("filesystem", "Full screen is not available.", async () => {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        await getCurrentWindow().setFullscreen(on);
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
          // A blob URL points at the file on disk; the element streams it in ranges.
          sourceUrl: URL.createObjectURL(file),
          sizeBytes: file.size,
          modifiedAt: file.lastModified,
        } satisfies LocalMediaFile;
      });
    },
    pickVideoFiles() {
      return attempt("filesystem", "The videos could not be opened.", async () => {
        const files = await pickManyWithInput();
        return files.map(file => ({ path: file.name, name: file.name, sourceUrl: URL.createObjectURL(file), sizeBytes: file.size, modifiedAt: file.lastModified }));
      });
    },
    async cacheDirectory(): Promise<Result<string>> {
      return ok("memory://cache");
    },
    async writeBinary(relativePath): Promise<Result<string>> {
      return ok(relativePath);
    },
    async readText(relativePath): Promise<Result<string | null>> {
      try {
        return ok(window.localStorage.getItem(`teamcore-desktop:${relativePath}`));
      } catch {
        return fail(new StudioError("filesystem", "Local storage read failed", "Local preferences could not be read."));
      }
    },
    async writeText(relativePath, text): Promise<Result<string>> {
      try {
        window.localStorage.setItem(`teamcore-desktop:${relativePath}`, text);
      } catch {
        return fail(new StudioError("filesystem", "Local storage write failed", "Local preferences could not be saved. Check storage access and free space."));
      }
      return ok(relativePath);
    },
    async openPath(): Promise<Result<LocalMediaFile>> {
      return fail(
        new StudioError("filesystem", "Browser cannot reopen by path", "Pick the file again — the browser preview cannot reopen files by location."),
      );
    },
    canReopenByPath: () => false,
    async onFileDrop(handler) {
      const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes("Files");
      const over = (event: DragEvent) => { if (hasFiles(event)) { event.preventDefault(); handler({ type: "over", files: [], skipped: 0 }); } };
      const leave = (event: DragEvent) => { if (event.relatedTarget == null) handler({ type: "leave", files: [], skipped: 0 }); };
      const drop = (event: DragEvent) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        const all = Array.from(event.dataTransfer?.files ?? []);
        const videos = all.filter((file) => file.type.startsWith("video/") || isVideoName(file.name));
        handler({ type: "drop", skipped: all.length - videos.length, files: videos.map((file) => ({ path: file.name, name: file.name, sourceUrl: URL.createObjectURL(file), sizeBytes: file.size, modifiedAt: file.lastModified })) });
      };
      window.addEventListener("dragover", over); window.addEventListener("dragleave", leave); window.addEventListener("drop", drop);
      return () => { window.removeEventListener("dragover", over); window.removeEventListener("dragleave", leave); window.removeEventListener("drop", drop); };
    },
    setFullscreen(element, on) {
      return attempt("filesystem", "Full screen is not available.", async () => {
        if (on && element && !document.fullscreenElement) await element.requestFullscreen();
        else if (!on && document.fullscreenElement) await document.exitFullscreen();
      });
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

/**
 * The asset protocol streams the file with HTTP range requests, so even a
 * multi-gigabyte match is never loaded into memory.
 */
async function describeNativeFile(
  path: string,
  convertFileSrc: (path: string) => string,
): Promise<LocalMediaFile> {
  const name = path.split(/[\\/]/).pop() ?? path;
  let sizeBytes: number | undefined;
  let modifiedAt: number | undefined;
  try {
    const { stat } = await import("@tauri-apps/plugin-fs");
    const info = await stat(path);
    sizeBytes = info.size;
    modifiedAt = info.mtime ? info.mtime.getTime() : undefined;
  } catch {
    /* size is only used for the cache key */
  }
  return { path, name, sourceUrl: convertFileSrc(path), sizeBytes, modifiedAt };
}

function pickManyWithInput(): Promise<File[]> {
  return new Promise(resolve => {
    const input = document.createElement("input");
    input.type = "file"; input.accept = "video/*"; input.multiple = true;
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.oncancel = () => resolve([]);
    input.click();
  });
}
