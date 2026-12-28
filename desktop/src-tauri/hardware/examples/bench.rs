//! Standalone, read-only performance baseline for one local video.
//! Usage: bench <video> <ffmpeg> <ffprobe>
//! Prints a JSON report. The video is only read; temporary encodes go to the
//! system temp folder and are deleted. Nothing leaves the computer.
//! Measures the media/decoder/encoder layer only, not the application's player.
use serde_json::{json, Value};
use std::{
    io::Read,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    time::{Duration, Instant},
};

struct Ran {
    ok: bool,
    timed_out: bool,
    seconds: f64,
    stdout: String,
    stderr: String,
}

fn run(program: &Path, args: &[String], deadline: Duration) -> Ran {
    let mut cmd = Command::new(program);
    cmd.args(args).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }
    let start = Instant::now();
    let mut child = match cmd.spawn() {
        Ok(child) => child,
        Err(error) => {
            return Ran { ok: false, timed_out: false, seconds: 0.0, stdout: String::new(), stderr: error.to_string() }
        }
    };
    // Drain both pipes concurrently so a full pipe cannot stall the tool.
    let drain = |stream: Option<Box<dyn Read + Send>>| {
        std::thread::spawn(move || {
            let mut bytes = Vec::new();
            if let Some(mut stream) = stream {
                let _ = stream.read_to_end(&mut bytes);
            }
            String::from_utf8_lossy(&bytes).into_owned()
        })
    };
    let out = drain(child.stdout.take().map(|s| Box::new(s) as Box<dyn Read + Send>));
    let err = drain(child.stderr.take().map(|s| Box::new(s) as Box<dyn Read + Send>));
    let mut timed_out = false;
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break Some(status),
            Ok(None) if start.elapsed() < deadline => std::thread::sleep(Duration::from_millis(5)),
            Ok(None) => {
                timed_out = true;
                let _ = child.kill();
                let _ = child.wait();
                break None;
            }
            Err(_) => break None,
        }
    };
    let seconds = start.elapsed().as_secs_f64();
    Ran {
        ok: status.map(|s| s.success()).unwrap_or(false),
        timed_out,
        seconds,
        stdout: out.join().unwrap_or_default(),
        stderr: err.join().unwrap_or_default(),
    }
}

fn strings(items: &[&str]) -> Vec<String> {
    items.iter().map(|s| s.to_string()).collect()
}

fn round(value: f64, digits: i32) -> f64 {
    let scale = 10f64.powi(digits);
    (value * scale).round() / scale
}

/// "30000/1001" -> 29.97
fn rate(text: Option<&str>) -> Option<f64> {
    let text = text?;
    let mut parts = text.split('/');
    let top: f64 = parts.next()?.parse().ok()?;
    let bottom: f64 = parts.next().and_then(|v| v.parse().ok()).unwrap_or(1.0);
    (bottom > 0.0 && top > 0.0).then(|| top / bottom)
}

/// Median / 95th percentile / worst of a list of timings, in milliseconds.
fn summary(mut ms: Vec<f64>) -> Value {
    if ms.is_empty() {
        return Value::Null;
    }
    ms.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let at = |q: f64| ms[((ms.len() - 1) as f64 * q).round() as usize];
    json!({ "samples": ms.len(), "medianMs": round(at(0.5), 1), "p95Ms": round(at(0.95), 1), "worstMs": round(ms[ms.len() - 1], 1) })
}

/// Last "frame= N" progress value FFmpeg wrote.
fn frames_done(stderr: &str) -> Option<u64> {
    let index = stderr.rfind("frame=")?;
    stderr[index + 6..].trim_start().split(|c: char| !c.is_ascii_digit()).next()?.parse().ok()
}

fn tail(text: &str) -> String {
    let lines: Vec<&str> = text.lines().filter(|l| !l.trim().is_empty()).collect();
    lines[lines.len().saturating_sub(3)..].join(" | ")
}

