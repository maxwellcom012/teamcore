#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod proxy_commands;
mod performance_commands;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fs;
use std::path::{Component, Path, PathBuf};
use tauri::{AppHandle, Manager};
use tauri_plugin_shell::ShellExt;

// On-demand only. Never called from setup, playback, drawing or export.
#[tauri::command]
async fn detect_hardware(app: AppHandle) -> Result<teamcore_hardware::HardwareProfile, String> {
    let cache = app.path().app_cache_dir().map_err(|error| error.to_string())?;
    let binary_name = if cfg!(windows) { "ffmpeg.exe" } else { "ffmpeg" };
    let ffmpeg = std::env::current_exe().ok()
        .and_then(|path| path.parent().map(|parent| parent.join(binary_name)))
        .filter(|path| path.is_file())
        .or_else(|| app.path().resource_dir().ok().map(|path| path.join(binary_name)).filter(|path| path.is_file()));
    tauri::async_runtime::spawn_blocking(move || {
        std::panic::catch_unwind(|| teamcore_hardware::detect(&cache, ffmpeg.as_deref()))
            .map_err(|_| "Hardware diagnostics failed; application features remain available".to_owned())
    }).await.map_err(|error| format!("Hardware diagnostic worker failed: {error}"))?
}

#[derive(Serialize)]
struct HostInfo {
    ffmpeg: bool,
    ffmpeg_version: Option<String>,
    gpu_acceleration: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ClipInfo {
    duration_seconds: f64,
    width: u32,
    height: u32,
    frame_rate: f64,
    video_codec: String,
    audio_codec: Option<String>,
    keyframe_interval_seconds: Option<f64>,
}

async fn run_sidecar(app: &AppHandle, program: &str, args: Vec<String>) -> Result<Vec<u8>, String> {
    let output = app
        .shell()
        .sidecar(program)
        .map_err(|error| format!("Could not locate bundled {program}: {error}"))?
        .args(args)
        .output()
        .await
        .map_err(|error| format!("Could not start {program}: {error}"))?;
    if !output.status.success() {
        let detail = String::from_utf8_lossy(&output.stderr);
        return Err(format!("{program} failed: {}", detail.trim()));
    }
    Ok(output.stdout)
}

fn unique_path(directory: &Path, stem: &str, extension: &str) -> PathBuf {
    let nonce = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_millis())
        .unwrap_or(0);
    directory.join(format!("{stem}-{nonce}.{extension}"))
}

fn cached_input(app: &AppHandle, relative: &str) -> Result<PathBuf, String> {
    let path = Path::new(relative);
    if path.is_absolute()
        || path
            .components()
            .any(|part| !matches!(part, Component::Normal(_)))
    {
        return Err("Invalid cache path".into());
    }
    let root = app
        .path()
        .app_cache_dir()
        .map_err(|error| error.to_string())?;
    let input = root.join(path);
    if !input.is_file() {
        return Err("The captured video is missing from the local cache".into());
    }
    Ok(input)
}

#[tauri::command]
async fn host_info(app: AppHandle) -> HostInfo {
    match run_sidecar(&app, "ffmpeg", vec!["-version".into()]).await {
        Ok(bytes) => {
            let text = String::from_utf8_lossy(&bytes);
            HostInfo {
                ffmpeg: true,
                ffmpeg_version: text.lines().next().map(str::to_owned),
                gpu_acceleration: false,
            }
        }
        Err(_) => HostInfo {
            ffmpeg: false,
            ffmpeg_version: None,
            gpu_acceleration: false,
        },
    }
}

#[tauri::command]
async fn probe_media(app: AppHandle, path: String) -> Result<ClipInfo, String> {
    let bytes = run_sidecar(
        &app,
        "ffprobe",
        vec![
            "-v".into(),
            "error".into(),
            "-select_streams".into(),
            "v:0".into(),
            "-show_entries".into(),
            "stream=width,height,avg_frame_rate,duration,codec_name:format=duration".into(),
            "-of".into(),
            "json".into(),
            path,
        ],
    )
    .await?;
    let value: Value = serde_json::from_slice(&bytes).map_err(|error| error.to_string())?;
    let stream = value["streams"]
        .as_array()
        .and_then(|streams| streams.first())
        .ok_or("No video stream found")?;
    let number = |value: &Value| {
        value
            .as_f64()
            .or_else(|| value.as_str()?.parse::<f64>().ok())
    };
    let duration = number(&stream["duration"])
        .or_else(|| number(&value["format"]["duration"]))
        .unwrap_or(0.0);
    let rate = stream["avg_frame_rate"].as_str().unwrap_or("0/1");
    let mut parts = rate.split('/');
    let numerator = parts
        .next()
        .and_then(|part| part.parse::<f64>().ok())
        .unwrap_or(0.0);
    let denominator = parts
        .next()
        .and_then(|part| part.parse::<f64>().ok())
        .unwrap_or(1.0);
    Ok(ClipInfo {
        duration_seconds: duration,
        width: stream["width"].as_u64().unwrap_or(0) as u32,
        height: stream["height"].as_u64().unwrap_or(0) as u32,
        video_codec: stream["codec_name"]
            .as_str()
            .unwrap_or("unknown")
            .to_owned(),
        audio_codec: None,
        keyframe_interval_seconds: None,
        frame_rate: if denominator > 0.0 {
            numerator / denominator
        } else {
            0.0
        },
    })
}

