/** Row-major RLE shared with the local tracker: counts[0] = leading zeros. */
export function encodeRle(mask: Uint8Array): number[] {
  const counts: number[] = [];
  let value = 0;
  let run = 0;
  for (let i = 0; i < mask.length; i += 1) {
    const v = mask[i]! > 127 ? 1 : 0;
    if (v === value) run += 1;
    else {
      counts.push(run);
      value = v;
      run = 1;
    }
  }
  counts.push(run);
  return counts;
}

export function decodeRle(counts: readonly number[], width: number, height: number): Uint8Array {
  const out = new Uint8Array(width * height);
  let pos = 0;
  let on = false;
  for (const run of counts) {
    if (on) out.fill(255, pos, pos + run);
    pos += run;
    on = !on;
  }
  if (pos !== width * height) throw new Error("Mask size mismatch");
  return out;
}