fn main() {
    let args: Vec<PathBuf> = std::env::args_os().skip(1).map(PathBuf::from).collect();
    if args.len() < 3 {
        eprintln!("Usage: bench <video> <ffmpeg> <ffprobe>");
        std::process::exit(2);
    }
    let (video, ffmpeg, ffprobe) = (&args[0], &args[1], &args[2]);
    let input = video.to_string_lossy().into_owned();
    let size_bytes = std::fs::metadata(video).map(|m| m.len()).ok();
    if size_bytes.is_none() {
        eprintln!("Video not found: {input}");
        std::process::exit(1);
    }

    // ---- 1. What the file is -------------------------------------------------
    let probe = run(
        ffprobe,
        &strings(&["-v", "error", "-print_format", "json", "-show_format", "-show_streams", &input]),
        Duration::from_secs(120),
    );
    let info: Value = serde_json::from_str(&probe.stdout).unwrap_or(Value::Null);
    let streams = info["streams"].as_array().cloned().unwrap_or_default();
    let v = streams.iter().find(|s| s["codec_type"] == "video").cloned().unwrap_or(Value::Null);
    let a = streams.iter().find(|s| s["codec_type"] == "audio").cloned().unwrap_or(Value::Null);
    if v.is_null() {
        eprintln!("No video stream could be read: {}", tail(&probe.stderr));
        std::process::exit(1);
    }
    let duration = info["format"]["duration"].as_str().and_then(|d| d.parse::<f64>().ok()).unwrap_or(0.0);
    let real = rate(v["r_frame_rate"].as_str());
    let average = rate(v["avg_frame_rate"].as_str());
    let fps = average.or(real).unwrap_or(25.0);
    let variable = match (real, average) {
        (Some(r), Some(avg)) => Some((r - avg).abs() / r > 0.01),
        _ => None,
    };
    let media = json!({
        "fileName": video.file_name().map(|n| n.to_string_lossy().into_owned()),
        "sizeBytes": size_bytes,
        "container": info["format"]["format_name"],
        "durationSeconds": round(duration, 3),
        "overallBitrate": info["format"]["bit_rate"],
        "video": {
            "codec": v["codec_name"], "profile": v["profile"], "pixelFormat": v["pix_fmt"],
            "width": v["width"], "height": v["height"], "fieldOrder": v["field_order"],
            "nominalFrameRate": real.map(|r| round(r, 3)), "averageFrameRate": average.map(|r| round(r, 3)),
            "variableFrameRateSuspected": variable, "bitrate": v["bit_rate"],
            "bFrames": v["has_b_frames"],
        },
        "audio": if a.is_null() { Value::Null } else { json!({
            "codec": a["codec_name"], "sampleRate": a["sample_rate"], "channels": a["channels"], "bitrate": a["bit_rate"],
        }) },
    });

    // Deterministic sample points so repeated runs on the same file are comparable.
    let usable = (duration - 15.0).max(0.0);
    let points: Vec<f64> = (1..=12).map(|i| round(usable * i as f64 / 13.0, 3)).collect();
    let middle = round(usable * 0.5, 3);

    // ---- 2. Keyframe spacing (three 60 s windows) ----------------------------
    let mut gaps: Vec<f64> = Vec::new();
    let mut keyframe_error = None;
    for fraction in [0.1, 0.5, 0.9] {
        let start = round(usable * fraction, 3);
        let scan = run(
            ffprobe,
            &strings(&["-v", "error", "-select_streams", "v:0", "-skip_frame", "nokey", "-show_entries", "frame=pts_time",
                "-of", "csv=p=0", "-read_intervals", &format!("{start}%+60"), &input]),
            Duration::from_secs(180),
        );
        if !scan.ok {
            keyframe_error = Some(if scan.timed_out { "timed out".to_string() } else { tail(&scan.stderr) });
            continue;
        }
        let times: Vec<f64> = scan.stdout.lines().filter_map(|l| l.trim().trim_end_matches(',').parse().ok()).collect();
        gaps.extend(times.windows(2).map(|w| w[1] - w[0]).filter(|g| *g > 0.0));
    }
    gaps.sort_by(|x, y| x.partial_cmp(y).unwrap_or(std::cmp::Ordering::Equal));
    let keyframes = if gaps.is_empty() {
        json!({ "measured": false, "reason": keyframe_error.unwrap_or_else(|| "fewer than two keyframes in the sampled windows".into()) })
    } else {
        let median = gaps[gaps.len() / 2];
        json!({
            "measured": true, "sampledGaps": gaps.len(),
            "medianGapSeconds": round(median, 3), "longestGapSeconds": round(gaps[gaps.len() - 1], 3),
            "shortestGapSeconds": round(gaps[0], 3), "medianGapFrames": (median * fps).round() as u64,
        })
    };

    // ---- 3. Time to show the first picture -----------------------------------
    let open = run(ffmpeg, &strings(&["-v", "error", "-i", &input, "-frames:v", "1", "-an", "-f", "null", "-"]), Duration::from_secs(120));
    let open_json = json!({ "ok": open.ok, "ms": round(open.seconds * 1000.0, 1), "error": (!open.ok).then(|| tail(&open.stderr)) });

    // Cost of merely starting the tool, so it can be subtracted from the timings below.
    let mut starts: Vec<f64> = (0..5).map(|_| run(ffmpeg, &strings(&["-version"]), Duration::from_secs(30)).seconds * 1000.0).collect();
    starts.sort_by(|x, y| x.partial_cmp(y).unwrap_or(std::cmp::Ordering::Equal));
    let process_start_ms = round(starts[2], 1);

    // ---- 4. Jumping to a moment ----------------------------------------------
    // exact = the requested frame (decodes forward from the keyframe before it);
    // nearestKeyframe = the cheapest possible jump. Both include process start-up.
    let mut exact = Vec::new();
    let mut nearest = Vec::new();
    let mut seek_failures = 0;
    for point in &points {
        let at = point.to_string();
        let e = run(ffmpeg, &strings(&["-v", "error", "-ss", &at, "-i", &input, "-frames:v", "1", "-an", "-f", "null", "-"]), Duration::from_secs(120));
        let n = run(ffmpeg, &strings(&["-v", "error", "-noaccurate_seek", "-ss", &at, "-i", &input, "-frames:v", "1", "-an", "-f", "null", "-"]), Duration::from_secs(120));
        if e.ok { exact.push(e.seconds * 1000.0) } else { seek_failures += 1 }
        if n.ok { nearest.push(n.seconds * 1000.0) } else { seek_failures += 1 }
    }
    let seeking = json!({ "positionsSeconds": points, "exactFrame": summary(exact), "nearestKeyframe": summary(nearest), "failures": seek_failures });

    // ---- 5. Decoding speed over 10 s from the middle --------------------------
    let span = duration.min(10.0).max(1.0);
    let decode = |extra: &[&str]| -> Value {
        let mut list = strings(&["-v", "error", "-stats"]);
        list.extend(strings(extra));
        list.extend(strings(&["-ss", &middle.to_string(), "-t", &span.to_string(), "-i", &input, "-an", "-f", "null", "-"]));
        let ran = run(ffmpeg, &list, Duration::from_secs(300));
        match (ran.ok, frames_done(&ran.stderr)) {
            (true, Some(frames)) if ran.seconds > 0.0 => {
                let speed = frames as f64 / ran.seconds;
                json!({ "ok": true, "frames": frames, "seconds": round(ran.seconds, 2), "framesPerSecond": round(speed, 1), "timesRealTime": round(speed / fps, 2) })
            }
            _ => json!({ "ok": false, "timedOut": ran.timed_out, "error": tail(&ran.stderr) }),
        }
    };
    let decoding = json!({ "sampleSeconds": round(span, 2), "processor": decode(&[]), "graphicsAssistedAuto": decode(&["-hwaccel", "auto"]) });

    // ---- 6. Encoding speed (same 10 s, Full HD, the app's current settings) ---
    let temp = std::env::temp_dir().join(format!("teamcore-bench-{}.mp4", std::process::id()));
    let encoders: [(&str, &[&str]); 5] = [
        ("libx264", &["-c:v", "libx264", "-preset", "veryfast", "-crf", "19"]),
        ("h264_nvenc", &["-c:v", "h264_nvenc", "-preset", "p4", "-rc", "vbr", "-cq", "21", "-b:v", "0"]),
        ("h264_qsv", &["-c:v", "h264_qsv", "-preset", "veryfast", "-global_quality", "21"]),
        ("h264_amf", &["-c:v", "h264_amf", "-quality", "speed", "-rc", "cqp", "-qp_i", "20", "-qp_p", "22"]),
        ("h264_videotoolbox", &["-c:v", "h264_videotoolbox", "-b:v", "14M", "-allow_sw", "1"]),
    ];
    let mut encoding = Vec::new();
    for (name, settings) in encoders {
        let mut list = strings(&["-y", "-v", "error", "-stats", "-ss", &middle.to_string(), "-t", &span.to_string(), "-i", &input,
            "-an", "-vf", "scale=-2:1080", "-pix_fmt", "yuv420p"]);
        list.extend(strings(settings));
        list.push(temp.to_string_lossy().into_owned());
        let ran = run(ffmpeg, &list, Duration::from_secs(600));
        let bytes = std::fs::metadata(&temp).map(|m| m.len()).unwrap_or(0);
        let _ = std::fs::remove_file(&temp);
        encoding.push(match (ran.ok && bytes > 0, frames_done(&ran.stderr)) {
            (true, Some(frames)) => {
                let speed = frames as f64 / ran.seconds;
                json!({ "encoder": name, "ok": true, "frames": frames, "seconds": round(ran.seconds, 2),
                    "framesPerSecond": round(speed, 1), "timesRealTime": round(speed / fps, 2), "outputBytes": bytes })
            }
            _ => json!({ "encoder": name, "ok": false, "timedOut": ran.timed_out, "error": tail(&ran.stderr) }),
        });
    }

    let report = json!({
        "schemaVersion": 1,
        "tool": "teamcore-video-benchmark",
        "scope": "Media, decoder and encoder layer only. Does not measure the application's player, timeline or graphics.",
        "notMeasured": ["processor usage", "graphics usage", "memory usage", "dropped frames in the player", "interface redraws"],
        "platform": { "os": std::env::consts::OS, "arch": std::env::consts::ARCH },
        "media": media,
        "keyframes": keyframes,
        "toolStartMs": process_start_ms,
        "open": open_json,
        "seeking": seeking,
        "decoding": decoding,
        "encodingFullHd": encoding,
    });
    println!("{}", serde_json::to_string_pretty(&report).expect("serializable report"));
}
