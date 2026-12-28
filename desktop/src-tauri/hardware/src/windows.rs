use crate::{GpuInfo, MemoryBudget};
use windows::{core::Interface, Win32::Graphics::Dxgi::*};

fn budget(info: DXGI_QUERY_VIDEO_MEMORY_INFO) -> MemoryBudget {
    MemoryBudget {
        budget_bytes: info.Budget,
        current_usage_bytes: info.CurrentUsage,
        available_for_reservation_bytes: info.AvailableForReservation,
        current_reservation_bytes: info.CurrentReservation,
    }
}
fn vendor(id: u32) -> &'static str {
    match id {
        0x10de => "NVIDIA",
        0x1002 | 0x1022 => "AMD",
        0x8086 => "Intel",
        0x1414 => "Microsoft",
        _ => "unknown",
    }
}
fn adapter_info(adapter: &IDXGIAdapter1, warnings: &mut Vec<String>) -> Option<GpuInfo> {
    // DXGI interfaces own their COM references; no raw pointer ownership escapes.
    let desc = match unsafe { adapter.GetDesc1() } {
        Ok(d) => d,
        Err(e) => {
            warnings.push(format!("DXGI description: {e}"));
            return None;
        }
    };
    let mut gpu = describe(&desc);
    match adapter.cast::<IDXGIAdapter3>() {
        Ok(a3) => {
            gpu.capabilities.push("dxgiAdapter3".into());
            for (segment, local) in [
                (DXGI_MEMORY_SEGMENT_GROUP_LOCAL, true),
                (DXGI_MEMORY_SEGMENT_GROUP_NON_LOCAL, false),
            ] {
                let mut info = DXGI_QUERY_VIDEO_MEMORY_INFO::default();
                match unsafe { a3.QueryVideoMemoryInfo(0, segment, &mut info) } {
                    Ok(()) => {
                        if local {
                            gpu.local_budget = Some(budget(info));
                        } else {
                            gpu.non_local_budget = Some(budget(info));
                        }
                    }
                    Err(e) => warnings.push(format!(
                        "{} {} memory budget unavailable: {e}",
                        gpu.id,
                        if local { "local" } else { "non-local" }
                    )),
                }
            }
        }
        Err(e) => warnings.push(format!("{} IDXGIAdapter3 unavailable: {e}", gpu.id)),
    }
    Some(gpu)
}
fn describe(desc: &DXGI_ADAPTER_DESC1) -> GpuInfo {
    let end = desc
        .Description
        .iter()
        .position(|c| *c == 0)
        .unwrap_or(desc.Description.len());
    let id = format!(
        "dxgi:{:08x}:{:08x}",
        desc.AdapterLuid.HighPart as u32, desc.AdapterLuid.LowPart
    );
    let mut gpu = GpuInfo::unknown(
        id,
        String::from_utf16_lossy(&desc.Description[..end]),
        vendor(desc.VendorId).into(),
    );
    gpu.vendor_id = Some(desc.VendorId);
    gpu.device_id = Some(desc.DeviceId);
    gpu.software = desc.Flags & DXGI_ADAPTER_FLAG_SOFTWARE.0 as u32 != 0;
    // These are actual DXGI description fields, not an inference from model name.
    // DedicatedSystemMemory is system RAM, never dedicated GPU VRAM.
    gpu.dedicated_video_memory_bytes = Some(desc.DedicatedVideoMemory as u64);
    gpu.dedicated_system_memory_bytes = Some(desc.DedicatedSystemMemory as u64);
    gpu.shared_system_memory_bytes = Some(desc.SharedSystemMemory as u64);
    gpu.memory_model = if gpu.software { "software" } else { "dxgi" }.into();
    gpu.capabilities.push("dxgiAdapter1".into());
    gpu
}
pub fn detect(_total_ram: u64, warnings: &mut Vec<String>) -> Vec<GpuInfo> {
    let factory: IDXGIFactory1 = match unsafe { CreateDXGIFactory1() } {
        Ok(f) => f,
        Err(e) => {
            warnings.push(format!("DXGI factory unavailable: {e}"));
            return vec![];
        }
    };
    let mut result = vec![];
    let mut index = 0;
    loop {
        match unsafe { factory.EnumAdapters1(index) } {
            Ok(adapter) => {
                if let Some(info) = adapter_info(&adapter, warnings) {
                    result.push(info);
                }
            }
            Err(e) if e.code() == DXGI_ERROR_NOT_FOUND => break,
            Err(e) => {
                warnings.push(format!("DXGI enumeration at index {index}: {e}"));
                break;
            }
        }
        index += 1;
    }
    if result.is_empty() {
        warnings.push("DXGI found no readable adapters".into());
    }
    result
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn budget_keeps_usage_and_reservation_distinct() {
        let b = budget(DXGI_QUERY_VIDEO_MEMORY_INFO {
            Budget: 100,
            CurrentUsage: 70,
            AvailableForReservation: 20,
            CurrentReservation: 10,
        });
        assert_eq!(b.budget_bytes, 100);
        assert_eq!(b.current_usage_bytes, 70);
        assert_eq!(b.available_for_reservation_bytes, 20);
        assert_eq!(b.current_reservation_bytes, 10);
    }
    #[test]
    fn native_dxgi_enumerates_every_readable_adapter() {
        let mut warnings = vec![];
        let actual = detect(0, &mut warnings);
        let Ok(factory) = (unsafe { CreateDXGIFactory1::<IDXGIFactory1>() }) else {
            assert!(actual.is_empty());
            assert!(!warnings.is_empty());
            return;
        };
        let mut expected = vec![];
        let mut index = 0;
        while let Ok(a) = unsafe { factory.EnumAdapters1(index) } {
            if let Ok(d) = unsafe { a.GetDesc1() } {
                expected.push(format!(
                    "dxgi:{:08x}:{:08x}",
                    d.AdapterLuid.HighPart as u32, d.AdapterLuid.LowPart
                ));
            }
            index += 1;
        }
        assert_eq!(
            actual.iter().map(|g| g.id.clone()).collect::<Vec<_>>(),
            expected
        );
        if actual.is_empty() {
            assert!(!warnings.is_empty());
        }
        for g in actual {
            assert!(g.dedicated_video_memory_bytes.is_some());
            assert!(g.shared_system_memory_bytes.is_some());
        }
    }
    #[test]
    fn integrated_and_discrete_descriptions_keep_all_memory_fields_separate() {
        let mut intel = DXGI_ADAPTER_DESC1::default();
        intel.VendorId = 0x8086;
        intel.AdapterLuid.LowPart = 1;
        intel.DedicatedVideoMemory = 128;
        intel.SharedSystemMemory = 8000;
        let mut nvidia = DXGI_ADAPTER_DESC1::default();
        nvidia.VendorId = 0x10de;
        nvidia.AdapterLuid.LowPart = 2;
        nvidia.DedicatedVideoMemory = 6000;
        nvidia.DedicatedSystemMemory = 100;
        nvidia.SharedSystemMemory = 8000;
        let adapters = [describe(&intel), describe(&nvidia)];
        assert_ne!(adapters[0].id, adapters[1].id);
        assert_eq!(adapters[0].vendor, "Intel");
        assert_eq!(adapters[1].vendor, "NVIDIA");
        assert_eq!(adapters[1].dedicated_video_memory_bytes, Some(6000));
        assert_eq!(adapters[1].dedicated_system_memory_bytes, Some(100));
        assert_eq!(adapters[1].shared_system_memory_bytes, Some(8000));
        assert!(adapters[1].local_budget.is_none());
    }
}
