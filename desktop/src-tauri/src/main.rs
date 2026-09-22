// Prevents an extra console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;

#[derive(Serialize)]
struct HostInfo {
    os: String,
    arch: String,
    version: String,
    /// GPU-accelerated local processing arrives with the video/AI engine phase.
    gpu_acceleration: bool,
    ffmpeg: bool,
}

/// Reported to the UI so it can show honest capability states.
#[tauri::command]
fn host_info() -> HostInfo {
    HostInfo {
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        gpu_acceleration: false,
        ffmpeg: false,
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_log::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![host_info])
        .run(tauri::generate_context!())
        .expect("error while running TeamCore Desktop Studio");
}
