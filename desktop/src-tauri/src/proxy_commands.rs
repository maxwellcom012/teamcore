use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager, ipc::Channel};
pub(crate) fn binary(app: &AppHandle, name: &str) -> Result<PathBuf, String> {
    let name = if cfg!(windows) { format!("{name}.exe") } else { name.into() };
    let target = format!("{}-{}", std::env::consts::ARCH, if cfg!(windows) { "pc-windows-msvc" } else if cfg!(target_os = "macos") { "apple-darwin" } else { "unknown-linux-gnu" });
    let dev_name = format!("{}-{target}{}", name.trim_end_matches(".exe"), if cfg!(windows) { ".exe" } else { "" });
    std::env::current_exe().ok().and_then(|p| p.parent().map(|p| p.join(&name))).filter(|p| p.is_file())
        .or_else(|| app.path().resource_dir().ok().map(|p| p.join(&name)).filter(|p| p.is_file()))
        .or_else(|| std::env::current_dir().ok().and_then(|cwd| [cwd.join("binaries").join(&dev_name), cwd.join("src-tauri/binaries").join(&dev_name)].into_iter().find(|p| p.is_file())))
        .ok_or_else(|| format!("Bundled {name} is missing"))
}
#[tauri::command]
pub async fn proxy_generate(app: AppHandle, id: String, input_path: String, base: String, settings: teamcore_proxy::Settings, on_progress: Channel<teamcore_proxy::Progress>) -> Result<teamcore_proxy::Output, String> {
    let ffmpeg = binary(&app, "ffmpeg")?; let ffprobe = binary(&app, "ffprobe")?;
    tauri::async_runtime::spawn_blocking(move || teamcore_proxy::generate(&ffmpeg, &ffprobe, Path::new(&base), &id, Path::new(&input_path), settings, |progress| { let _ = on_progress.send(progress); })).await.map_err(|e| e.to_string())?
}
#[tauri::command]
pub fn proxy_cancel(id: String) { teamcore_proxy::cancel(&id); }
#[tauri::command]
pub async fn proxy_storage(base: String) -> Result<teamcore_proxy::Storage, String> { tauri::async_runtime::spawn_blocking(move || teamcore_proxy::storage(Path::new(&base))).await.map_err(|e| e.to_string())? }
#[tauri::command]
pub async fn proxy_inspect(app: AppHandle, path: String) -> Result<teamcore_proxy::Source, String> { let ffprobe = binary(&app, "ffprobe")?; tauri::async_runtime::spawn_blocking(move || teamcore_proxy::inspect(&ffprobe, Path::new(&path))).await.map_err(|e| e.to_string())? }
#[tauri::command]
pub async fn proxy_delete(base: String, path: String) -> Result<(), String> { tauri::async_runtime::spawn_blocking(move || teamcore_proxy::delete(Path::new(&base), Path::new(&path))).await.map_err(|e| e.to_string())? }
#[tauri::command]
pub async fn proxy_recover(base: String) -> Result<(), String> { tauri::async_runtime::spawn_blocking(move || teamcore_proxy::recover(Path::new(&base))).await.map_err(|e| e.to_string())? }

#[tauri::command]
pub async fn proxy_completed(base: String, id: String) -> Result<Option<teamcore_proxy::Output>, String> { tauri::async_runtime::spawn_blocking(move || teamcore_proxy::completed(Path::new(&base), &id)).await.map_err(|e| e.to_string())? }
