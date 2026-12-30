//! Cheap read-only sampling: no FFmpeg invocation, GPU enumeration or filesystem scan.
use serde::{Deserialize, Serialize};
use std::time::Instant;
use sysinfo::{Pid, ProcessesToUpdate, System};
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeSample {
    pub captured_at_unix_ms: u64, pub sample_cost_ms: f64,
    pub cpu_percent: Option<f32>, pub logical_cores: usize,
    pub total_memory_bytes: Option<u64>, pub available_memory_bytes: Option<u64>,
    pub memory_pressure_percent: Option<f64>,
    pub app_cpu_percent: Option<f32>, pub app_memory_bytes: Option<u64>,
    pub app_process_count: usize, pub app_scope: String,
    pub gpu_usage_percent: Option<f32>, pub gpu_memory_bytes: Option<u64>,
}
pub struct Monitor { system: System, initialized: bool, last: Option<Instant> }
impl Default for Monitor { fn default() -> Self { Self { system: System::new(), initialized: false, last: None } } }
impl Monitor {
    pub fn sample(&mut self) -> RuntimeSample {
        let start = Instant::now();
        let interval_valid = self.last.is_some_and(|t| t.elapsed() >= sysinfo::MINIMUM_CPU_UPDATE_INTERVAL);
        self.system.refresh_cpu_usage(); self.system.refresh_memory();
        self.system.refresh_processes(ProcessesToUpdate::All, true);
        let cores = self.system.cpus().len(); let total = self.system.total_memory(); let available = self.system.available_memory();
        let root = Pid::from_u32(std::process::id());
        let mut pids = std::collections::HashSet::from([root]);
        // Include native workers and discoverable WebView2 descendants, never unrelated processes.
        loop { let before = pids.len(); for (id, process) in self.system.processes() { if process.parent().is_some_and(|p| pids.contains(&p)) { pids.insert(*id); } } if before == pids.len() { break; } }
        let processes: Vec<_> = pids.iter().filter_map(|p| self.system.process(*p)).collect();
        let cpu = if self.initialized && interval_valid && cores > 0 { Some(self.system.global_cpu_usage().clamp(0., 100.)) } else { None };
        let app_cpu = if self.initialized && interval_valid && cores > 0 && !processes.is_empty() { Some((processes.iter().map(|p| p.cpu_usage()).sum::<f32>() / cores as f32).clamp(0., 100.)) } else { None };
        let result = RuntimeSample {
            captured_at_unix_ms: std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|t| t.as_millis() as u64).unwrap_or(0),
            sample_cost_ms: start.elapsed().as_secs_f64() * 1000., cpu_percent: cpu, logical_cores: cores,
            total_memory_bytes: (total > 0).then_some(total), available_memory_bytes: (total > 0).then_some(available),
            memory_pressure_percent: (total > 0).then_some(100. * total.saturating_sub(available) as f64 / total as f64),
            app_cpu_percent: app_cpu, app_memory_bytes: (!processes.is_empty()).then_some(processes.iter().map(|p| p.memory()).sum()), app_process_count: processes.len(),
            app_scope: "Native process and discoverable descendants; shared GPU/driver allocations excluded".into(),
            gpu_usage_percent: None, gpu_memory_bytes: None,
        };
        self.initialized = true; self.last = Some(Instant::now()); result
    }
}
#[cfg(test)] mod tests {
    use super::*;
    #[test] fn initial_cpu_and_gpu_are_unavailable_not_zero() { let s = Monitor::default().sample(); assert!(s.cpu_percent.is_none()); assert!(s.app_cpu_percent.is_none()); assert!(s.gpu_usage_percent.is_none()); assert!(s.gpu_memory_bytes.is_none()); assert!(s.total_memory_bytes.unwrap() > 0); assert!(s.app_process_count >= 1); }
    #[test] fn second_cpu_sample_is_real_and_normalized() { let mut m = Monitor::default(); m.sample(); std::thread::sleep(sysinfo::MINIMUM_CPU_UPDATE_INTERVAL + std::time::Duration::from_millis(50)); let s = m.sample(); assert!((0. ..=100.).contains(&s.cpu_percent.unwrap())); assert!((0. ..=100.).contains(&s.app_cpu_percent.unwrap())); assert!(s.sample_cost_ms >= 0.); }
}