// Compatibility command retained for earlier local callers; it uses the same safe proxy service.
#[tauri::command]
async fn make_proxy(app: AppHandle, input_path: String, height: u32) -> Result<String, String> {
    let base = app.path().app_cache_dir().map_err(|error| error.to_string())?.to_string_lossy().into_owned();
    let id = format!("legacy-{}-{}", std::process::id(), std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|e| e.to_string())?.as_nanos());
    let settings = teamcore_proxy::Settings { height, crf: 23, bitrate_kbps: 2500, audio: true, max_cache_bytes: 10 * 1024u64.pow(3), max_concurrent: 1 };
    proxy_commands::proxy_generate(app, id, input_path, base, settings, tauri::ipc::Channel::new(|_| Ok(()))).await.map(|output| output.path)
}

#[tauri::command]
async fn cut_clip(
    app: AppHandle,
    input_path: String,
    start_seconds: f64,
    end_seconds: f64,
) -> Result<String, String> {
    if !start_seconds.is_finite()
        || !end_seconds.is_finite()
        || start_seconds < 0.0
        || end_seconds <= start_seconds
    {
        return Err("Invalid clip range".into());
    }
    let directory = app
        .path()
        .app_cache_dir()
        .map_err(|error| error.to_string())?
        .join("cuts");
    fs::create_dir_all(&directory).map_err(|error| error.to_string())?;
    let output = unique_path(&directory, "clip", "mp4");
    run_sidecar(
        &app,
        "ffmpeg",
        vec![
            "-y".into(),
            "-i".into(),
            input_path,
            "-ss".into(),
            start_seconds.to_string(),
            "-to".into(),
            end_seconds.to_string(),
            "-c:v".into(),
            "libx264".into(),
            "-preset".into(),
            "medium".into(),
            "-crf".into(),
            "18".into(),
            "-c:a".into(),
            "aac".into(),
            "-b:a".into(),
            "192k".into(),
            "-movflags".into(),
            "+faststart".into(),
            output.to_string_lossy().into_owned(),
        ],
    )
    .await?;
    Ok(output.to_string_lossy().into_owned())
}

#[tauri::command]
async fn extract_frame(
    app: AppHandle,
    input_path: String,
    frame: u64,
    frame_rate: f64,
) -> Result<Vec<u8>, String> {
    if !frame_rate.is_finite() || frame_rate <= 0.0 {
        return Err("Invalid frame rate".into());
    }
    let directory = app
        .path()
        .app_cache_dir()
        .map_err(|error| error.to_string())?
        .join("frames");
    fs::create_dir_all(&directory).map_err(|error| error.to_string())?;
    let output = unique_path(&directory, "frame", "jpg");
    let time = frame as f64 / frame_rate;
    run_sidecar(
        &app,
        "ffmpeg",
        vec![
            "-y".into(),
            "-ss".into(),
            time.to_string(),
            "-i".into(),
            input_path,
            "-frames:v".into(),
            "1".into(),
            "-q:v".into(),
            "2".into(),
            output.to_string_lossy().into_owned(),
        ],
    )
    .await?;
    let bytes = fs::read(&output).map_err(|error| error.to_string())?;
    let _ = fs::remove_file(output);
    Ok(bytes)
}

