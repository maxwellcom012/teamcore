use crate::GpuInfo;
#[cfg(windows)]
#[path = "windows.rs"]
mod platform;
#[cfg(target_os = "macos")]
#[path = "macos.rs"]
mod platform;

pub fn detect(total_ram: u64, warnings: &mut Vec<String>) -> Vec<GpuInfo> {
    #[cfg(any(windows, target_os = "macos"))]
    {
        platform::detect(total_ram, warnings)
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        let _ = total_ram;
        warnings.push("GPU enumeration implemented for Windows DXGI and macOS Metal only; this host is unsupported".into());
        vec![]
    }
}
