use std::{fs, path::{Path, PathBuf}, process::Command};
use teamcore_proxy::{generate, inspect, storage, delete, cancel, recover, completed, Settings};
fn test_dir(name: &str) -> PathBuf { let p = std::env::temp_dir().join(format!("teamcore-proxy-test-{name}-{}", std::process::id())); let _ = fs::remove_dir_all(&p); fs::create_dir_all(&p).unwrap(); p }
fn settings() -> Settings { Settings { height: 360, crf: 23, bitrate_kbps: 2500, audio: true, max_cache_bytes: 1024u64.pow(3), max_concurrent: 1 } }
fn fixture(base: &Path) -> PathBuf {
    let path = base.join("original.mp4"); let status = Command::new("ffmpeg").args(["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=640x480:rate=25", "-f", "lavfi", "-i", "sine=frequency=440", "-t", "6", "-c:v", "libx264", "-threads", "2", "-c:a", "aac", &path.to_string_lossy()]).status().unwrap(); assert!(status.success()); path
}
// Sequential integration case keeps global process limits deterministic.
#[test]
fn real_ffmpeg_generation_cancellation_retry_cache_and_original_safety() {
    let base = test_dir("ffmpeg"); let source = fixture(&base); let before = fs::read(&source).unwrap();
    let ffmpeg = Path::new("ffmpeg"); let ffprobe = Path::new("ffprobe");
    let started = std::time::Instant::now();
    let progress = std::sync::Mutex::new(Vec::new());
    let output = generate(ffmpeg,ffprobe,&base,"first",&source,settings(),|p| progress.lock().unwrap().push(p.fraction)).unwrap();
    eprintln!("Measured Linux synthetic six-second proxy: {:.3}s, {} bytes",started.elapsed().as_secs_f64(),output.size_bytes);
    assert_eq!(fs::read(&source).unwrap(),before); assert_eq!(output.height,360); assert_eq!(output.frame_rate,25.); assert!((output.duration_seconds-6.).abs()<0.1); assert_eq!(progress.lock().unwrap().last(),Some(&1.)); assert!(inspect(ffprobe,Path::new(&output.path)).unwrap().audio);
    assert_eq!(storage(&base).unwrap().used_bytes,output.size_bytes);
    assert_eq!(completed(&base,"first").unwrap().unwrap().path,output.path);
    assert!(delete(&base,&source).is_err()); assert_eq!(fs::read(&source).unwrap(),before);
    cancel("cancelled"); assert!(generate(ffmpeg,ffprobe,&base,"cancelled",&source,settings(),|_|{}).unwrap_err().contains("Cancelled"));
    let interrupted = generate(ffmpeg,ffprobe,&base,"during",&source,settings(),|_| cancel("during")); assert!(interrupted.is_err()); assert!(!base.join("teamcore-proxies/tcproxy-during.part.mp4").exists());
    assert!(generate(Path::new("/does-not-exist"),ffprobe,&base,"retry",&source,settings(),|_|{}).is_err()); assert!(!base.join("teamcore-proxies/tcproxy-retry.part.mp4").exists());
    let retried = generate(ffmpeg,ffprobe,&base,"retry",&source,settings(),|_|{}).unwrap();
    let mut tiny = settings(); tiny.max_cache_bytes = 1; assert!(generate(ffmpeg,ffprobe,&base,"full",&source,tiny,|_|{}).unwrap_err().contains("cache limit"));
    let moved = base.join("renamed.mp4"); fs::copy(&source,&moved).unwrap(); assert_eq!(inspect(ffprobe,&moved).unwrap().fingerprint,output.source.fingerprint);
    let fake = base.join("teamcore-proxies/tcproxy-user.mp4"); fs::write(&fake,&before).unwrap(); assert!(delete(&base,&fake).is_err()); assert_eq!(fs::read(&fake).unwrap(),before);
    let temporary = base.join("teamcore-proxies/tcproxy-recovery.part.mp4"); fs::write(&temporary,b"partial").unwrap();
    let pending = serde_json::json!({ "temporary": &temporary, "original": &source });
    fs::write(base.join("teamcore-proxies/tcproxy-recovery.pending.json"),serde_json::to_vec(&pending).unwrap()).unwrap();
    let unmanaged = base.join("teamcore-proxies/tcproxy-unmanaged.part.mp4"); fs::write(&unmanaged,b"user data").unwrap();
    recover(&base).unwrap(); assert!(!temporary.exists()); assert!(unmanaged.exists()); delete(&base,Path::new(&output.path)).unwrap(); delete(&base,Path::new(&retried.path)).unwrap(); assert_eq!(fs::read(&source).unwrap(),before); fs::remove_dir_all(base).unwrap();
}
