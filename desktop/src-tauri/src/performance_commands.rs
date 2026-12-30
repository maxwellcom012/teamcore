use std::{path::Path, sync::{Mutex, OnceLock}};
use tauri::AppHandle;
static MONITOR: OnceLock<Mutex<teamcore_hardware::monitor::Monitor>> = OnceLock::new();
#[tauri::command]
pub async fn performance_sample() -> Result<teamcore_hardware::monitor::RuntimeSample, String> {
    tauri::async_runtime::spawn_blocking(|| {
        std::panic::catch_unwind(|| {
            let mut monitor = MONITOR.get_or_init(|| Mutex::new(Default::default())).lock().map_err(|_| "Monitoring unavailable; playback continues".to_string())?;
            Ok(monitor.sample())
        }).map_err(|_| "Monitoring failed; playback continues".to_string())?
    }).await.map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn test_decoder(app: AppHandle, path: String, acceleration: String) -> Result<teamcore_hardware::EncoderValidation, String> {
    let ffmpeg = crate::proxy_commands::binary(&app, "ffmpeg")?;
    tauri::async_runtime::spawn_blocking(move || teamcore_hardware::validate_decoder(&ffmpeg, Path::new(&path), &acceleration)).await.map_err(|e| e.to_string())
}