#[tauri::command]
async fn convert_webm_to_mp4(
    app: AppHandle,
    cache_path: String,
    output_path: String,
) -> Result<String, String> {
    let input = cached_input(&app, &cache_path)?;
    let mut output = PathBuf::from(output_path);
    if output.extension().is_none() {
        output.set_extension("mp4");
    }
    if let Some(parent) = output.parent() {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    run_sidecar(
        &app,
        "ffmpeg",
        vec![
            "-y".into(),
            "-i".into(),
            input.to_string_lossy().into_owned(),
            "-map".into(),
            "0:v:0".into(),
            "-map".into(),
            "0:a?".into(),
            "-c:v".into(),
            "libx264".into(),
            "-preset".into(),
            "slow".into(),
            "-crf".into(),
            "17".into(),
            "-pix_fmt".into(),
            "yuv420p".into(),
            "-r".into(),
            "60".into(),
            "-c:a".into(),
            "aac".into(),
            "-b:a".into(),
            "192k".into(),
            "-movflags".into(),
            "+faststart".into(),
            output.to_string_lossy().into_owned(),
        ],
    )
    .await?;
    let _ = fs::remove_file(input);
    Ok(output.to_string_lossy().into_owned())
}

#[derive(Deserialize)]
struct SourceAudioTrim {
    path: String,
    start: f64,
    end: f64,
}

#[tauri::command]
async fn convert_sequence_to_mp4(
    app: AppHandle,
    cache_paths: Vec<String>,
    audio_sources: Vec<SourceAudioTrim>,
    output_path: String,
) -> Result<String, String> {
    if cache_paths.is_empty() || cache_paths.len() != audio_sources.len() {
        return Err("The sequence is empty".into());
    }
    let directory = app
        .path()
        .app_cache_dir()
        .map_err(|error| error.to_string())?
        .join("sequence");
    fs::create_dir_all(&directory).map_err(|error| error.to_string())?;
    let mut segments = Vec::new();
    for (relative, audio) in cache_paths.iter().zip(audio_sources.iter()) {
        if !audio.start.is_finite()
            || !audio.end.is_finite()
            || audio.start < 0.0
            || audio.end <= audio.start
        {
            return Err("Invalid original audio trim".into());
        }
        let input = cached_input(&app, relative)?;
        let bytes = run_sidecar(
            &app,
            "ffprobe",
            vec![
                "-v".into(),
                "error".into(),
                "-select_streams".into(),
                "a".into(),
                "-show_entries".into(),
                "stream=index".into(),
                "-of".into(),
                "json".into(),
                audio.path.clone(),
            ],
        )
        .await?;
        let probe: Value = serde_json::from_slice(&bytes).map_err(|error| error.to_string())?;
        let has_audio = probe["streams"]
            .as_array()
            .map(|v| !v.is_empty())
            .unwrap_or(false);
        let segment = unique_path(&directory, "segment", "mp4");
        let mut args: Vec<String> = vec![
            "-y".into(),
            "-i".into(),
            input.to_string_lossy().into_owned(),
        ];
        if has_audio {
            args.extend([
                "-ss".into(),
                audio.start.to_string(),
                "-t".into(),
                (audio.end - audio.start).to_string(),
                "-i".into(),
                audio.path.clone(),
            ]);
        } else {
            args.extend([
                "-f".into(),
                "lavfi".into(),
                "-i".into(),
                "anullsrc=r=48000:cl=stereo".into(),
                "-shortest".into(),
            ]);
        }
        args.extend([
            "-map".into(),
            "0:v:0".into(),
            "-map".into(),
            "1:a:0".into(),
            "-af".into(),
            "apad".into(),
            "-shortest".into(),
            "-c:v".into(),
            "libx264".into(),
            "-preset".into(),
            "medium".into(),
            "-crf".into(),
            "17".into(),
            "-pix_fmt".into(),
            "yuv420p".into(),
            "-r".into(),
            "60".into(),
            "-c:a".into(),
            "aac".into(),
            "-ar".into(),
            "48000".into(),
            "-ac".into(),
            "2".into(),
            "-b:a".into(),
            "192k".into(),
            segment.to_string_lossy().into_owned(),
        ]);
        run_sidecar(&app, "ffmpeg", args).await?;
        segments.push(segment);
    }
    let list = unique_path(&directory, "inputs", "txt");
    let contents = segments
        .iter()
        .map(|p| {
            format!(
                "file '{}'\n",
                p.to_string_lossy()
                    .replace('\\', "/")
                    .replace('\'', "'\\''")
            )
        })
        .collect::<String>();
    fs::write(&list, contents).map_err(|error| error.to_string())?;
    let mut output = PathBuf::from(output_path);
    if output.extension().is_none() {
        output.set_extension("mp4");
    }
    run_sidecar(
        &app,
        "ffmpeg",
        vec![
            "-y".into(),
            "-f".into(),
            "concat".into(),
            "-safe".into(),
            "0".into(),
            "-i".into(),
            list.to_string_lossy().into_owned(),
            "-c".into(),
            "copy".into(),
            "-movflags".into(),
            "+faststart".into(),
            output.to_string_lossy().into_owned(),
        ],
    )
    .await?;
    for path in segments {
        let _ = fs::remove_file(path);
    }
    let _ = fs::remove_file(list);
    for relative in cache_paths {
        if let Ok(path) = cached_input(&app, &relative) {
            let _ = fs::remove_file(path);
        }
    }
    Ok(output.to_string_lossy().into_owned())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_log::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            detect_hardware,
            performance_commands::performance_sample,
            performance_commands::test_decoder,
            host_info,
            probe_media,
            make_proxy,
            proxy_commands::proxy_generate,
            proxy_commands::proxy_cancel,
            proxy_commands::proxy_storage,
            proxy_commands::proxy_inspect,
            proxy_commands::proxy_delete,
            proxy_commands::proxy_recover,
            proxy_commands::proxy_completed,
            cut_clip,
            extract_frame,
            convert_webm_to_mp4,
            convert_sequence_to_mp4
        ])
        .run(tauri::generate_context!())
        .expect("error while running TeamCore Desktop Studio");
}
