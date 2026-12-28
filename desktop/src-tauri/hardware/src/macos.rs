use crate::GpuInfo;
use metal::Device;

fn vendor(name: &str) -> &'static str {
    let n = name.to_lowercase();
    if n.contains("apple") {
        "Apple"
    } else if n.contains("amd") || n.contains("radeon") {
        "AMD"
    } else if n.contains("intel") {
        "Intel"
    } else if n.contains("nvidia") {
        "NVIDIA"
    } else {
        "unknown"
    }
}
pub fn detect(total_ram: u64, warnings: &mut Vec<String>) -> Vec<GpuInfo> {
    // Autoreleased NSArray/device intermediates do not accumulate across reports.
    objc::rc::autoreleasepool(|| {
        let devices = Device::all();
        if devices.is_empty() {
            warnings.push("Metal found no compatible adapters".into());
        }
        devices.iter().map(|d| {
            let mut gpu = GpuInfo::unknown(format!("metal:{:x}", d.registry_id()), d.name().into(), vendor(d.name()).into());
            let unified = d.has_unified_memory();
            gpu.memory_model = if unified { "unified" } else { "dedicated" }.into();
            // Metal's working-set recommendation is NEVER a physical VRAM value.
            if unified { gpu.unified_system_memory_bytes = Some(total_ram); }
            gpu.recommended_working_set_bytes = Some(d.recommended_max_working_set_size());
            gpu.current_allocated_bytes = Some(d.current_allocated_size() as u64);
            gpu.capabilities.push("metal".into());
            if d.is_low_power() { gpu.capabilities.push("lowPower".into()); }
            if d.is_removable() { gpu.capabilities.push("removable".into()); }
            if d.is_headless() { gpu.capabilities.push("headless".into()); }
            if !unified { warnings.push(format!("{}: Metal does not expose physical dedicated VRAM; left unknown, not replaced by recommendedMaxWorkingSetSize", gpu.id)); }
            gpu
        }).collect()
    })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn native_metal_enumerates_all_devices_and_distinguishes_unified_memory() {
        let mut warnings = vec![];
        let actual = detect(16_000_000_000, &mut warnings);
        let expected = objc::rc::autoreleasepool(|| {
            Device::all()
                .iter()
                .map(|d| format!("metal:{:x}", d.registry_id()))
                .collect::<Vec<_>>()
        });
        assert_eq!(
            actual.iter().map(|g| g.id.clone()).collect::<Vec<_>>(),
            expected
        );
        for g in actual {
            assert!(g.dedicated_video_memory_bytes.is_none());
            assert!(g.recommended_working_set_bytes.is_some());
            if g.memory_model == "unified" {
                assert_eq!(g.unified_system_memory_bytes, Some(16_000_000_000));
            }
        }
    }
}
