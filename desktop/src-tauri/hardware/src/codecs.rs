use crate::CodecInfo;
use serde::{Deserialize, Serialize};
use std::{
    io::Read,
    path::Path,
    process::{Command, Stdio},
    time::{Duration, Instant},
};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EncoderValidation {
    pub encoder: String,
    pub status: String,
    pub detail: Option<String>,
    pub test: String,
    // FFmpeg default device only; success is not evidence for every adapter.
    pub adapter_id: Option<String>,
}

fn run(path: &Path, args: &[&str], deadline: Duration) -> Result<String, String> {
    let mut cmd = Command::new(path);
    cmd.args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }
    let mut child = cmd.spawn().map_err(|e| e.to_string())?;
    // Drain pipes concurrently so enumeration cannot block on a full pipe.
    let out = child.stdout.take().ok_or("No stdout pipe")?;
    let err = child.stderr.take().ok_or("No stderr pipe")?;
    let read = |mut stream: Box<dyn Read + Send>| {
        let mut bytes = vec![];
        let mut chunk = [0u8; 8192];
        loop {
            match stream.read(&mut chunk) {
                Ok(0) | Err(_) => break,
                Ok(n) => {
                    if bytes.len() < 1_048_576 {
                        bytes.extend_from_slice(&chunk[..n.min(1_048_576 - bytes.len())]);
                    }
                }
            }
        }
        bytes
    };
    let stdout = std::thread::spawn(move || read(Box::new(out)));
    let stderr = std::thread::spawn(move || read(Box::new(err)));
    let start = Instant::now();
    let result = loop {
        match child.try_wait() {
            Ok(Some(status)) => break Ok(status),
            Ok(None) if start.elapsed() < deadline => std::thread::sleep(Duration::from_millis(20)),
            Ok(None) => {
                let _ = child.kill();
                let _ = child.wait();
                break Err("Probe timed out".to_string());
            }
            Err(e) => {
                let _ = child.kill();
                let _ = child.wait();
                break Err(e.to_string());
            }
        }
    };
    let stdout = stdout.join().unwrap_or_default();
    let stderr = stderr.join().unwrap_or_default();
    let status = result?;
    if !status.success() {
        return Err(String::from_utf8_lossy(&stderr)
            .chars()
            .take(1200)
            .collect());
    }
    Ok(String::from_utf8_lossy(&stdout).into_owned())
}

pub fn codec_names(text: &str) -> Vec<String> {
    let mut result: Vec<String> = text
        .lines()
        .filter_map(|line| {
            let mut columns = line.split_whitespace();
            let flags = columns.next()?;
            let name = columns.next()?;
            if flags.len() == 6 && flags.starts_with('V') && name != "=" {
                Some(name.to_owned())
            } else {
                None
            }
        })
        .collect();
    result.sort();
    result.dedup();
    result
}
pub fn enumerate_codecs(path: &Path, warnings: &mut Vec<String>) -> CodecInfo {
    let mut read = |flag| match run(path, &["-hide_banner", flag], Duration::from_secs(10)) {
        Ok(text) => text,
        Err(e) => {
            warnings.push(format!("FFmpeg {flag}: {e}"));
            String::new()
        }
    };
    let encoders = codec_names(&read("-encoders"));
    let decoders = codec_names(&read("-decoders"));
    let hardware_accelerators = read("-hwaccels")
        .lines()
        .map(str::trim)
        .filter(|s| !s.is_empty() && !s.contains(':'))
        .map(str::to_owned)
        .collect();
    CodecInfo {
        encoders,
        decoders,
        hardware_accelerators,
        validations: vec![],
    }
}
pub fn validate_encoder(path: &Path, encoder: &str) -> EncoderValidation {
    // Deliberately tiny diagnostic, not a universal workload/quality threshold.
    let mut args = vec![
        "-hide_banner",
        "-loglevel",
        "error",
        "-nostdin",
        "-f",
        "lavfi",
        "-i",
        "color=c=black:s=128x128:r=30",
        "-frames:v",
        "3",
        "-an",
        "-pix_fmt",
        "yuv420p",
        "-c:v",
        encoder,
    ];
    // Forbid VideoToolbox's software fallback from masquerading as hardware.
    if encoder.ends_with("videotoolbox") {
        args.extend(["-allow_sw", "0"]);
    }
    args.extend(["-f", "null", "-"]);
    let result = run(path, &args, Duration::from_secs(10));
    EncoderValidation {
        encoder: encoder.into(),
        status: if result.is_ok() {
            "operational"
        } else {
            "failed"
        }
        .into(),
        detail: result.err(),
        test: "128x128 yuv420p, 3 frames, default FFmpeg device; not a benchmark".into(),
        adapter_id: None,
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn enumeration_does_not_imply_operational() {
        let names = codec_names(" V..... = Video\n V....D h264_nvenc NVIDIA\n A..... aac audio\n VFS..D libx264 AVC\n V....D h264_nvenc NVIDIA");
        assert_eq!(names, vec!["h264_nvenc", "libx264"]);
        let info = CodecInfo {
            encoders: names,
            ..Default::default()
        };
        assert!(info.validations.is_empty());
    }
    #[test]
    fn absent_encoder_program_is_failed_not_operational() {
        let v = validate_encoder(Path::new("/__teamcore_missing_ffmpeg__"), "h264_nvenc");
        assert_eq!(v.status, "failed");
        assert!(v.detail.is_some());
        assert!(v.adapter_id.is_none());
    }
    #[test]
    fn absent_ffmpeg_leaves_partial_report() {
        let mut warnings = vec![];
        let c = enumerate_codecs(Path::new("/__teamcore_missing_ffmpeg__"), &mut warnings);
        assert!(c.encoders.is_empty());
        assert_eq!(warnings.len(), 3);
    }
    #[cfg(unix)]
    #[test]
    fn hung_process_is_killed_at_deadline() {
        let r = run(
            Path::new("/bin/sh"),
            &["-c", "exec sleep 30"],
            Duration::from_millis(50),
        );
        assert_eq!(r.unwrap_err(), "Probe timed out");
    }
}

/// Decode a short portion of an explicitly selected local file to the null muxer.
/// Tests FFmpeg only, never claims control over the WebView decoder.
pub fn validate_decoder(path: &Path, input: &Path, acceleration: &str) -> EncoderValidation {
    let allowed = ["none", "d3d11va", "dxva2", "qsv", "cuda", "videotoolbox"];
    let test = "FFmpeg decode up to 30 frames from selected local media to null; not WebView playback";
    if !allowed.contains(&acceleration) || !input.is_file() {
        return EncoderValidation { encoder: acceleration.into(), status: "failed".into(), detail: Some("Unsupported decode path or missing local file".into()), test: test.into(), adapter_id: None };
    }
    let result = run(path, &["-hide_banner", "-v", "error", "-nostdin", "-hwaccel", acceleration, "-i", &input.to_string_lossy(), "-map", "0:v:0", "-frames:v", "30", "-an", "-f", "null", "-"], Duration::from_secs(15));
    EncoderValidation { encoder: acceleration.into(), status: if result.is_ok() { "operational" } else { "failed" }.into(), detail: result.err(), test: test.into(), adapter_id: None }
}
