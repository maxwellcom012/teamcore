- Desktop Studio settings live in `desktop/src/core/settings` as versioned typed local documents separate from clips/scenes; only implemented consumers get controls, and frame-clock consumers stay isolated from the Studio shell via selective video subscriptions.

- Desktop proxies live in `src/core/proxy` and the isolated Rust `src-tauri/proxy` crate; durable jobs use the shell store, while only the native service owns managed-cache writes/deletion and FFmpeg cancellation, so previews never replace canonical original media or export inputs.

- Performance decisions live in `src/core/performance` and its service manager; native samples stay separate from playback metrics and proxy/thumbnail/metadata producers share resource admission, never a replacement durable proxy queue — prevents competing workers and fabricated hardware claims.
