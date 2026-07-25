// Benchmark utilities. Pure measurement helpers. No mutation, no logging,
// no engine reruns beyond the caller's own invocations.

export interface TimingResult {
  label: string;
  iterations: number;
  totalMs: number;
  avgMs: number;
  minMs: number;
  maxMs: number;
}

export interface MemorySample {
  heapUsed: number;
  heapTotal: number;
  rss: number;
}

export interface MemoryBenchmark {
  label: string;
  peakHeap: number;
  avgHeap: number;
  deltaHeap: number;
  createdObjectsApprox: number;
  samples: MemorySample[];
}

export interface StageBenchmark {
  key: string;
  duration: number;
  cached: boolean;
}

export interface WorkspaceBenchmark {
  totalMs: number;
  runs: number;
  cacheHits: number;
  cacheMisses: number;
  cacheHitRatio: number;
  cacheMissRatio: number;
  stages: StageBenchmark[];
  avgStageMs: number;
  slowestStage: StageBenchmark | null;
  fastestStage: StageBenchmark | null;
}

export interface BenchmarkResult {
  name: string;
  dataset: string;
  timing: TimingResult;
  memory?: MemoryBenchmark;
  workspace?: WorkspaceBenchmark;
  meta?: Record<string, unknown>;
}

const perfNow = (): number => {
  if (typeof performance !== "undefined" && typeof performance.now === "function") {
    return performance.now();
  }
  return Date.now();
};

// Time a function `iterations` times and return aggregate stats.
export function time(label: string, fn: () => unknown, iterations = 1): TimingResult {
  let total = 0;
  let min = Infinity;
  let max = 0;
  for (let i = 0; i < iterations; i++) {
    const t0 = perfNow();
    fn();
    const dt = perfNow() - t0;
    total += dt;
    if (dt < min) min = dt;
    if (dt > max) max = dt;
  }
  return {
    label,
    iterations,
    totalMs: total,
    avgMs: total / iterations,
    minMs: min === Infinity ? 0 : min,
    maxMs: max,
  };
}

interface ProcessLike {
  memoryUsage?: () => { heapUsed: number; heapTotal: number; rss: number };
}

function readMemorySample(): MemorySample | null {
  const proc = (globalThis as unknown as { process?: ProcessLike }).process;
  if (proc && typeof proc.memoryUsage === "function") {
    const u = proc.memoryUsage();
    return { heapUsed: u.heapUsed, heapTotal: u.heapTotal, rss: u.rss };
  }
  return null;
}

// Sample memory around a function's execution. Falls back to zeros when
// process.memoryUsage is unavailable (browser).
export function sampleMemory(label: string, fn: () => unknown): MemoryBenchmark {
  const before = readMemorySample() ?? { heapUsed: 0, heapTotal: 0, rss: 0 };
  const samples: MemorySample[] = [before];
  fn();
  const after = readMemorySample() ?? { heapUsed: 0, heapTotal: 0, rss: 0 };
  samples.push(after);

  const heaps = samples.map((s) => s.heapUsed);
  const peakHeap = heaps.reduce((a, b) => Math.max(a, b), 0);
  const avgHeap = heaps.reduce((a, b) => a + b, 0) / Math.max(1, heaps.length);

  return {
    label,
    peakHeap,
    avgHeap,
    deltaHeap: after.heapUsed - before.heapUsed,
    // Rough proxy: byte-delta / 64 (avg object header) — informational only.
    createdObjectsApprox: Math.max(0, Math.round((after.heapUsed - before.heapUsed) / 64)),
    samples,
  };
}

import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";

// Extract stage-level benchmarks from a completed workspace state.
export function summarizeWorkspace(state: AnalysisWorkspace, totalMs: number): WorkspaceBenchmark {
  const stages: StageBenchmark[] = Object.values(state.stages).map((s) => ({
    key: s.key,
    duration: s.duration,
    cached: s.cached,
  }));

  const totalStageMs = stages.reduce((a, s) => a + s.duration, 0);
  const avgStageMs = stages.length > 0 ? totalStageMs / stages.length : 0;

  let slowest: StageBenchmark | null = null;
  let fastest: StageBenchmark | null = null;
  for (const s of stages) {
    if (!slowest || s.duration > slowest.duration) slowest = s;
    if (!fastest || s.duration < fastest.duration) fastest = s;
  }

  const hits = state.diagnostics.cacheHits;
  const misses = state.diagnostics.cacheMisses;
  const total = hits + misses;

  return {
    totalMs,
    runs: state.diagnostics.runs,
    cacheHits: hits,
    cacheMisses: misses,
    cacheHitRatio: total === 0 ? 0 : hits / total,
    cacheMissRatio: total === 0 ? 0 : misses / total,
    stages,
    avgStageMs,
    slowestStage: slowest,
    fastestStage: fastest,
  };
}
