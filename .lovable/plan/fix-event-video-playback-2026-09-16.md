# Fix event video playback

## What will change
- Stop treating every rejected play request as a browser autoplay block.
- Load and seek an event first, then play only when the browser permits it; otherwise leave the clip ready with a clear Play action instead of showing a false error.
- Clear stale playback messages as soon as playback succeeds.
- Apply one shared playback/error rule to Tagging, Visualization, Player Analysis, and event playlists.
- Reduce unnecessary source reloads and preserve the same video element while moving between events from the same half.

## Verification
- Test KCB first- and second-half links in the event overlay and playlist.
- Confirm event seeking, Replay, Play/Pause, next-event behavior, and accurate network/file errors.
- Check the latest build result and relevant tests.

## Technical details
- Classify `play()` failures by browser error type (`NotAllowedError`, `AbortError`, media/network failures) rather than mapping all failures to “blocked”.
- Avoid autoplay calls from metadata callbacks/effects where the original click permission has already expired.
- Keep event seeking separate from playback so large remote MP4 files can become ready without generating a false failure.
