/** Rust diagnostics wire contract. null means unavailable, never zero/estimated.
 * No whole-computer tier, AI compatibility decision, or automatic device choice.
 * This phase deliberately has no UI or automatic invocation.
 */
export interface HardwareMemoryBudget {
  budgetBytes: number;
  currentUsageBytes: number;
  availableForReservationBytes: number;
  currentReservationBytes: number;
}
export interface HardwareAdapter {
  id: string;
  model: string;
  vendor: string;
  vendorId: number | null;
  deviceId: number | null;
  software: boolean;
  memoryModel: "unknown" | "software" | "dxgi" | "unified" | "dedicated";
  dedicatedVideoMemoryBytes: number | null;
  dedicatedSystemMemoryBytes: number | null;
  sharedSystemMemoryBytes: number | null;
  localBudget: HardwareMemoryBudget | null;
  nonLocalBudget: HardwareMemoryBudget | null;
  unifiedSystemMemoryBytes: number | null;
  recommendedWorkingSetBytes: number | null;
  currentAllocatedBytes: number | null;
  capabilities: string[];
}
export interface HardwareEncoderValidation {
  encoder: string;
  status: "operational" | "failed";
  detail: string | null;
  test: string;
  /** null: probe uses FFmpeg's default adapter, not a certified adapter mapping. */
  adapterId: string | null;
}
export interface HardwareProfile {
  schemaVersion: 1;
  platform: string;
  architecture: string;
  capturedAtUnixMs: number;
  cpu: { model: string | null; vendor: string | null; physicalCores: number | null; logicalCores: number };
  ram: { totalBytes: number; availableBytes: number };
  gpus: HardwareAdapter[];
  storage: { cachePath: string; queriedPath: string | null; totalBytes: number | null; availableBytes: number | null };
  ffmpeg: {
    /** Enumerated video codecs, not proof of runtime operation or performance. */
    encoders: string[];
    decoders: string[];
    hardwareAccelerators: string[];
    validations: HardwareEncoderValidation[];
  };
  warnings: string[];
}