# Hardware Detection — Phase 1

Independent, read-only Rust crate, called only by the on-demand Tauri
`detect_hardware` command. No startup invocation, UI, device ranking, Performance
Manager, AI model, playback, annotation or export-pipeline changes.

## Measurements

- CPU brand/vendor, physical and logical cores; system total/available RAM.
- Windows: **every** readable DXGI adapter, stable LUID, vendor/device IDs,
  software flag, dedicated video/system and shared system memory. Query
  `IDXGIAdapter3::QueryVideoMemoryInfo` for local and non-local segment budgets,
  usage and reservations separately. A failed description/budget is a warning,
  not a reason to discard other adapters or stop application startup.
- macOS: **every** Metal device, registry ID, low-power/removable/headless flags,
  unified-memory model, Metal working-set recommendation and allocated memory.
  Unified RAM is system RAM, not dedicated VRAM. Metal does not expose physical
  dedicated VRAM; its value remains null on discrete devices rather than using
  `recommendedMaxWorkingSetSize` as a substitute.
- Capacity/free space of the volume containing the actual app cache path. If
  not created yet, use its nearest existing parent. Never create a directory or
  query a guessed boot disk just to fill the report.
- FFmpeg video encoders/decoders and hardware-acceleration backends. All are
  **enumerated**, not automatically operational. Selected H.264/HEVC/AV1 hardware
  encoders plus `libx264` receive a real three-frame 128x128 encoding probe. Each
  child process has a ten-second deadline and is killed/reaped on timeout;
  stdout/stderr are drained with bounded storage. No output videos are written.
  VideoToolbox software fallback is disabled **for the diagnostic only**.

Codec probes use FFmpeg's default adapter (`adapterId: null`). Success proves
only that one tiny encoding operation worked, not a resolution/FPS benchmark,
decoder validation, a specific adapter match, or operational status of every GPU.
The existing software export fallback remains untouched. Unsupported platforms,
missing FFmpeg and unavailable information produce empty/null fields and warnings.

## Local verification

```sh
cargo test --manifest-path desktop/src-tauri/hardware/Cargo.toml --jobs 2 -- --test-threads=2
cargo run --manifest-path desktop/src-tauri/hardware/Cargo.toml --example detect -- /actual/app/cache /path/to/ffmpeg
```

The two real-FFmpeg integration tests are explicitly ignored without a binary.
Set `TEAMCORE_TEST_FFMPEG` to the executable and add `--include-ignored` to the
test runner arguments to exercise them. Native workflows do this automatically.
The application lock retains its previous Tauri/dependency versions; the shell
plugin is pinned to compatible `2.3.3` rather than forcing an unrelated engine
upgrade when the previously missing lock entry is resolved.

From an installed Tauri application, `detect_hardware` resolves its real
`app_cache_dir` and **bundled** FFmpeg (no user-provided path, no PATH override).
The example takes explicit paths to enable testing without the UI or Tauri.

Native Windows/macOS build workflows run platform tests and print a structured
report before packaging. DXGI/Metal native tests compare enumeration with the OS
API directly; passing on a single-adapter runner does not certify a real
multi-adapter machine. Final acceptance requires Windows multi-GPU and Apple
Silicon/Intel device runs, including memory/budget inspection. Cross-compilation
is not native execution or installer validation.

Future playback/proxy, graphics, isolation and export capability profiles must
remain independent and use actual measurements. This phase deliberately assigns
no global performance tier, fixed resource threshold or model compatibility.
## Video benchmark

`cargo run --release --example bench -- <video> <ffmpeg> <ffprobe>` prints a read-only JSON baseline for one local video (media facts, keyframe spacing, open time, seek timings, decode and encode speed). It measures the media layer only, not the application player. The Windows workflow packages it with `Run Video Benchmark.bat` in the `teamcore-hardware-check-windows` artifact.
