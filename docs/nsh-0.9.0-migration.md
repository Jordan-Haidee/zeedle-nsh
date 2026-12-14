# NSH 0.9.0 migration

This project builds against `nsh-core` 0.9.0, and CI installs the matching 0.9.0
CLI. 0.9.0 makes Rust and TSX speak one API, so the app's Rust boundary was
rewritten around it: the JSON strings that crossed to TSX are gone, and the
playback signals Rust owns are read by TSX instead of being polled every 120 ms.

## The Rust boundary

| Before (0.8) | After (0.9) |
| --- | --- |
| `Music.scan()` → a JSON string parsed with `JSON.parse` | `Music.scan()` → `SongInfo[]`, from `#[derive(JsObject)]` |
| `Music.lyrics()` → a JSON string | → `LyricItem[]` |
| `Music.editorMetadata()` → a JSON string | → `EditorMetadata` (`{ title, artist, album, cover, lyrics }`) |
| `Music.state()` polled every 120 ms → `JSON.parse` | `Music.position()`, `Music.status()` and `Music.spectrum()` → tracked `Accessor`s, written by Rust |
| `AppConfig.load()` → a JSON string | → `AppSettings`, with camelCase fields and `"inOrder"` / `"bySongName"` string unions |
| `AppConfig.save(JSON.stringify(settings))` | `AppConfig.save(settings)` |

`PlaybackState` stays as a synchronous snapshot (`Music.state()`) for tests and
diagnostics that need the worker's values at once; the page reads the signals.

### One owner for playback

`Music.status()`, `position()` and `spectrum()` return `Signal<T>`, which TSX
receives as an `Accessor<T>`: reading one in JSX re-renders that binding, and
only Rust writes them. They are three signals rather than one so that a position
tick re-renders the progress bar and not the play icon, the error bar or the 48
spectrum bars.

The audio worker runs on its own thread and cannot write a signal, so a task on
the engine thread copies its state into the signals every 100 ms
(`start_playback_pump`). A write happens only when the value changed, so a paused
player wakes no JavaScript at all. TSX keeps what the user is doing: the drag
position and the target of a seek show until the worker reports them back.

Two details of that coupling had to be fixed in the Rust worker:

- `player.get_pos()` keeps the position of the source it replaced, so a seek
  before a load made the new track start part-way in, with a position beyond its
  duration. Every load now seeks the new source to zero.
- The end of a track is a `completed` count on the status, incremented by the
  worker when its player empties, instead of TSX comparing position and duration.
  The page advances the playlist when the count changes (0.9's position and
  duration can disagree for a tick, which read as "the track ended" and skipped
  through the library).

The accessors are fetched once, in `ui/playbackStore.ts`, because each call makes
a Rust effect of its own. The page reads them only from bindings and effects: a
component body must read no signal, because `<Window>{AppWindow}</Window>` makes
that body a render effect, and a signal read there re-runs it — with its startup
scan and its load — on every playback change. A body read here mounted the app
three times and restarted playback from the beginning.

## Breaking changes in 0.9.0

| NSH change | Effect here |
| --- | --- |
| `keymap.bind` with `scope: "window"` needs a window context | The apps use `scope: "app"`: the 0.9.0 headless test host gives a `<Window>`'s children no window to scope to and throws, while the desktop hosts accept it. The app has one window, so the two scopes behave the same. |
| Rust renames (`virtual_list` → `list`, `Screen` → `NavPage`, `If::new` → `when`, `set_clipboard` → `set_clipboard_text`, `MobilePlatform` → `Platform`) | The app uses none of them; `nsh check` and `cargo test` compile clean. |
| `window.defaultVisible` is ignored with a warning | The app never set it. |
| `nsh update` now updates nshm in `nsh.lock`; `nsh upgrade` upgrades NSH | This app has no nshm; the CLI is installed at 0.9.0 and CI pins the same. |
| Stricter bundler, class and test checks (`export {} from "nsh"`, `||`/`??` operands, `<List each>` objects, tests failing on an engine-thread panic, `ERR_NSH_TEST_COVERED`) | The app passes `nsh check`, `nsh test` and the stricter bundler. |
| `ios:` classes no longer apply off iOS | The app uses none. |

## Build options

`.cargo/config.toml` and `rust-toolchain.toml` follow `../zeedle-gpui`: eight
rustc frontend jobs, line-table debug info and no incremental cache. Cranelift
stays off — resvg's `pulp` fails to link from Cranelift objects and `png` reaches
an SSE2 intrinsic Cranelift does not implement, which aborts the engine thread.

## Verification

`nsh check`, `cargo test --locked`, `cargo fmt --check`, `bun run fmt:check`,
`bun run lint`, `nsh test App.test.tsx` (26), `nsh test ui/playback.test.ts` (4),
`nsh test tests/config-persistence.test.tsx` and
`nsh test tests/platform-render.test.tsx --target windows` pass. The Windows host
was also driven through `nsh test App.tsx --target windows` for playback, pausing,
the spectrum and the lyrics page, with screenshots in light and dark.
`tests/readme-screenshots.test.tsx` and `tests/windows-visual.test.tsx` capture
screenshots, which 0.9.0 refuses without `--target`, and their
`restore-app-config` import cannot call the module under `--target` (0.9.0 runs
the test file in its own context then); that limitation predates this migration
and is why the screenshots were captured through the app-entry form instead.

The full upstream list is in the [NSH 0.9.0 release notes](https://github.com/longbridge/nsh/releases/tag/v0.9.0)
and its [upgrade guide](https://nsh.dev/releases/upgrade).
