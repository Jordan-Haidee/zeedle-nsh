# NSH 0.11.0 migration

The desktop app and both CI workflows use NSH 0.11.0. The Cargo lockfile
resolves nsh-core and nsh-macros together at 0.11.0. The app ID, TOML settings
and Rust module specifier are unchanged.

## Compatibility review

The [upgrade guide](https://nsh.dev/releases/upgrade/) and
[0.11.0 release](https://github.com/longbridge/nsh/releases/tag/v0.11.0)
cover the changes since 0.10.1.

- The three desktop pickers now use FileDialog from nsh/desktop. Cancellation
  leaves the current folder or attachment alone. Rust receives a selected path
  for scanning, preview and tag updates. The direct rfd dependency is gone.
- Windows now autocorrects text by default. Search, title, artist and album
  opt out to preserve exact spelling.
- Check list widths, search focus and the song context menu on desktop.
  Page switching uses the existing page signal. There is no NavStack,
  shared-element transition, DataTable, Select, Combobox or custom GPU view.
- This project has no custom ViewGeometry, startup URL handler, Android target
  or dependency on NSH_APP_DIR in packaged apps. ZEEDLE_CONFIG_PATH remains
  available to isolate test settings.

## Playback

MediaSession publishes the current title, artist, album and playback state.
Its play and pause commands set an explicit state. Stop clears the audio
source and system metadata while keeping the selected track for the next
play. The window owns the handlers and releases them on disposal. The 0.11.0
transport actions are play, pause and stop. The app still handles previous,
next and seek locally.

Music.trackDetails replaces Music.cover and Music.lyrics. It reads the tags
once and falls back to a neighboring LRC when embedded lyrics have no timed
lines. A resource keyed by song path discards superseded loads and refreshes
after editing the active file. A shared computed index selects the last lyric
at or before the playhead. Settings changes still debounce for 250 ms, with
the current playback position sampled at save time.

## Verification

Run nsh check -v, cargo test --locked, bun run typecheck, nsh test
ui/playback.test.ts, nsh test App.test.tsx and bun run scripts/test_config_persistence.ts.
Use the Windows, Linux and macOS test hosts for platform renders. On each desktop
also verify media commands during playback and after stop, cancel each native
picker, and confirm that choosing a valid attachment updates its preview.
