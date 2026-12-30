//! Read-only, on-demand diagnostics. No selection policy or performance manager.
mod codecs;
mod gpu;
pub mod monitor;
pub use codecs::{enumerate_codecs, validate_encoder, validate_decoder, EncoderValidation};
use serde::{Deserialize, Serialize};
use std::path::Path;
use sysinfo::{Disks, System};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CpuInfo {
    pub model: Option<String>,
    pub vendor: Option<String>,
    pub physical_cores: Option<usize>,
    pub logical_cores: usize,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RamInfo {
    pub total_bytes: u64,
    pub available_bytes: u64,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryBudget {
    pub budget_bytes: u64,
    pub current_usage_bytes: u64,
    pub available_for_reservation_bytes: u64,
    pub current_reservation_bytes: u64,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GpuInfo {
    pub id: String,
    pub model: String,
    pub vendor: String,
    pub vendor_id: Option<u32>,
    pub device_id: Option<u32>,
    pub software: bool,
    pub memory_model: String,
    pub dedicated_video_memory_bytes: Option<u64>,
    pub dedicated_system_memory_bytes: Option<u64>,
    pub shared_system_memory_bytes: Option<u64>,
    pub local_budget: Option<MemoryBudget>,
    pub non_local_budget: Option<MemoryBudget>,
    pub unified_system_memory_bytes: Option<u64>,
    pub recommended_working_set_bytes: Option<u64>,
    pub current_allocated_bytes: Option<u64>,
    pub capabilities: Vec<String>,
}
impl GpuInfo {
    pub fn unknown(id: String, model: String, vendor: String) -> Self {
        Self {
            id,
            model,
            vendor,
            vendor_id: None,
            device_id: None,
            software: false,
            memory_model: "unknown".into(),
            dedicated_video_memory_bytes: None,
            dedicated_system_memory_bytes: None,
            shared_system_memory_bytes: None,
            local_budget: None,
            non_local_budget: None,
            unified_system_memory_bytes: None,
            recommended_working_set_bytes: None,
            current_allocated_bytes: None,
            capabilities: vec![],
        }
    }
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageInfo {
    pub cache_path: String,
    pub queried_path: Option<String>,
    pub total_bytes: Option<u64>,
    pub available_bytes: Option<u64>,
}
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CodecInfo {
    pub encoders: Vec<String>,
    pub decoders: Vec<String>,
    pub hardware_accelerators: Vec<String>,
    pub validations: Vec<EncoderValidation>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HardwareProfile {
    pub schema_version: u32,
    pub platform: String,
    pub architecture: String,
    pub captured_at_unix_ms: u64,
    pub cpu: CpuInfo,
    pub ram: RamInfo,
    pub gpus: Vec<GpuInfo>,
    pub storage: StorageInfo,
    pub ffmpeg: CodecInfo,
    pub warnings: Vec<String>,
}

// Missing cache folders are not created by a read-only diagnostic. Resolve their
// nearest existing parent, then the longest matching mount (not the boot disk).
fn storage(cache: &Path, disks: &Disks, warnings: &mut Vec<String>) -> StorageInfo {
    let existing = cache.ancestors().find_map(|p| p.canonicalize().ok());
    let disk = existing.as_ref().and_then(|p| {
        disks
            .iter()
            .filter(|d| {
                d.mount_point()
                    .canonicalize()
                    .ok()
                    .is_some_and(|mount| p.starts_with(mount))
            })
            .max_by_key(|d| d.mount_point().components().count())
    });
    if disk.is_none() {
        warnings.push("Cache volume capacity unavailable".into());
    }
    StorageInfo {
        cache_path: cache.to_string_lossy().into_owned(),
        queried_path: existing.map(|p| p.to_string_lossy().into_owned()),
        total_bytes: disk.map(|d| d.total_space()),
        available_bytes: disk.map(|d| d.available_space()),
    }
}

pub fn detect(cache: &Path, ffmpeg: Option<&Path>) -> HardwareProfile {
    let mut system = System::new();
    system.refresh_cpu_all();
    system.refresh_memory();
    let first = system.cpus().first();
    let mut warnings = vec![];
    let ram = RamInfo {
        total_bytes: system.total_memory(),
        available_bytes: system.available_memory(),
    };
    let gpus = gpu::detect(ram.total_bytes, &mut warnings);
    let disks = Disks::new_with_refreshed_list();
    let storage = storage(cache, &disks, &mut warnings);
    let mut codecs = match ffmpeg {
        Some(path) => enumerate_codecs(path, &mut warnings),
        None => {
            warnings.push("Bundled FFmpeg not located; codecs unverified".into());
            CodecInfo::default()
        }
    };
    if ffmpeg.is_some() && !codecs.encoders.iter().any(|name| name == "libx264") {
        warnings.push("libx264 not enumerated; software H.264 capability unverified (existing export behaviour unchanged)".into());
    }
    // Independent diagnostics only. Does not change the application's export codec.
    // Enum results are never marked operational without an actual encode.
    if let Some(path) = ffmpeg {
        for encoder in codecs.encoders.iter().filter(|e| is_probe_encoder(e)) {
            codecs.validations.push(validate_encoder(path, encoder));
        }
    }
    HardwareProfile {
        schema_version: 1,
        platform: std::env::consts::OS.into(),
        architecture: std::env::consts::ARCH.into(),
        captured_at_unix_ms: std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0),
        cpu: CpuInfo {
            model: first.map(|c| c.brand().to_owned()),
            vendor: first.map(|c| c.vendor_id().to_owned()),
            physical_cores: system.physical_core_count(),
            logical_cores: system.cpus().len(),
        },
        ram,
        gpus,
        storage,
        ffmpeg: codecs,
        warnings,
    }
}
fn is_probe_encoder(name: &str) -> bool {
    matches!(
        name,
        "libx264"
            | "h264_nvenc"
            | "hevc_nvenc"
            | "av1_nvenc"
            | "h264_qsv"
            | "hevc_qsv"
            | "av1_qsv"
            | "h264_amf"
            | "hevc_amf"
            | "av1_amf"
            | "h264_videotoolbox"
            | "hevc_videotoolbox"
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn missing_information_is_null_not_guessed() {
        let gpu = GpuInfo::unknown("test".into(), "unknown".into(), "unknown".into());
        assert!(gpu.dedicated_video_memory_bytes.is_none());
        assert!(gpu.unified_system_memory_bytes.is_none());
        assert!(gpu.recommended_working_set_bytes.is_none());
    }
    #[test]
    fn does_not_choose_first_adapter_or_collapse_multiple_adapters() {
        let gpus = vec![
            GpuInfo::unknown("integrated".into(), "Intel".into(), "Intel".into()),
            GpuInfo::unknown("dedicated".into(), "NVIDIA".into(), "NVIDIA".into()),
        ];
        let v = serde_json::to_value(&gpus).unwrap();
        assert_eq!(v.as_array().unwrap().len(), 2);
        assert_ne!(v[0]["id"], v[1]["id"]);
        assert!(v[0].get("tier").is_none());
    }
    #[test]
    fn real_cpu_ram_storage_and_missing_ffmpeg_are_nonfatal() {
        let p = detect(
            &std::env::temp_dir().join("teamcore-nonexistent-cache/child"),
            None,
        );
        assert!(p.cpu.logical_cores > 0);
        assert!(p.ram.total_bytes > 0);
        assert!(p.ram.available_bytes <= p.ram.total_bytes);
        assert!(p.storage.queried_path.is_some());
        assert!(!p.warnings.is_empty());
        assert!(p.ffmpeg.validations.is_empty());
    }
    #[test]
    fn working_set_is_never_dedicated_vram() {
        let mut g = GpuInfo::unknown("apple".into(), "Apple GPU".into(), "Apple".into());
        g.memory_model = "unified".into();
        g.unified_system_memory_bytes = Some(16_000_000_000);
        g.recommended_working_set_bytes = Some(10_000_000_000);
        assert!(g.dedicated_video_memory_bytes.is_none());
        assert_ne!(
            g.unified_system_memory_bytes,
            g.recommended_working_set_bytes
        );
    }
}
