import { describe, expect, it } from 'vitest';
import { blocksReload } from '../ui/context-menu';
import { restoreLayout } from '../ui/workspace';
import { cameraSquash, entrancePhase, partialPath } from '../editor/presentation';
import { ribbonOutline } from '../editor/geometry';
import { createAnnotation, DEFAULT_STYLE } from '../editor/tools';
import { addClip, EMPTY_LIBRARY, exportJobs, placeClip, splitClip } from '../services/export/clip-library';
import { overlayIntervals } from '../services/export/native-export';
import { emptyScene } from '../editor/document';
import { shellKeyValueStore } from '../services/video/media-index';
import { ok } from '../core/errors';
import type { DesktopShell } from '../core/contracts';
const source = (name: string) => ({ path: name, name, sourceUrl: `asset:${name}` });
const makeLibrary = () => addClip(addClip(EMPTY_LIBRARY, { id: 'a', file: source('match-1'), start: 1, end: 5, duration: 20, folderId: 'build-up' }), { id: 'b', file: source('match-2'), start: 2, end: 8, duration: 20, folderId: 'high-press' });
describe('desktop workspace rules', () => {
  it('blocks refresh shortcuts without taking normal video keys', () => {
    expect(blocksReload('F5', false, false)).toBe(true);
    expect(blocksReload('r', true, false)).toBe(true);
    expect(blocksReload('R', false, true)).toBe(true);
    expect(blocksReload('r', false, false)).toBe(false);
    expect(blocksReload(' ', false, false)).toBe(false);
  });
  it('restores hidden panels and clamps saved widget dimensions', () => {
    const layout = restoreLayout(JSON.stringify({ media: false, timeline: false, mediaWidth: 900, inspectorWidth: 1, timelineHeight: -1, focus: true }));
    expect(layout.media).toBe(false); expect(layout.timeline).toBe(false);
    expect(layout.mediaWidth).toBe(480); expect(layout.inspectorWidth).toBe(220); expect(layout.timelineHeight).toBe(120); expect(layout.focus).toBe(false);
  });
  it('extending an arrow does not enlarge its head or body', () => {
    const outline = (end: number) => ribbonOutline([{ x: 0, y: 0 }, { x: end / 2, y: 0 }, { x: end, y: 0 }], 8, 8, 20, 18);
    for (const end of [100, 600]) {
      const a = outline(end);
      expect(Math.max(...a.filter((_, i) => i % 2))).toBe(9);
      expect(a.filter((_, i) => !(i % 2))).toContain(end - 20);
    }
  });
  it('top-down manual perspective is round and low camera is squeezed', () => {
    expect(cameraSquash(90)).toBe(1); expect(cameraSquash(30)).toBeCloseTo(0.5);
  });
  it('formation motion begins at its source frame and follows the same export phases', () => {
    const a = createAnnotation('formation', [{ x: 0, y: 0 }, { x: .4, y: .2 }, { x: .8, y: 0 }], { style: { ...DEFAULT_STYLE, motionSeconds: .6 }, frame: 100, count: 0 })!;
    expect(entrancePhase(a, 2, 50)).toBe(1 / 12);
    expect(entrancePhase(a, 2.7, 50)).toBe(1);
    expect(partialPath([{ x: 0, y: 0 }, { x: 100, y: 0 }], .5).at(-1)).toEqual({ x: 50, y: 0 });
    const intervals = overlayIntervals({ ...emptyScene('x'), annotations: [a] }, 2, 4, 50);
    // The last entrance phase is already fully visible and merges with the static tail.
    expect(intervals.length).toBe(12);
    expect(intervals[0].from).toBe(0);
    expect(intervals.at(-1)!.to).toBe(2);
    expect(entrancePhase(a, intervals[0].sampleTime!, 50)).toBe(1 / 12);
  });
  it('imports sources into one library and preserves requested export order', () => {
    const lib = placeClip(makeLibrary(), 'b', 'a');
    const clips = exportJobs(lib, 'merged', '1080p')[0].clips;
    expect(clips.map(c => c.file.path)).toEqual(['match-2', 'match-1']);
    expect(clips.map(c => [c.start, c.end])).toEqual([[2, 8], [1, 5]]);
    expect(exportJobs(lib, 'separate', '1080p')).toHaveLength(2);
  });
  it('splits a selected clip with the same source, folder and order', () => {
    const lib = splitClip(makeLibrary(), 'a', 3, 'a2');
    expect(lib.clips.map(c => c.id)).toEqual(['a', 'a2', 'b']);
    expect(lib.clips.slice(0, 2).map(c => [c.start, c.end])).toEqual([[1, 3], [3, 5]]);
    expect(lib.clips[1].file.path).toBe('match-1'); expect(lib.clips[1].folderId).toBe('build-up'); expect(lib.clips[1].selected).toBe(true);
    expect(() => splitClip(makeLibrary(), 'a', 1.2, 'bad')).toThrow();
  });
  it('serializes local writes so an older save cannot overwrite newer work', async () => {
    let release!: () => void; let saved = '';
    const gate = new Promise<void>(r => { release = r; });
    const shell = { readText: async () => ok(saved), writeText: async (_: string, text: string) => { if (text === 'old') await gate; saved = text; return ok('file'); } } as unknown as DesktopShell;
    const one = shellKeyValueStore(shell), two = shellKeyValueStore(shell);
    const a = one.write('x', 'old'); const b = two.write('x', 'new'); release();
    await Promise.all([a, b]); expect(await one.read('x')).toBe('new');
  });
});
