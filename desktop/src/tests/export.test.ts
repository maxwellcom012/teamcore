import { describe, expect, it } from 'vitest';
import { genericForegroundAlpha as chromaForegroundAlpha } from '../services/video/pitch-model';
import { EXPORT_FRAME_RATE, exportDimensions, exportRangeError, fitExportFrame, exportFrameCount, sameCaptureSource } from '../services/export/video-export';
import { addSequenceClip, moveSequenceClip, sequenceDuration, restoreSequence, type SequenceClip } from '../services/export/sequence';
const clip = (id: string, start = 0, end = 3): SequenceClip => ({ id, start, end, duration: 10, file: { path: id, name: id, sourceUrl: id } });
describe('local high-quality export rules', () => {
  it('rejects an unexpected capture source switch', () => { expect(sameCaptureSource('a.mp4','a.mp4')).toBe(true); expect(sameCaptureSource('a.mp4','b.mp4')).toBe(false); });
  it('renders every output frame at exact 60 fps timestamps', () => { expect(exportFrameCount(2,4)).toBe(120); expect(exportFrameCount(0,1.01)).toBe(61); });
  it('uses exact 16:9 Full HD and 60 fps', () => { expect(exportDimensions('1080p')).toEqual({ width: 1920, height: 1080 }); expect(EXPORT_FRAME_RATE).toBe(60); });
  it('never stretches source geometry', () => { expect(fitExportFrame(800, 600, 1920, 1080)).toEqual({x:240,y:0,width:1440,height:1080}); });
  it('rejects reversed, non-finite and out-of-source trims', () => { for (const [a,b] of [[5,2],[NaN,3],[0,11],[-1,2]]) expect(exportRangeError(a!,b!,10)).not.toBeNull(); expect(exportRangeError(2,5,10)).toBeNull(); });
  it('round-trips local sequence metadata and rejects invalid saved trims', () => { const saved=[clip('a',2,4)]; expect(restoreSequence(JSON.stringify(saved))).toEqual(saved); expect(()=>restoreSequence(JSON.stringify([clip('bad',8,4)]))).toThrow(); });
  it('keeps each clip trim in user-chosen order', () => { const clips = addSequenceClip([clip('a',1,3)], clip('b',2,6)); expect(sequenceDuration(clips)).toBe(6); expect(moveSequenceClip(clips,'b',-1).map(c=>c.id)).toEqual(['b','a']); expect(()=>addSequenceClip(clips,clip('bad',8,4))).toThrow(); });
  it('makes grass transparent but keeps red and neutral player pixels opaque', () => { expect(chromaForegroundAlpha(.1,.5,.1)).toBe(0); expect(chromaForegroundAlpha(.8,.1,.1)).toBe(1); expect(chromaForegroundAlpha(.6,.6,.6)).toBe(1); });
  it('feathers the green edge instead of cutting it sharply', () => { const alpha=chromaForegroundAlpha(.2,.28,.2); expect(alpha).toBeGreaterThan(0); expect(alpha).toBeLessThan(1); });
});

import { addClip, addFolder, EMPTY_LIBRARY, exportJobs, joinPath, moveSelectedClip, patchClip, restoreLibrary, selectClips, selectedClips } from '../services/export/clip-library';
import { createAnnotation, largeEnough } from '../editor/tools';
import { DEFAULT_STYLE } from '../editor/tools';
import { samplePitch, buildPitchModel, modelAlpha, haldClut, HALD_SIDE, edgeRamp } from '../services/video/pitch-model';

