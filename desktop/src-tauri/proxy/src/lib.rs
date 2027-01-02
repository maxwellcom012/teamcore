//! Local-only managed proxy cache. No project/original deletion operations.
use serde::{Deserialize, Serialize};
use std::{collections::HashMap, fs, hash::{Hash, Hasher}, io::{BufRead, BufReader, Read, Seek, SeekFrom}, path::{Path, PathBuf}, process::{Command, Stdio}, sync::{atomic::{AtomicBool, Ordering}, Arc, Mutex, OnceLock}, time::Duration};
use sysinfo::{Disks, System};

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings { pub height: u32, pub crf: u32, pub bitrate_kbps: u32, pub audio: bool, pub max_cache_bytes: u64, pub max_concurrent: u32 }
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Source { pub path: String, pub fingerprint: String, pub size_bytes: u64, pub modified_at: u64, pub width: u32, pub height: u32, pub frame_rate: f64, pub duration_seconds: f64, pub video_codec: String, pub audio: bool }
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Output { pub path: String, pub size_bytes: u64, pub width: u32, pub height: u32, pub frame_rate: f64, pub duration_seconds: f64, pub video_codec: String, pub source: Source }
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Storage { pub root: String, pub used_bytes: u64, pub available_bytes: u64, pub resource_concurrency: u32 }
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Progress { pub fraction: f64, pub bytes: u64 }
struct Running { cancel: Arc<AtomicBool>, root: PathBuf, reserved: u64 }
static CANCELLED: OnceLock<Mutex<std::collections::HashSet<String>>> = OnceLock::new();
fn cancellations() -> &'static Mutex<std::collections::HashSet<String>> { CANCELLED.get_or_init(|| Mutex::new(std::collections::HashSet::new())) }
static RUNNING: OnceLock<Mutex<HashMap<String, Running>>> = OnceLock::new();
fn running() -> &'static Mutex<HashMap<String, Running>> { RUNNING.get_or_init(|| Mutex::new(HashMap::new())) }
fn valid_id(id: &str) -> bool { !id.is_empty() && id.len() <= 64 && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-') }
fn owned(name: &str) -> bool { name.strip_prefix("tcproxy-").and_then(|n| n.strip_suffix(".mp4")).map(valid_id).unwrap_or(false) }
fn root(base: &Path) -> Result<PathBuf, String> {
    let dir = base.join("teamcore-proxies"); fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let dir = dir.canonicalize().map_err(|e| e.to_string())?;
    let marker = dir.join(".teamcore-proxy-cache-v1");
    if !marker.exists() {
        if fs::read_dir(&dir).map_err(|e| e.to_string())?.next().is_some() { return Err("Selected proxy folder already contains unmanaged files. Choose an empty storage base.".into()); }
        fs::write(marker, b"TeamCore managed proxies only").map_err(|e| e.to_string())?; }
    Ok(dir)
}
pub fn storage(base: &Path) -> Result<Storage, String> {
    let root = root(base)?;
    let mut used = 0u64;
    for entry in fs::read_dir(&root).map_err(|e| e.to_string())? {
        let e = entry.map_err(|e| e.to_string())?; let name = e.file_name().to_string_lossy().into_owned();
        if owned(&name) || (name.ends_with(".part.mp4") && name.starts_with("tcproxy-")) { used = used.saturating_add(e.metadata().map_err(|e| e.to_string())?.len()); }
    }
    let disks = Disks::new_with_refreshed_list();
    let disk = disks.iter().filter(|d| root.starts_with(d.mount_point())).max_by_key(|d| d.mount_point().as_os_str().len()).ok_or("Available disk space could not be measured; generation is disabled safely")?;
    let sys = System::new_all();
    let cpu_slots = (sys.cpus().len().saturating_sub(1) / 4).max(1);
    let memory_slots = (sys.available_memory() / 1024u64.pow(3)).max(1) as usize;
    let concurrency = cpu_slots.min(memory_slots).min(2) as u32;
    Ok(Storage { root: root.to_string_lossy().into_owned(), used_bytes: used, available_bytes: disk.available_space(), resource_concurrency: concurrency })
}
fn tool(binary: &Path, args: &[&str]) -> Result<Vec<u8>, String> {
    let mut command = Command::new(binary);
    command.args(args).stdout(Stdio::piped()).stderr(Stdio::piped());
    #[cfg(windows)] { use std::os::windows::process::CommandExt; command.creation_flags(0x08000000); }
    let mut child = command.spawn().map_err(|e| e.to_string())?;
    let mut stdout = child.stdout.take().ok_or("Probe output unavailable")?;
    let mut stderr = child.stderr.take().ok_or("Probe errors unavailable")?;
    let out = std::thread::spawn(move || { let mut v = Vec::new(); let _ = stdout.by_ref().take(4 * 1024 * 1024).read_to_end(&mut v); v });
    let err = std::thread::spawn(move || { let mut v = Vec::new(); let _ = stderr.by_ref().take(65536).read_to_end(&mut v); v });
    let started = std::time::Instant::now();
    let status = loop {
        if started.elapsed() > Duration::from_secs(30) { let _ = child.kill(); let _ = child.wait(); break Err("Media probe timed out".into()); }
        match child.try_wait() { Ok(Some(status)) => break Ok(status), Ok(None) => std::thread::sleep(Duration::from_millis(20)), Err(e) => { let _ = child.kill(); let _ = child.wait(); break Err(e.to_string()); } }
    };
    let stdout = out.join().map_err(|_| "Probe output failed")?; let stderr = err.join().map_err(|_| "Probe errors failed")?;
    if !status?.success() { return Err(String::from_utf8_lossy(&stderr).chars().take(2000).collect()); }
    Ok(stdout)
}
fn fingerprint(path: &Path) -> Result<String, String> {
    let meta = fs::metadata(path).map_err(|e| e.to_string())?;
    let mut file = fs::File::open(path).map_err(|e| e.to_string())?;
    let mut hash = std::collections::hash_map::DefaultHasher::new(); meta.len().hash(&mut hash);
    for position in [0, meta.len() / 2, meta.len().saturating_sub(65536)] {
        file.seek(SeekFrom::Start(position)).map_err(|e| e.to_string())?;
        let mut buf = vec![0u8; 65536]; let n = file.read(&mut buf).map_err(|e| e.to_string())?; buf[..n].hash(&mut hash);
    }
    Ok(format!("sample-v1-{:016x}", hash.finish()))
}
pub fn inspect(ffprobe: &Path, path: &Path) -> Result<Source, String> {
    let meta = fs::metadata(path).map_err(|_| "Original media is missing")?;
    if !meta.is_file() { return Err("Source is not a file".into()); }
    let fingerprint = fingerprint(path)?;
    let bytes = tool(ffprobe, &["-v", "error", "-show_streams", "-show_format", "-of", "json", &path.to_string_lossy()])?;
    let v: serde_json::Value = serde_json::from_slice(&bytes).map_err(|e| e.to_string())?;
    let streams = v["streams"].as_array().ok_or("No streams")?;
    let s = streams.iter().find(|s| s["codec_type"] == "video").ok_or("No video stream")?;
    let rate = s["avg_frame_rate"].as_str().unwrap_or("0/1"); let (a,b) = rate.split_once('/').unwrap_or((rate,"1"));
    let fps = a.parse::<f64>().unwrap_or(0.) / b.parse::<f64>().unwrap_or(1.);
    let duration = s["duration"].as_str().and_then(|s| s.parse::<f64>().ok()).or_else(|| v["format"]["duration"].as_str()?.parse::<f64>().ok()).unwrap_or(0.);
    if !fps.is_finite() || fps <= 0. || !duration.is_finite() || duration <= 0. { return Err("Invalid source timing".into()); }
    Ok(Source { path: path.to_string_lossy().into_owned(), fingerprint, size_bytes: meta.len(), modified_at: meta.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|t| t.as_millis() as u64).unwrap_or(0), width: s["width"].as_u64().unwrap_or(0) as u32, height: s["height"].as_u64().unwrap_or(0) as u32, frame_rate: fps, duration_seconds: duration, video_codec: s["codec_name"].as_str().unwrap_or("unknown").into(), audio: streams.iter().any(|s| s["codec_type"] == "audio") })
}
pub fn estimate(source: &Source, s: &Settings) -> u64 { ((s.bitrate_kbps as f64 + if s.audio { 128. } else { 0. }) * 1000. / 8. * source.duration_seconds * 1.15).ceil() as u64 }
pub fn args(source: &Source, settings: &Settings, output: &Path) -> Vec<String> {
    let mut a = vec!["-hide_banner".into(), "-loglevel".into(), "error".into(), "-nostdin".into(), "-y".into(), "-copyts".into(), "-start_at_zero".into(), "-i".into(), source.path.clone(), "-map".into(), "0:v:0".into(), "-vf".into(), format!("bwdif=mode=send_frame:parity=auto:deint=interlaced,scale=-2:trunc(min(ih\\,{})/2)*2", settings.height), "-c:v".into(), "libx264".into(), "-preset".into(), "veryfast".into(), "-crf".into(), settings.crf.to_string(), "-maxrate".into(), format!("{}k",settings.bitrate_kbps), "-bufsize".into(), format!("{}k",settings.bitrate_kbps * 2), "-threads".into(), "2".into(), "-g".into(), "12".into(), "-pix_fmt".into(), "yuv420p".into(), "-fps_mode".into(), "passthrough".into()];
    if settings.audio && source.audio { a.extend(["-map", "0:a:0?", "-c:a", "aac", "-b:a", "128k"].iter().map(|s| s.to_string())); } else { a.push("-an".into()); }
    a.extend(["-movflags".into(), "+faststart".into(), "-progress".into(), "pipe:1".into(), "-nostats".into(), output.to_string_lossy().into_owned()]); a
}
pub fn cancel(id: &str) {
    let jobs = running().lock().unwrap();
    if let Some(j) = jobs.get(id) { j.cancel.store(true, Ordering::SeqCst); } else if valid_id(id) { cancellations().lock().unwrap().insert(id.into()); }
}
struct Guard(String);
impl Drop for Guard { fn drop(&mut self) { running().lock().unwrap().remove(&self.0); } }
pub fn generate(ffmpeg: &Path, ffprobe: &Path, base: &Path, id: &str, source_path: &Path, settings: Settings, progress: impl Fn(Progress)) -> Result<Output, String> {
    if !valid_id(id) || !(240..=2160).contains(&settings.height) || !(15..=35).contains(&settings.crf) || !(250..=20000).contains(&settings.bitrate_kbps) || !(1..=2).contains(&settings.max_concurrent) { return Err("Invalid proxy settings".into()); }
    let source = inspect(ffprobe, source_path)?; let info = storage(base)?; let root = PathBuf::from(&info.root); let needed = estimate(&source, &settings);
    let cancel = Arc::new(AtomicBool::new(false));
    {
        let mut jobs = running().lock().unwrap();
        if jobs.contains_key(id) || jobs.len() >= settings.max_concurrent.min(info.resource_concurrency) as usize { return Err("Proxy worker capacity reached; retry after the active job finishes".into()); }
        let reserved: u64 = jobs.values().filter(|j| j.root == root).map(|j| j.reserved).sum();
        if info.used_bytes.saturating_add(reserved).saturating_add(needed) > settings.max_cache_bytes { return Err("Proxy cache limit would be exceeded. Delete selected proxies or increase the limit.".into()); }
        if needed.saturating_add(reserved).saturating_add(128 * 1024 * 1024) > info.available_bytes { return Err("Insufficient available disk space".into()); }
        if cancellations().lock().unwrap().remove(id) { cancel.store(true, Ordering::SeqCst); }
        jobs.insert(id.into(), Running { cancel: cancel.clone(), root: root.clone(), reserved: needed });
    }
    let _guard = Guard(id.into());
    let output = root.join(format!("tcproxy-{id}.mp4")); let temp = root.join(format!("tcproxy-{id}.part.mp4"));
    if output.exists() || temp.exists() { return Err("Job output already exists; use a new job ID".into()); }
    if source_path.canonicalize().map_err(|e| e.to_string())? == output || source_path.canonicalize().map_err(|e| e.to_string())? == temp { return Err("Proxy output cannot be the original file".into()); }
    let pending_path = root.join(format!("tcproxy-{id}.pending.json"));
    let pending = serde_json::json!({ "temporary": temp, "original": source_path.canonicalize().map_err(|e| e.to_string())? });
    fs::write(&pending_path, serde_json::to_vec(&pending).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    let result = (|| {
        if cancel.load(Ordering::SeqCst) { return Err("Cancelled".into()); }
        let stderr_file = root.join(format!("tcproxy-{id}.log"));
        let stderr = fs::File::create(&stderr_file).map_err(|e| e.to_string())?;
        let mut cmd = Command::new(ffmpeg); cmd.args(args(&source, &settings, &temp)).stdout(Stdio::piped()).stderr(stderr);
        #[cfg(windows)] { use std::os::windows::process::CommandExt; cmd.creation_flags(0x08000000); }
        let mut child = cmd.spawn().map_err(|e| e.to_string())?;
        let stdout = child.stdout.take().ok_or("No FFmpeg progress pipe")?;
        let (tx, rx) = std::sync::mpsc::sync_channel(32);
        let reader = std::thread::spawn(move || { for line in BufReader::new(stdout).lines().map_while(Result::ok) { if tx.send(line).is_err() { break; } } });
        let mut fraction = 0.; let mut bytes = 0;
        let mut disk_check = std::time::Instant::now();
        let status = loop {
            if cancel.load(Ordering::SeqCst) { let _ = child.kill(); let _ = child.wait(); break Err("Cancelled".to_string()); }
            if let Ok(line) = rx.recv_timeout(Duration::from_millis(100)) {
                if let Some(v) = line.strip_prefix("out_time_us=") { if let Ok(v) = v.parse::<f64>() { fraction = (v / 1e6 / source.duration_seconds).clamp(0.,0.99); } }
                if let Some(v) = line.strip_prefix("total_size=") { bytes = v.parse().unwrap_or(bytes); }
                if line.starts_with("progress=") { progress(Progress { fraction, bytes }); }
            }
            let file_bytes = fs::metadata(&temp).map(|m| m.len()).unwrap_or(0);
            if file_bytes > needed || info.used_bytes.saturating_add(file_bytes) > settings.max_cache_bytes { let _ = child.kill(); let _ = child.wait(); break Err("Proxy exceeded its safe storage reservation".into()); }
            if disk_check.elapsed() >= Duration::from_secs(2) {
                disk_check = std::time::Instant::now();
                if storage(base).map(|s| s.available_bytes < 128 * 1024 * 1024).unwrap_or(true) { let _ = child.kill(); let _ = child.wait(); break Err("Available storage became unsafe; incomplete proxy removed".into()); }
            }
            match child.try_wait() { Ok(Some(s)) => break Ok(s), Ok(None) => {}, Err(e) => { let _ = child.kill(); let _ = child.wait(); break Err(e.to_string()); } }
        };
        drop(rx); let _ = reader.join();
        let detail = fs::read_to_string(&stderr_file).unwrap_or_default(); let _ = fs::remove_file(stderr_file);
        let status = status?; if !status.success() { return Err(format!("FFmpeg failed: {}", detail.chars().rev().take(2000).collect::<String>().chars().rev().collect::<String>())); }
        if cancel.load(Ordering::SeqCst) { return Err("Cancelled".into()); }
        let encoded = inspect(ffprobe, &temp)?;
        if (encoded.duration_seconds - source.duration_seconds).abs() > (2. / source.frame_rate).max(0.1) || (encoded.frame_rate - source.frame_rate).abs() > 0.01 { return Err("Proxy timing does not match original; original media remains untouched".into()); }
        if inspect(ffprobe, source_path)?.fingerprint != source.fingerprint { return Err("Original changed during generation".into()); }
        fs::rename(&temp, &output).map_err(|e| e.to_string())?;
        let result = Output { path: output.to_string_lossy().into_owned(), size_bytes: encoded.size_bytes, width: encoded.width, height: encoded.height, frame_rate: encoded.frame_rate, duration_seconds: encoded.duration_seconds, video_codec: encoded.video_codec, source };
        let receipt = serde_json::json!({ "output": &result, "fingerprint": encoded.fingerprint });
        if let Err(error) = fs::write(root.join(format!("tcproxy-{id}.receipt.json")), serde_json::to_vec(&receipt).map_err(|e| e.to_string())?) { let _ = fs::remove_file(&output); return Err(error.to_string()); }
        progress(Progress { fraction: 1., bytes: encoded.size_bytes });
        Ok(result)
    })();
    if result.is_err() { let _ = fs::remove_file(&temp); }
    let _ = fs::remove_file(root.join(format!("tcproxy-{id}.log")));
    let _ = fs::remove_file(pending_path);
    result
}
pub fn completed(base: &Path, id: &str) -> Result<Option<Output>, String> {
    if !valid_id(id) { return Err("Invalid job identity".into()); }
    let root = root(base)?;
    let path = root.join(format!("tcproxy-{id}.mp4"));
    let receipt = root.join(format!("tcproxy-{id}.receipt.json"));
    if !receipt.is_file() || !path.is_file() { return Ok(None); }
    let data: serde_json::Value = serde_json::from_slice(&fs::read(receipt).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    let output: Output = serde_json::from_value(data["output"].clone()).map_err(|e| e.to_string())?;
    if output.path != path.to_string_lossy() || output.size_bytes != fs::metadata(&path).map_err(|e| e.to_string())?.len() || data["fingerprint"].as_str() != Some(fingerprint(&path)?.as_str()) { return Err("Completed output no longer matches its receipt".into()); }
    Ok(Some(output))
}
pub fn delete(base: &Path, path: &Path) -> Result<(), String> {
    let root = root(base)?;
    let name = path.file_name().and_then(|n| n.to_str()).ok_or("Invalid proxy path")?;
    if !owned(name) || path.parent().and_then(|p| p.canonicalize().ok()).as_ref() != Some(&root) { return Err("Only managed proxy files can be deleted".into()); }
    let id = name.strip_prefix("tcproxy-").and_then(|n| n.strip_suffix(".mp4")).unwrap_or("");
    if running().lock().unwrap().contains_key(id) { return Err("Cancel this job before deleting its output".into()); }
    let receipt_path = root.join(format!("tcproxy-{id}.receipt.json"));
    if path.exists() {
        let receipt: serde_json::Value = serde_json::from_slice(&fs::read(&receipt_path).map_err(|_| "File has no native generation receipt; it cannot be deleted")?).map_err(|e| e.to_string())?;
        if receipt["output"]["path"].as_str() != Some(path.to_string_lossy().as_ref()) || receipt["output"]["sizeBytes"].as_u64() != Some(fs::metadata(path).map_err(|e| e.to_string())?.len()) { return Err("Proxy no longer matches its generation receipt; deletion stopped".into()); }
        if receipt["fingerprint"].as_str() != Some(fingerprint(path)?.as_str()) { return Err("Proxy contents changed; deletion stopped to protect user files".into()); }
    }
    if path.exists() { if path.symlink_metadata().map_err(|e| e.to_string())?.file_type().is_symlink() { return Err("Proxy symlinks cannot be deleted".into()); } fs::remove_file(path).map_err(|e| e.to_string())?; }
    let _ = fs::remove_file(receipt_path);
    Ok(())
}
pub fn recover(base: &Path) -> Result<(), String> {
    let root = root(base)?; if running().lock().unwrap().values().any(|j| j.root == root) { return Ok(()); }
    for entry in fs::read_dir(&root).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?; let name = entry.file_name().to_string_lossy().into_owned();
        if let Some(id) = name.strip_prefix("tcproxy-").and_then(|s| s.strip_suffix(".pending.json")).filter(|id| valid_id(id)) {
            let pending: serde_json::Value = serde_json::from_slice(&fs::read(entry.path()).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
            let temp = root.join(format!("tcproxy-{id}.part.mp4"));
            if pending["temporary"].as_str() != Some(temp.to_string_lossy().as_ref()) || pending["original"].as_str() == Some(temp.to_string_lossy().as_ref()) { return Err("Invalid interrupted job record; no files deleted".into()); }
            if temp.is_file() && !temp.symlink_metadata().map_err(|e| e.to_string())?.file_type().is_symlink() { fs::remove_file(&temp).map_err(|e| e.to_string())?; }
            let _ = fs::remove_file(root.join(format!("tcproxy-{id}.log")));
            fs::remove_file(entry.path()).map_err(|e| e.to_string())?;
        }
    } Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    fn source() -> Source { Source { path: "original.mp4".into(), fingerprint: "x".into(), size_bytes: 1, modified_at: 1, width: 1920, height: 1080, frame_rate: 25., duration_seconds: 10., video_codec: "h264".into(), audio: true } }
    fn settings() -> Settings { Settings { height: 720, crf: 23, bitrate_kbps: 2500, audio: true, max_cache_bytes: 1024u64.pow(3), max_concurrent: 1 } }
    #[test] fn preserves_timing_and_audio_without_hardware_guessing() { let a = args(&source(), &settings(), Path::new("proxy.mp4")); assert!(a.contains(&"passthrough".into())); assert!(!a.contains(&"-r".into())); assert!(a.contains(&"0:a:0?".into())); assert!(a.contains(&"libx264".into())); }
    #[test] fn estimate_reserves_audio_and_mux_overhead() { assert_eq!(estimate(&source(), &settings()), 3_777_750); }
    #[test] fn never_accepts_originals_or_traversal_for_deletion() { assert!(!owned("original.mp4")); assert!(!owned("tcproxy-../original.mp4")); assert!(owned("tcproxy-a-b.mp4")); }
    #[test] fn no_audio_means_no_audio_mapping() { let mut s = settings(); s.audio = false; assert!(args(&source(), &s, Path::new("out.mp4")).contains(&"-an".into())); }
}
