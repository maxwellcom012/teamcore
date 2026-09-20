// Runs player segmentation off the main thread so drawing, scrubbing and
// playback stay smooth while a frame is being analysed.

import {
  segmentForeground,
  type SegmentationQuality,
} from "@/lib/telestration/segmentation";

interface RequestMessage {
  id: number;
  width: number;
  height: number;
  quality: SegmentationQuality;
  sensitivity: number;
  buffer: ArrayBuffer;
}

self.onmessage = (event: MessageEvent<RequestMessage>) => {
  const { id, width, height, quality, sensitivity, buffer } = event.data;
  const pixels = new Uint8ClampedArray(buffer);
  const result = segmentForeground(pixels, width, height, { quality, sensitivity });
  const alpha = result.alpha;
  (self as unknown as Worker).postMessage(
    {
      id,
      width: result.width,
      height: result.height,
      confidence: result.confidence,
      foregroundRatio: result.foregroundRatio,
      alpha: alpha.buffer,
    },
    [alpha.buffer],
  );
};
