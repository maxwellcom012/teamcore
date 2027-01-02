# Doubled players on paused frames, and preview sound (2 January 2027)

## What was reported
Paused, stepped and scrubbed frames showed moving players twice ("frames mixed together"); the picture
only looked right while playing. There was also no control for the video's sound.

## Causes found
1. **Interlaced recordings.** Broadcast files (for example 1080i at 25 fps) store two half-pictures taken
   at different moments in every picture. The WebView shows them woven together, so anything moving is
   doubled on a still frame. Reproduced by re-encoding the user's 50p goal clip to 1080i25: the same doubled
   players appeared on a paused frame.
2. **Stale picture after a paused seek.** A seek reports "done" before its picture is readable by the
   layers that copy the video (cleaned picture, player cut-out). They kept the previous frame until playback
   ran again. Measured: the copied frame differed from the frame on screen until the fix below.

## What changed
- `src/services/video/picture-cleaner.ts`: measures the weave on the decoded pixels (no file metadata),
  and when found draws a cleaned picture over the video. Only rows that weave are rebuilt, so still detail
  stays sharp. Transport control "Picture cleaning": Auto / Clean / Original. The still export, player
  cut-out and viewer all read the cleaned picture when it is in use. The original file is never changed.
- Engine `pictureRevision`: counts pictures that reach the screen while paused; the cleaned picture and the
  player cut-out repaint from it.
- Export and proxy generation add `bwdif=mode=send_frame:parity=auto:deint=interlaced`: frames the file
  marks as interlaced are rebuilt; progressive footage is byte-identical (frame hashes compared).
- Sound: mute button and volume slider in the transport (preview only, remembered on the device; exports
  keep the source sound).
- Narrow monitor column: the transport uses two rows so the new controls never cover the step buttons.

## Verified here (Chromium + local FFmpeg, not the installed Windows program)
- Interlaced test clip: after seek, three steps forward, one back, and play→pause, the shown picture has
  weave share 0–0.000004 (limit 0.0006; raw 0.003–0.005) and its kept rows equal the current video frame exactly.
- Progressive goal clip: detection stays off, picture untouched.
- Nine other uploaded progressive videos measured ≤ 0.00024 on the same metric.
- Export filter: weave share 0.022 → 0.00004 over 300 output frames; hold frame 0. Proxy output is progressive 720p, 125 frames.
- Volume 30% → element volume 0.3; mute/unmute restore it.
- 298 desktop tests, proxy crate test and typecheck pass.

## Not verified / limits
- The user's own file (Ongolo-2.mp4) was not available; the cause is matched by reproduction, not by his file.
- Not run inside the installed Windows program; its WebView decoder may present interlaced video differently.
- A file that is woven but marked progressive in its metadata is cleaned in the preview but not by the export filter.
- Cleaning keeps one half-picture in moving areas, so fine vertical detail there is halved.
