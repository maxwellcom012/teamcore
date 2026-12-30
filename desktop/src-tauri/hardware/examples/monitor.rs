//! Local read-only sampling benchmark, not a Windows/WebView playback benchmark.
fn main() {
    let mut monitor = teamcore_hardware::monitor::Monitor::default();
    let mut samples = vec![];
    for _ in 0..6 { samples.push(monitor.sample()); std::thread::sleep(std::time::Duration::from_millis(1000)); }
    println!("{}", serde_json::to_string_pretty(&samples).unwrap());
}
