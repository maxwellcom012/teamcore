import type { PerformanceSettings } from './settings';
export type Pressure = 'normal' | 'pressured' | 'critical' | 'unknown';
export interface PressureSample { cpuPercent: number | null; memoryPercent: number | null; dropPercent: number | null }
export interface DecisionState { pressure: Pressure; high: number; low: number }
export const INITIAL_DECISION: DecisionState = { pressure: 'unknown', high: 0, low: 0 };
const measured = (n: number | null): n is number => n !== null && Number.isFinite(n) && n >= 0;
/** Pure hysteresis; missing measurements are neither zero nor evidence of recovery. */
export function decide(previous: DecisionState, sample: PressureSample, s: PerformanceSettings): DecisionState {
  const pairs = [[sample.cpuPercent, s.cpuHigh, s.cpuLow], [sample.memoryPercent, s.memoryHigh, s.memoryLow], [sample.dropPercent, s.dropHigh, s.dropLow]] as const;
  const present = pairs.filter(p => measured(p[0]));
  if (!present.length) return { pressure: 'unknown', high: 0, low: 0 };
  if (measured(sample.memoryPercent) && sample.memoryPercent >= Math.min(99, s.memoryHigh + 7)) return { pressure: 'critical', high: 0, low: 0 };
  const high = present.some(([v, h]) => v! >= h);
  const low = present.every(([v, , l]) => v! <= l);
  const nextHigh = high ? previous.high + 1 : 0;
  const nextLow = low ? previous.low + 1 : 0;
  let pressure = previous.pressure === 'unknown' ? 'normal' : previous.pressure;
  if (nextHigh >= s.enterSamples) pressure = 'pressured';
  if (nextLow >= s.recoverSamples) pressure = 'normal';
  // Critical holds until sustained recovery; no downgrade after a single good sample.
  if (previous.pressure === 'critical' && nextLow < s.recoverSamples) pressure = 'critical';
  return { pressure, high: nextHigh, low: nextLow };
}
