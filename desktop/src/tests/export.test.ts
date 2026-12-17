import { describe, expect, it } from 'vitest';
import { chromaForegroundAlpha } from '../services/video/chroma-key';
import { EXPORT_FRAME_RATE, exportDimensions, exportRangeError, fitExportFrame, recorderMimeType, sameCaptureSource } from '../services/export/video-export';
import { addSequenceClip, moveSequenceClip, sequenceDuration, restoreSequence, type SequenceClip } from '../services/export/sequence';
const clip = (id: string, start = 0, end = 3): SequenceClip => ({ id, start, end, duration: 10, file: { path: id, name: id, sourceUrl: id } });
describe('local high-quality export rules', () => {
  it('rejects an unexpected capture source switch', () => { expect(sameCaptureSource('a.mp4','a.mp4')).toBe(true); expect(sameCaptureSource('a.mp4','b.mp4')).toBe(false); });
  it('allows MP4-only WebViews rather than requiring WebM', () => { expect(recorderMimeType(mime => mime === 'video/mp4')).toBe('video/mp4'); expect(recorderMimeType(() => false)).toBe(''); });
  it('uses exact 16:9 Full HD and 60 fps', () => { expect(exportDimensions('1080p')).toEqual({ width: 1920, height: 1080 }); expect(EXPORT_FRAME_RATE).toBe(60); });
  it('never stretches source geometry', () => { expect(fitExportFrame(800, 600, 1920, 1080)).toEqual({x:240,y:0,width:1440,height:1080}); });
  it('rejects reversed, non-finite and out-of-source trims', () => { for (const [a,b] of [[5,2],[NaN,3],[0,11],[-1,2]]) expect(exportRangeError(a!,b!,10)).not.toBeNull(); expect(exportRangeError(2,5,10)).toBeNull(); });
  it('round-trips local sequence metadata and rejects invalid saved trims', () => { const saved=[clip('a',2,4)]; expect(restoreSequence(JSON.stringify(saved))).toEqual(saved); expect(()=>restoreSequence(JSON.stringify([clip('bad',8,4)]))).toThrow(); });
  it('keeps each clip trim in user-chosen order', () => { const clips = addSequenceClip([clip('a',1,3)], clip('b',2,6)); expect(sequenceDuration(clips)).toBe(6); expect(moveSequenceClip(clips,'b',-1).map(c=>c.id)).toEqual(['b','a']); expect(()=>addSequenceClip(clips,clip('bad',8,4))).toThrow(); });
  it('makes grass transparent but keeps red and neutral player pixels opaque', () => { expect(chromaForegroundAlpha(.1,.5,.1)).toBe(0); expect(chromaForegroundAlpha(.8,.1,.1)).toBe(1); expect(chromaForegroundAlpha(.6,.6,.6)).toBe(1); });
  it('feathers the green edge instead of cutting it sharply', () => { const alpha=chromaForegroundAlpha(.2,.28,.2); expect(alpha).toBeGreaterThan(0); expect(alpha).toBeLessThan(1); });
});
