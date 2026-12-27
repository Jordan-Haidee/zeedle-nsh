# NSH 0.11.1 migration

The desktop app and both CI workflows use NSH 0.11.1. The Cargo lockfile
resolves nsh-core and nsh-macros together at 0.11.1 (pulling resvg 0.51 and
its font stack). Both project skills were updated with
`npx skills update -p -y` to the longbridge/nsh commit recorded in
`skills-lock.json`.

## Compatibility review

The [upgrade guide](https://nsh.dev/releases/upgrade/) has no 0.11.1 section,
and the [0.11.1 release](https://github.com/longbridge/nsh/releases/tag/v0.11.1)
states it is a fix and performance release for 0.11.0: it adds no API and
removes none. Regenerating `.nsh/types` confirms the 0.11.0 to 0.11.1 type
surface differs only in doc comments, and `nsh check` passes unchanged.

The 0.11.0 breaking changes were already applied by the previous migration
(FileDialog, Windows `autoCorrect` opt-outs, MediaSession). Of the 0.11.1
fixes, the ones this app touches — list rows reading changed data, Slider
fractions at large values, a rewritten image showing its new contents, key
bindings staying in their window, and menu content following signals — needed
no code change: the app has no workaround left that depended on the old
behavior.

The updated skills add three notes, none of which apply here: a Rust `input()`
`spell_check` setter (the app's inputs are TSX), a design-guide note that a
side sheet starts below the title bar (no Sheet), and updater channels
(`--channel`, `updater.replaces`; the app has no updater).

Deliberately not adopted, because each would change the look or the
interaction Zeedle ships today: `DataTable` for the song list (selection
highlight, resizable/movable columns, a sort cycle with an unsorted state),
`Dialog`/`AlertDialog` for the metadata editor and delete confirmation
(native modal presentation, focus and Escape behavior), `Select` for the
language row, and `NavStack` for the sidebar pages. The custom rows and
overlay dialogs stay, and the recaptured gallery, search, metadata-editor,
settings and about screenshots match the committed ones.

## Simplifications

Behaviour-preserving only; every screen renders and responds as before.

- About links open through `openUrl` from `nsh` instead of the Rust
  `Music.openUrl`/`Music.isBrowserUrl` pair, and the `open` crate is gone.
  The platform rejects unsafe schemes; when no app handles a link, the error
  bar shows "No app could open that link." instead of failing silently.
- Transport icons are `LucideIcon` with `tintColor`, like every other icon.
  The Rust `Music.transportIcon` recolored and base64-encoded an SVG on every
  render; A/B screenshots of the play, pause and skip glyphs are identical.
- `library::cover_data_url` reuses `image_data_url` instead of repeating the
  decode, re-encode and base64 steps.
- The `Text` component resolves the platform font family once at module load
  instead of calling Rust on every render, and `textStyle` no longer repeats
  the same family that `Text` already applies.
- One `songColumns` definition drives the gallery sort headers and the song
  row cells, and the settings check rows, About links, edit fields and
  attachment panels are each built by one helper with the same classes and
  handlers as the markup they replaced.

## Verification

Run `nsh check -v`, `cargo test --locked`, `cargo fmt --check`,
`bun run typecheck`, `bun run lint`, `bun run fmt:check`,
`nsh test App.test.tsx`, `nsh test ui/playback.test.ts` and
`bun run scripts/test_config_persistence.ts`. Recapture the gallery, search,
metadata-editor, settings and about screens through the Windows test host
(`nsh test App.tsx --target windows --headless`) and compare them with
`docs/screenshots/`; the only differences are the playback position and the
play/pause glyph of the moment.
