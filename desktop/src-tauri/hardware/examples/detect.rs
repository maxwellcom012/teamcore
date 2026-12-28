//! Standalone diagnostic; no Tauri/UI required. Explicit cache path, optional FFmpeg.
fn main() {
    let mut args = std::env::args_os().skip(1);
    let Some(cache) = args.next() else {
        eprintln!("Usage: cargo run --example detect -- <actual-cache-directory> [ffmpeg-path]");
        std::process::exit(2);
    };
    let cache = std::path::PathBuf::from(cache);
    let ffmpeg = args.next().map(std::path::PathBuf::from);
    let report = teamcore_hardware::detect(&cache, ffmpeg.as_deref());
    println!(
        "{}",
        serde_json::to_string_pretty(&report).expect("serializable hardware report")
    );
}
