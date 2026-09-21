// Pure soft-mask operations shared by automatic instances and manual edits.

export function expandMask(alpha: Uint8ClampedArray, width: number, height: number, radius: number) {
  if (radius === 0) return new Uint8ClampedArray(alpha);
  const source = radius < 0 ? invert(alpha) : alpha;
  let current = new Uint8ClampedArray(source);
  for (let pass = 0; pass < Math.abs(radius); pass++) {
    const next = new Uint8ClampedArray(current);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let value = current[y * width + x] ?? 0;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          const nx = x + ox;
          const ny = y + oy;
          if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
            value = Math.max(value, current[ny * width + nx] ?? 0);
          }
        }
        next[y * width + x] = value;
      }
    }
    current = next;
  }
  return radius < 0 ? invert(current) : current;
}

export function featherMask(alpha: Uint8ClampedArray, width: number, height: number, radius: number) {
  if (radius <= 0) return new Uint8ClampedArray(alpha);
  const out = new Uint8ClampedArray(alpha.length);
  const r = Math.max(1, Math.round(radius));
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let sum = 0;
    let count = 0;
    for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
      const nx = x + ox;
      const ny = y + oy;
      if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
        sum += alpha[ny * width + nx] ?? 0;
        count++;
      }
    }
    out[y * width + x] = Math.round(sum / Math.max(1, count));
  }
  return out;
}

function invert(alpha: Uint8ClampedArray) {
  const out = new Uint8ClampedArray(alpha.length);
  for (let i = 0; i < alpha.length; i++) out[i] = 255 - (alpha[i] ?? 0);
  return out;
}