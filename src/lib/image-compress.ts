// Lightweight client-side image compression. Uses <canvas> — no deps.
// Skips SVG/GIF (returns original). Falls back to JPEG when WebP isn't supported.

export type CompressOptions = {
  /** Max width or height in pixels (aspect ratio preserved). */
  maxDim?: number;
  /** 0..1 encoder quality. */
  quality?: number;
  /** Preferred output mime; falls back to image/jpeg. */
  mimeType?: "image/webp" | "image/jpeg";
};

const PASS_THROUGH = new Set(["image/svg+xml", "image/gif"]);

async function loadImage(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Failed to decode image"));
      img.src = url;
    });
  } finally {
    // Revoke after the promise settles (image now decoded to bitmap).
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), type, quality));
}

/**
 * Downscale + re-encode an image. Returns the original file if it's already
 * smaller than the output would be, or if the type is pass-through (SVG/GIF).
 */
export async function compressImage(
  file: File,
  opts: CompressOptions = {},
): Promise<File> {
  if (typeof document === "undefined") return file;
  if (PASS_THROUGH.has(file.type)) return file;
  if (!file.type.startsWith("image/")) return file;

  const maxDim = opts.maxDim ?? 512;
  const quality = opts.quality ?? 0.82;
  const preferred = opts.mimeType ?? "image/webp";

  let img: HTMLImageElement;
  try {
    img = await loadImage(file);
  } catch {
    return file;
  }

  const { naturalWidth: w, naturalHeight: h } = img;
  if (!w || !h) return file;

  const scale = Math.min(1, maxDim / Math.max(w, h));
  const outW = Math.max(1, Math.round(w * scale));
  const outH = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, outW, outH);

  // Try preferred type, fall back to JPEG if the browser returned null.
  let blob = await canvasToBlob(canvas, preferred, quality);
  let outType = preferred;
  if (!blob) {
    blob = await canvasToBlob(canvas, "image/jpeg", Math.max(quality, 0.85));
    outType = "image/jpeg";
  }
  if (!blob) return file;

  // If compression didn't actually shrink the file, keep the original.
  if (blob.size >= file.size && scale === 1) return file;

  const ext = outType === "image/webp" ? "webp" : "jpg";
  const base = file.name.replace(/\.[^.]+$/, "") || "image";
  return new File([blob], `${base}.${ext}`, {
    type: outType,
    lastModified: Date.now(),
  });
}
