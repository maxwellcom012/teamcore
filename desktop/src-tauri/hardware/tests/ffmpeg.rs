use std::path::PathBuf;

#[test]
#[ignore = "Requires an actual FFmpeg executable in TEAMCORE_TEST_FFMPEG"]
fn real_software_encode_is_operational_only_after_probe() {
    let path =
        PathBuf::from(std::env::var_os("TEAMCORE_TEST_FFMPEG").expect("Set TEAMCORE_TEST_FFMPEG"));
    let mut warnings = vec![];
    let enumerated = teamcore_hardware::enumerate_codecs(&path, &mut warnings);
    assert!(warnings.is_empty(), "{warnings:?}");
    assert!(enumerated.encoders.iter().any(|e| e == "libx264"));
    assert!(enumerated.validations.is_empty());
    let tested = teamcore_hardware::validate_encoder(&path, "libx264");
    assert_eq!(tested.status, "operational", "{tested:?}");
    assert!(tested.adapter_id.is_none());
}

#[test]
#[ignore = "Requires an actual FFmpeg executable in TEAMCORE_TEST_FFMPEG"]
fn real_invalid_encoder_is_never_operational() {
    let path =
        PathBuf::from(std::env::var_os("TEAMCORE_TEST_FFMPEG").expect("Set TEAMCORE_TEST_FFMPEG"));
    let tested = teamcore_hardware::validate_encoder(&path, "teamcore_nonexistent_encoder");
    assert_eq!(tested.status, "failed");
    assert!(tested.detail.as_ref().is_some_and(|s| !s.is_empty()));
}

/// Removes the generated fixture even when an assertion fails.
struct TempVideo(PathBuf);
impl Drop for TempVideo {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

/// One second of synthetic picture made by the FFmpeg under test, so the decoder
/// check needs no footage on the build machine.
fn synthetic_video(ffmpeg: &PathBuf) -> TempVideo {
    let path = std::env::temp_dir().join(format!("teamcore-decoder-test-{}.mp4", std::process::id()));
    let output = std::process::Command::new(ffmpeg)
        .args(["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i"])
        .arg("testsrc=duration=1:size=320x180:rate=25")
        .args(["-c:v", "libx264", "-pix_fmt", "yuv420p"])
        .arg(&path)
        .output()
        .expect("FFmpeg could not be started to create the test video");
    assert!(
        output.status.success(),
        "FFmpeg could not create the test video: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    TempVideo(path)
}

#[test]
#[ignore = "Requires an actual FFmpeg executable in TEAMCORE_TEST_FFMPEG; TEAMCORE_TEST_VIDEO is optional"]
fn real_software_decoder_and_failed_acceleration_are_distinguished() {
    let ffmpeg = PathBuf::from(std::env::var_os("TEAMCORE_TEST_FFMPEG").expect("Set TEAMCORE_TEST_FFMPEG"));
    // An explicit fixture is used as given and never deleted; otherwise one is generated.
    let generated = match std::env::var_os("TEAMCORE_TEST_VIDEO") {
        Some(_) => None,
        None => Some(synthetic_video(&ffmpeg)),
    };
    let video = match &generated {
        Some(temp) => temp.0.clone(),
        None => PathBuf::from(std::env::var_os("TEAMCORE_TEST_VIDEO").unwrap()),
    };
    let original = std::fs::read(&video).unwrap();
    assert!(!original.is_empty());
    let tested = teamcore_hardware::validate_decoder(&ffmpeg, &video, "none");
    assert_eq!(tested.status, "operational", "{tested:?}");
    assert!(tested.test.contains("not WebView"));
    let failed = teamcore_hardware::validate_decoder(&ffmpeg, &video, "invalid-acceleration");
    assert_eq!(failed.status, "failed");
    assert_eq!(std::fs::read(&video).unwrap(), original);
}