describe('clip folders', () => {
  const file = { path: 'match.mp4', name: 'match.mp4', sourceUrl: 'u' };
  const lib = () => {
    let l = addClip(EMPTY_LIBRARY, { id: 'a', file, start: 1, end: 4, duration: 100, folderId: 'build-up' });
    l = addClip(l, { id: 'b', file, start: 10, end: 12, duration: 100, folderId: 'high-press' });
    return addClip(l, { id: 'c', file, start: 20, end: 25, duration: 100, folderId: 'build-up' });
  };
  it('saves a clip into the chosen folder with a folder-based name, ticked for export', () => {
    const l = lib();
    expect(l.clips.map(c => c.name)).toEqual(['Build-up 01', 'High press 01', 'Build-up 02']);
    expect(selectedClips(l)).toHaveLength(3);
    expect(() => addClip(l, { id: 'x', file, start: 8, end: 4, duration: 100, folderId: 'build-up' })).toThrow();
    expect(() => addClip(l, { id: 'x', file, start: 1, end: 4, duration: 100, folderId: 'missing' })).toThrow();
  });
  it('ticks whole folders and exports only ticked clips', () => {
    const l = selectClips(selectClips(lib(), false), true, 'build-up');
    expect(selectedClips(l).map(c => c.id)).toEqual(['a', 'c']);
    expect(exportJobs(l, 'merged', '1080p')).toEqual([{ fileName: 'TeamCore-1080p.mp4', clips: selectedClips(l) }]);
    expect(exportJobs(selectClips(l, false), 'merged', '1080p')).toEqual([]);
  });
  it('makes one uniquely named file per clip in separate mode', () => {
    const l = patchClip(patchClip(lib(), 'c', { name: 'Press: trap?' }), 'a', { name: 'Press: trap?' });
    const jobs = exportJobs(l, 'separate', '1080p');
    expect(jobs.map(j => j.fileName)).toEqual(['01 Build-up - Press trap.mp4', '02 High press - High press 01.mp4', '03 Build-up - Press trap.mp4']);
    expect(jobs.every(j => j.clips.length === 1)).toBe(true);
    expect(joinPath('C:\\Out', 'a.mp4')).toBe('C:\\Out\\a.mp4');
    expect(joinPath('/Users/me/out', 'a.mp4')).toBe('/Users/me/out/a.mp4');
  });
  it('reorders ticked clips without disturbing unticked ones', () => {
    const l = patchClip(lib(), 'b', { selected: false });
    expect(moveSelectedClip(l, 'c', -1).clips.map(c => c.id)).toEqual(['c', 'b', 'a']);
    expect(moveSelectedClip(l, 'a', -1)).toBe(l);
  });
  it('round-trips the saved library and rejects broken saves', () => {
    const l = patchClip(addFolder(lib(), 'f1', 'Counter press'), 'b', { selected: false });
    expect(restoreLibrary(JSON.stringify(l))).toEqual(l);
    expect(() => addFolder(l, 'f2', 'counter PRESS')).toThrow();
    expect(() => restoreLibrary('{"folders":[],"clips":[{"id":"z"}]}')).toThrow();
  });
});

describe('formation line', () => {
  const ctx = { style: DEFAULT_STYLE, frame: 0, count: 0 };
  it('links two or more clicked players and refuses a single point', () => {
    const pts = [{ x: 0.1, y: 0.5 }, { x: 0.3, y: 0.5 }, { x: 0.5, y: 0.52 }, { x: 0.7, y: 0.5 }];
    const line = createAnnotation('formation', pts, ctx);
    expect(line?.kind).toBe('formation');
    expect(line && 'points' in line ? line.points : []).toHaveLength(4);
    expect(createAnnotation('formation', [pts[0]!], ctx)).toBeNull();
    expect(largeEnough('formation', [pts[0]!])).toBe(false);
  });
});

describe('pitch colour model', () => {
  const frame = (colours: number[][]) => {
    const width = 100, height = 80;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i++) data.set([...(colours[i % colours.length]!), 255], i * 4);
    return { data, width, height };
  };
  it('learns sunlit and shaded stripes but keeps hair, skin, black kits and white lines', () => {
    const sample = samplePitch([frame([[130,145,40],[70,90,20]])])!;
    const model = buildPitchModel(sample);
    for (const c of [[130,145,40],[70,90,20]]) expect(modelAlpha(model,c[0]!/255,c[1]!/255,c[2]!/255)).toBeLessThan(.1);
    for (const c of [[15,13,13],[25,25,25],[92,56,38],[242,242,230],[200,25,25],[25,50,180]]) expect(modelAlpha(model,c[0]!/255,c[1]!/255,c[2]!/255)).toBeGreaterThan(.95);
  });
  it('rejects frames without enough pitch', () => {
    expect(samplePitch([frame([[200,200,200]])])).toBeNull();
    expect(samplePitch([])).toBeNull();
  });
  it('makes a bounded table shared by native and preview and a wider ramp for softer edges', () => {
    const model = buildPitchModel(samplePitch([frame([[130,145,40]])])!);
    const table = haldClut(model);
    expect(table.length).toBe(HALD_SIDE * HALD_SIDE * 3);
    expect(edgeRamp(.6)[1]-edgeRamp(.6)[0]).toBeGreaterThan(edgeRamp(.06)[1]-edgeRamp(.06)[0]);
  });
});
