// Read-only source; all comparison files are written to a separate, explicit folder.
import { spawnSync } from 'node:child_process';
import { statSync, mkdirSync, writeFileSync, realpathSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { performance } from 'node:perf_hooks';
const [input, destination, ffmpeg = 'ffmpeg', ffprobe = 'ffprobe'] = process.argv.slice(2);
if (!input || !destination) throw new Error('Usage: node proxy-codec-benchmark.mjs <original video> <separate output folder> [ffmpeg] [ffprobe]');
const source = realpathSync(input); const directory = resolve(destination); mkdirSync(directory, { recursive: true });
const run = (binary, args) => { const start = performance.now(); const result = spawnSync(binary, args, { encoding: 'utf8', timeout: 120000, maxBuffer: 4 * 1024 ** 2 }); return { elapsedMs: performance.now() - start, code: result.status, error: result.error?.message ?? result.stderr?.slice(-1500) ?? '', stdout: result.stdout ?? '' }; };
const probe = run(ffprobe, ['-v','error','-show_streams','-show_format','-of','json', source]); if (probe.code !== 0) throw new Error(probe.error);
const metadata = JSON.parse(probe.stdout); const stream = metadata.streams.find(s => s.codec_type === 'video'); if (!stream) throw new Error('No video stream');
const [num,den] = stream.avg_frame_rate.split('/').map(Number); const fps = num / den; const duration = Math.min(6, Number(stream.duration ?? metadata.format.duration));
const formats = [
  { name: 'H.264', file: 'proxy-h264.mp4', args: ['-c:v','libx264','-preset','veryfast','-crf','23','-maxrate','2500k','-bufsize','5000k','-g','12','-pix_fmt','yuv420p','-movflags','+faststart'] },
  { name: 'MJPEG', file: 'proxy-mjpeg.mov', args: ['-c:v','mjpeg','-q:v','5','-pix_fmt','yuvj420p'] },
  { name: 'ProRes Proxy', file: 'proxy-prores.mov', args: ['-c:v','prores_ks','-profile:v','0','-pix_fmt','yuv422p10le'] },
  { name: 'DNxHR LB', file: 'proxy-dnxhr.mov', args: ['-c:v','dnxhd','-profile:v','dnxhr_lb','-pix_fmt','yuv422p'] },
];
const results = [];
for (const format of formats) {
  const output = join(directory, format.file); if (resolve(output) === source) throw new Error('Output cannot overwrite original');
  const generated = run(ffmpeg, ['-v','error','-n','-i',source,'-t',String(duration),'-map','0:v:0','-map','0:a:0?','-vf','scale=-2:trunc(min(ih\\,720)/2)*2',...format.args,'-threads','2','-fps_mode','passthrough','-c:a','aac',output]);
  const seeks = []; if (generated.code === 0) for (const position of [duration * 0.2, duration * 0.5, duration * 0.8]) { const seek = run(ffmpeg,['-v','error','-ss',String(position),'-i',output,'-frames:v','1','-f','null','-']); seeks.push({ positionSeconds: position, elapsedMs: seek.elapsedMs, succeeded: seek.code === 0 }); }
  let timing = null;
  if (generated.code === 0) { const checked = run(ffprobe,['-v','error','-show_streams','-show_format','-of','json',output]); if (checked.code === 0) { const data = JSON.parse(checked.stdout); const video = data.streams.find(s=>s.codec_type==='video'); const [a,b] = video.avg_frame_rate.split('/').map(Number); timing = { fps: a/b, durationSeconds: Number(video.duration ?? data.format.duration), audioPreserved: data.streams.some(s=>s.codec_type==='audio') }; } }
  results.push({ timing, codec: format.name, file: format.file, succeeded: generated.code === 0, generationMs: generated.elapsedMs, fileSizeBytes: generated.code === 0 ? statSync(output).size : null, seeks, error: generated.code === 0 ? null : generated.error, cpuUsage: null, gpuUsage: null, peakMemory: null, webView2Compatibility: 'Not measured' });
}
const report = { platform: process.platform, sampleSeconds: duration, originalFps: fps, measuredAt: new Date().toISOString(), notes: 'Six-second local sample only. Timed seeks include process startup. No Windows WebView2, GPU or memory measurements are implied.', results };
writeFileSync(join(directory,'codec-benchmark.json'), JSON.stringify(report,null,2)); console.log(JSON.stringify(report,null,2));
