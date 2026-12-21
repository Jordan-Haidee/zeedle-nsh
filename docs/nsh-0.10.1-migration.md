# NSH 0.10.1 migration

This project builds against `nsh-core` 0.10.1, and CI installs the matching
0.10.1 CLI. 0.10.1 adds no API and changes none: the work is the 0.10.0 release,
which this document covers, plus the fixes 0.10.1 brings.

## Breaking changes checked

| NSH change | Effect here |
| --- | --- |
| `Combobox` and `Slider` refs are component refs, not `ViewRef`s | The app keeps no `Slider` ref. |
| `nsh package --target macos` signs only with `--sign` | CI keeps the ad hoc signature with `--sign -`. |
| wgpu 30, and the updater and package Rust APIs | The app uses neither. |
| Rust enums and structs gain members (`ScreenAnimation`, `EventKind`, `Key`, `Op`, `VerticalAlign`, `WindowLevel`, `Environment`, `ScrollBehavior`, `ResolvedTextStyle`) | The crate compiles unchanged: its matches are not exhaustive over those types, or already have a wildcard. |
| Theme tokens drive Tailwind steps | `theme.json` sets no `radius-*`, `text-*` or `font-weight-*` tokens, so the Tailwind defaults stay. |
| Selection colors, event and focus order, `LayoutAnimation` callbacks, `nav.pop()` at the root, `app.type`/`clear`/`submit` modality | The app's tests pass unchanged; the event handlers it uses see the same values. |
| Stricter style-value and test checks | `nsh check` and `nsh build` report no error in the app's files. |
| quickjs-jit 0.15.0 | Bytecode is rebuilt by the CLI; nothing in the app changes. |

The full upstream list is in the [NSH 0.10.0 release notes](https://github.com/longbridge/nsh/releases/tag/v0.10.0)
and its [upgrade guide](https://nsh.dev/releases/upgrade).

## 0.10 features used

| Feature | Where |
| --- | --- |
| `fadingEdgeLength` | The song lists, the lyrics list, the settings scroll and the metadata editor's lyrics preview fade their content at the edges instead of cutting it off. |
| `Intl.Collator` | The library sort compares titles and artists with one collator, instead of building a `localeCompare` options object per comparison. |
| `computed` | The sorted library and the search results are derived accessors: they run once per change of their inputs, and the duplicate `search` signal is gone. |

## Kept identifiers

The app id (`dev.zeedle.music-player`), the config path (`~/.config/zeedle`)
and the crate name (`zeedle-nsh`) stay as they are, so an update keeps
the app's data and install identity. The names shown to users now say
"Zeedle NSH": the window title, the title bar, the About page, the tray
tooltip, and `nsh.json`'s app name, which names the package and installer
(`scripts/package-windows.ps1` renames the Windows executable to
`zeedle-nsh.exe`).

## Verification

`nsh check`, `nsh build`, `cargo test --locked`, `cargo fmt --check`,
`bun run fmt:check`, `bun run lint`, `bun run typecheck`, `nsh test App.test.tsx` (26) and
`nsh test ui/playback.test.ts` (4) pass.
