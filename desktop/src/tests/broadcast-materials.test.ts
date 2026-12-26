import { describe, expect, it } from 'vitest';
import { emptyScene } from '../editor/document';
import { createAnnotation, DEFAULT_STYLE } from '../editor/tools';
import { ringSegments } from '../editor/geometry';
import { DEFAULT_DIM, bloomPasses, dimLevel, dimSources, groundItems, markerLayout, MARKER_FEET, needsTopPass, presetOf, ringLayout, RING_PRESETS, spotlightShape, sweptSegments, topItems } from '../editor/materials';
import { overlayIntervals } from '../services/export/native-export';
import type { BoxAnnotation } from '../core/contracts/telestration-engine';

const ctx = { style: DEFAULT_STYLE, frame: 0, count: 0 };
const box = (tool: 'spotlight' | 'neon_ring') => createAnnotation(tool, [{ x: .2, y: .2 }, { x: .4, y: .6 }], ctx) as BoxAnnotation;
const marker = () => createAnnotation('player_marker', [{ x: .5, y: .7 }], ctx) as BoxAnnotation;

describe('broadcast materials', () => {
  it('halo fades outward and disappears at glow 0', () => {
    expect(bloomPasses(4, 0)).toEqual([]);
    const passes = bloomPasses(4, 1);
    expect(passes.length).toBe(6);
    // widest first, each wider stroke fainter than the next narrower one
    for (let i = 1; i < passes.length; i += 1) {
      expect(passes[i]!.width).toBeLessThan(passes[i - 1]!.width);
      expect(passes[i]!.alpha).toBeGreaterThan(passes[i - 1]!.alpha);
    }
    expect(passes[passes.length - 1]!.width).toBeGreaterThan(4);
    expect(bloomPasses(4, .3)[0]!.width).toBeLessThan(passes[0]!.width);
  });

  it('offers eight ring styles and keeps older rings on their dash look', () => {
    expect(RING_PRESETS.length).toBe(8);
    expect(new Set(RING_PRESETS.map(p => p.id)).size).toBe(8);
    expect(ringLayout({ ...DEFAULT_STYLE, dash: 'dashed' })).toMatchObject({ segments: 8, gap: .24, inner: false, turn: 0 });
    expect(ringLayout({ ...DEFAULT_STYLE, segments: 99, gap: 2, ringTurn: 90 })).toMatchObject({ segments: 36, gap: .8, turn: Math.PI / 2 });
    for (const p of RING_PRESETS) expect(presetOf({ ...DEFAULT_STYLE, segments: p.segments, gap: p.gap, innerRing: p.inner })).toBe(p.id);
    expect(presetOf({ ...DEFAULT_STYLE, segments: 7, gap: .33 })).toBeNull();
  });

  it('sweeps a ring in with its entrance and rotates the pattern', () => {
    const segments = ringSegments(4, .2);
    expect(sweptSegments(segments, 0, 1).length).toBe(4);
    const half = sweptSegments(segments, 0, .5);
    expect(half.length).toBe(2);
    expect(half[1]![1]).toBeLessThanOrEqual(Math.PI + 1e-9);
    expect(sweptSegments(segments, 1, 1)[0]![0]).toBeCloseTo(segments[0]![0] + 1);
  });

  it('new spotlights darken the rest of the picture; old ones do not', () => {
    const fresh = box('spotlight');
    expect(fresh.style.dim).toBe(DEFAULT_DIM);
    const { dim: _dim, ...oldStyle } = fresh.style;
    const old = { ...fresh, id: 'old', style: oldStyle } as BoxAnnotation;
    expect(dimSources([fresh, old, box('neon_ring')]).map(a => a.id)).toEqual([fresh.id]);
    // strongest spotlight wins, never adds up; follows the entrance and opacity
    const strong = { ...fresh, style: { ...fresh.style, dim: .7 } };
    expect(dimLevel([{ a: fresh, phase: 1 }, { a: strong, phase: 1 }])).toBeCloseTo(.7);
    expect(dimLevel([{ a: strong, phase: .5 }])).toBeCloseTo(.35);
    expect(dimLevel([{ a: { ...strong, style: { ...strong.style, dim: 5 } }, phase: 1 }])).toBeCloseTo(.85);
    expect(dimLevel([])).toBe(0);
  });

  it('keeps the spotlight pool inside its box and flatter for a lower camera', () => {
    const steep = spotlightShape(200, 300, 1), low = spotlightShape(200, 300, .3);
    expect(steep.cx).toBe(100);
    expect(steep.cy + steep.ry).toBeLessThanOrEqual(300);
    expect(low.ry).toBeLessThan(steep.ry);
    expect(steep.top).toBeLessThan(steep.rx);
  });

  it('places the player marker with feet on the click and the card above', () => {
    const m = marker();
    expect(m.text).toBe('10 PLAYER');
    expect(m.box.x + m.box.width / 2).toBeCloseTo(.5);
    expect(m.box.y + m.box.height * MARKER_FEET).toBeCloseTo(.7);
    const layout = markerLayout(160, 260, .5);
    expect(layout.feet).toEqual({ x: 80, y: 260 * MARKER_FEET });
    expect(layout.stemTop).toBeGreaterThan(layout.cardHeight);
    expect(layout.feet.y + layout.ringRy).toBeLessThanOrEqual(260 + 1e-9);
  });

  it('paints the marker ring under the players and its card over them', () => {
    const m = marker(), ring = box('neon_ring');
    const text = createAnnotation('text', [{ x: .1, y: .1 }], ctx)!;
    expect(m.layer).toBe('ground');
    expect(groundItems([m, ring, text]).map(i => [i.a.id, i.part])).toEqual([[m.id, 'base'], [ring.id, 'all']]);
    expect(topItems([m, ring, text]).map(i => [i.a.id, i.part])).toEqual([[m.id, 'upper'], [text.id, 'all']]);
    // moved above the players, it is one piece
    const raised = { ...m, layer: 'above' as const };
    expect(groundItems([raised])).toEqual([]);
    expect(topItems([raised]).map(i => i.part)).toEqual(['all']);
    expect(needsTopPass([ring])).toBe(false);
    expect(needsTopPass([m])).toBe(true);
    expect(needsTopPass([box('spotlight')])).toBe(true);
  });

  it('export stretches carry everything shown, so the over-players pass can be built', () => {
    const m = { ...marker(), style: { ...DEFAULT_STYLE } };
    const [interval] = overlayIntervals({ ...emptyScene('x'), annotations: [m] }, 0, 2, 25);
    expect(interval!.ground.map(a => a.id)).toEqual([m.id]);
    expect(interval!.top).toEqual([]);
    expect(needsTopPass(interval!.visible!)).toBe(true);
  });
});
