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

#[test]
#[ignore = "Requires local FFmpeg and synthetic fixture in TEAMCORE_TEST_VIDEO"]
fn real_software_decoder_and_failed_acceleration_are_distinguished() {
    let ffmpeg = PathBuf::from(std::env::var_os("TEAMCORE_TEST_FFMPEG").expect("Set TEAMCORE_TEST_FFMPEG"));
    let video = PathBuf::from(std::env::var_os("TEAMCORE_TEST_VIDEO").expect("Set TEAMCORE_TEST_VIDEO"));
    let original = std::fs::read(&video).unwrap();
    let tested = teamcore_hardware::validate_decoder(&ffmpeg, &video, "none");
    assert_eq!(tested.status, "operational", "{tested:?}");
    assert!(tested.test.contains("not WebView"));
    let failed = teamcore_hardware::validate_decoder(&ffmpeg, &video, "invalid-acceleration");
    assert_eq!(failed.status, "failed");
    assert_eq!(std::fs::read(&video).unwrap(), original);
}
