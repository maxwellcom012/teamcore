import { z } from 'zod';
import { createSettingsStore } from '../settings/model';
import type { KeyValueStore } from '../../services/video/media-index';
export const performanceSchema = z.object({
  profile: z.enum(['performance', 'balanced', 'quality', 'custom']), adaptive: z.boolean(),
  monitoring: z.boolean(), dashboard: z.boolean(), sampleMs: z.number().int().min(1000).max(10000),
  backgroundPriority: z.enum(['playback', 'balanced']),
  customConcurrency: z.number().int().min(1).max(2), previewFps: z.number().int().min(10).max(60),
  preferProxy: z.boolean(), thumbnailEntries: z.number().int().min(16).max(512),
  cpuHigh: z.number().min(50).max(100), cpuLow: z.number().min(10).max(95),
  memoryHigh: z.number().min(50).max(99), memoryLow: z.number().min(10).max(95),
  dropHigh: z.number().min(1).max(50), dropLow: z.number().min(0).max(20),
  enterSamples: z.number().int().min(1).max(10), recoverSamples: z.number().int().min(2).max(20),
  switchCooldownMs: z.number().int().min(5000).max(120000),
}).refine(v => v.cpuLow < v.cpuHigh && v.memoryLow < v.memoryHigh && v.dropLow < v.dropHigh, 'Recovery thresholds must be lower than pressure thresholds');
// Field restoration uses the object shape; cross-field validation runs on Apply.
export const performanceFields = performanceSchema._def.schema;
export type PerformanceSettings = z.infer<typeof performanceSchema>;
export const PERFORMANCE_DEFAULTS: PerformanceSettings = {
  profile: 'balanced', adaptive: true, monitoring: true, dashboard: true, sampleMs: 2000,
  backgroundPriority: 'playback', customConcurrency: 1, previewFps: 30, preferProxy: true,
  thumbnailEntries: 128, cpuHigh: 85, cpuLow: 65, memoryHigh: 88, memoryLow: 75,
  dropHigh: 5, dropLow: 1, enterSamples: 2, recoverSamples: 4, switchCooldownMs: 15000,
};
export function effectiveProfile(s: PerformanceSettings) {
  switch (s.profile) {
    case 'performance': return { concurrency: 1, previewFps: 20, preferProxy: true, thumbnailEntries: 64 };
    case 'quality': return { concurrency: 1, previewFps: 60, preferProxy: false, thumbnailEntries: 192 };
    case 'custom': return { concurrency: s.customConcurrency, previewFps: s.previewFps, preferProxy: s.preferProxy, thumbnailEntries: s.thumbnailEntries };
    default: return { concurrency: 2, previewFps: 30, preferProxy: true, thumbnailEntries: 128 };
  }
}
export function createPerformanceSettings(kv: KeyValueStore, userId: string) {
  const store = createSettingsStore(kv, `settings/performance-${userId}.json`, performanceFields, PERFORMANCE_DEFAULTS);
  return { ...store, async load() { await store.load(); /* Invalid threshold combinations are never used. */ }, async apply(value: PerformanceSettings) { return store.apply(performanceSchema.parse(value)); } };
}
export type PerformanceSettingsStore = ReturnType<typeof createPerformanceSettings>;
