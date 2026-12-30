import type { HardwareProfile, HardwareEncoderValidation } from '../../core/contracts/hardware-profile';
import { runningInTauri } from '../shell/tauri-shell';
export interface NativeSample {
  capturedAtUnixMs: number; sampleCostMs: number; cpuPercent: number | null; logicalCores: number;
  totalMemoryBytes: number | null; availableMemoryBytes: number | null; memoryPressurePercent: number | null;
  appCpuPercent: number | null; appMemoryBytes: number | null; appProcessCount: number; appScope: string;
  gpuUsagePercent: number | null; gpuMemoryBytes: number | null;
}
export interface NativePerformance { available: boolean; sample(): Promise<NativeSample>; hardware(): Promise<HardwareProfile>; decoder(path: string, acceleration: string): Promise<HardwareEncoderValidation> }
export function createNativePerformance(): NativePerformance {
  const invoke = async <T>(command: string, args?: Record<string, unknown>) => (await import('@tauri-apps/api/core')).invoke<T>(command, args);
  return { available: runningInTauri(), sample: () => invoke('performance_sample'), hardware: () => invoke('detect_hardware'), decoder: (path, acceleration) => invoke('test_decoder', { path, acceleration }) };
}
