import { expect, open, test } from "nsh/test";
import { AppConfig, Music } from "zeedle-nsh/native";
import { createTrayOptions } from "./ui/tray";
import { closeWindow } from "./ui/window";
import "./tests/restore-app-config";

const musicDirectory = Music.defaultDirectory();
type TestAppConfig = {
  song_dir: string;
  current_song_path: string | null;
  progress: number;
  play_mode: "InOrder" | "Recursive" | "Random";
  sort_key: "BySongName" | "BySinger" | "ByDuration";
  sort_ascending: boolean;
  lang: string;
  light_ui: boolean;
  follow_system_theme: boolean;
  volume: number;
  show_spectrum: boolean;
  current_page: number;
  sidebar_expanded: boolean;
  gallery_viewport_y: number;
  close_to_tray: boolean;
};

const configFromStorage = (storage: Record<string, string> = {}): TestAppConfig => ({
  song_dir: storage["zeedle.music-directory"] ?? musicDirectory,
  current_song_path: null,
  progress: 0,
  play_mode: "InOrder",
  sort_key: "BySongName",
  sort_ascending: true,
  lang: "en",
  light_ui: storage["zeedle.light-theme"] !== "false",
  follow_system_theme: storage["zeedle.light-theme"] === undefined,
  volume: 0.8,
  show_spectrum: storage["zeedle.show-spectrum"] === "true",
  current_page: 0,
  sidebar_expanded: true,
  gallery_viewport_y: 0,
  close_to_tray: false,
});

const savedConfig = () => JSON.parse(AppConfig.load()) as TestAppConfig;

async function openApp(options: NonNullable<Parameters<typeof open>[1]>) {
  const error = AppConfig.save(JSON.stringify(configFromStorage(options.storage ?? {})));
  if (error) throw new Error(error);
  return open("./App.tsx", options);
}

test("theme toggle stays beside the window controls", async () => {
  const app = await openApp({ width: 900, height: 510, platform: "windows" });
  await app.waitFor("id:theme-toggle");
  const themeToggle = app.layout("id:theme-toggle");
  expect(themeToggle).not.toBe(null);
  expect(themeToggle!.x).toBeGreaterThan(500);
});

test("one pause click stays paused across playback state polls", async () => {
  const songs = JSON.parse(await Music.scan(musicDirectory)) as {
    song_name: string;
    singer: string;
  }[];
  if (!songs.length)
    throw new Error("The default Music folder must contain a song for this playback test");
  const app = await openApp({
    width: 900,
    height: 510,
    platform: "windows",
    storage: { "zeedle.music-directory": musicDirectory },
  });
  await app.waitFor(`text:${songs[0].song_name} - ${songs[0].singer}`);
  await app.press("id:control-play-pause");
  await app.waitFor("label:Pause");
  await app.press("id:control-play-pause");
  await app.waitUntil(() => JSON.parse(Music.state()).paused === true);
  for (let poll = 0; poll < 6; poll++) {
    await app.wait(120);
    expect(app.shows("label:Play")).toBe(true);
    expect(JSON.parse(Music.state()).paused).toBe(true);
  }
});

test("About links are accepted by the native browser opener only over HTTP", () => {
  expect(Music.isBrowserUrl("https://nsh.dev")).toBe(true);
  expect(Music.isBrowserUrl("http://example.com")).toBe(true);
  expect(Music.isBrowserUrl("file:///C:/secret.txt")).toBe(false);
  expect(Music.isBrowserUrl("javascript:alert(1)")).toBe(false);
});

test("native browser opener rejects unsafe schemes without launching", async () => {
  expect(await Music.openUrl("javascript:alert(1)")).toBe(
    "Only HTTP and HTTPS links can be opened",
  );
});

test("tray actions restore the window, rescan songs, and expose exit", () => {
  const calls: string[] = [];
  const options = createTrayOptions(
    {
      show: () => calls.push("show"),
      focus: () => calls.push("focus"),
    },
    () => calls.push("rescan"),
    (english) => english,
  );

  options.onClick?.({ bounds: null });
  const showItem = options.menu?.[0];
  const rescanItem = options.menu?.[1];
  if (showItem && "onSelect" in showItem) showItem.onSelect?.();
  if (rescanItem && "onSelect" in rescanItem) rescanItem.onSelect?.();

  expect(calls).toEqual(["show", "focus", "show", "focus", "rescan"]);
  expect(options.menu?.[3]).toMatchObject({ label: "Exit", role: "quit" });
});

test("window close exits by default and hides only when keep-in-tray is enabled", () => {
  const calls: string[] = [];
  closeWindow(
    false,
    () => calls.push("hide"),
    () => calls.push("quit"),
  );
  expect(calls).toEqual(["quit"]);

  closeWindow(
    true,
    () => calls.push("hide"),
    () => calls.push("quit"),
  );
  expect(calls).toEqual(["quit", "hide"]);
});

test("the close to tray setting persists from the settings page", async () => {
  const app = await openApp({
    width: 900,
    height: 510,
    platform: "windows",
    storage: { "zeedle.light-theme": "false" },
  });
  await app.waitFor("id:screen-0");
  expect(savedConfig().close_to_tray).toBe(false);

  await app.press("id:nav-3");
  await app.waitFor("id:screen-3");
  await app.press("label:Keep in system tray when closing");
  await app.waitUntil(() => savedConfig().close_to_tray);

  const window = app.window("main");
  await window.pressClose();
  expect(window.state()?.visible).toBe(false);
  expect(window.state() !== null).toBe(true);
});

test("the custom title bar close button follows the close to tray setting", async () => {
  const app = await openApp({ width: 900, height: 510, platform: "windows" });
  await app.waitFor("id:screen-0");
  await app.press("id:nav-3");
  await app.waitFor("id:screen-3");
  await app.press("label:Keep in system tray when closing");
  await app.waitUntil(() => savedConfig().close_to_tray);
  await app.press("id:nav-0");
  await app.waitFor("id:screen-0");
  const window = app.window("main");

  await app.press("id:window-close");

  expect(window.state()?.visible).toBe(false);
  expect(window.state() !== null).toBe(true);
});

test("repeat and shuffle replace each other and toggle back to order", async () => {
  const app = await openApp({ width: 900, height: 510, platform: "windows" });
  await app.wait(100);
  for (const [button, expected] of [
    ["control-repeat", "repeat"],
    ["control-repeat", "order"],
    ["control-shuffle", "random"],
    ["control-repeat", "order"],
    ["control-shuffle", "random"],
  ]) {
    await app.press(`id:${button}`);
    const expectedConfigMode =
      expected === "order" ? "InOrder" : expected === "repeat" ? "Recursive" : "Random";
    await app.waitUntil(() => savedConfig().play_mode === expectedConfigMode);
  }
});

test("navigates between the five Zeedle pages", async () => {
  const app = await openApp({
    width: 900,
    height: 510,
    platform: "windows",
    colorScheme: "dark",
    storage: { "zeedle.light-theme": "false" },
  });
  await app.wait(100);
  expect(app.shows("id:screen-0")).toBe(true);

  for (const index of [1, 2, 3, 4, 0] as const) {
    await app.press(`id:nav-${index}`);
    await app.waitFor(`id:screen-${index}`);
    expect(app.shows(`id:screen-${index}`)).toBe(true);
  }
});

test("playback shortcuts work from content and stay available to search typing", async () => {
  const songs = JSON.parse(await Music.scan(musicDirectory)) as {
    song_name: string;
    singer: string;
  }[];
  if (!songs.length)
    throw new Error("The default Music folder must contain a song for this keyboard test");
  const app = await openApp({
    width: 900,
    height: 510,
    platform: "windows",
    storage: { "zeedle.music-directory": musicDirectory },
  });
  await app.waitFor(`text:${songs[0].song_name} - ${songs[0].singer}`);

  await app.keyboard.press("space");
  await app.waitUntil(() => JSON.parse(Music.state()).paused === false);
  await app.keyboard.press("space");
  await app.waitUntil(() => JSON.parse(Music.state()).paused === true);

  await app.press("id:nav-1");
  await app.type("id:song-search", "test");
  await app.keyboard.press("space");
  expect(app.value("id:song-search")).toBe("test ");
  expect(JSON.parse(Music.state()).paused).toBe(true);
});

test("metadata actions open editable and confirmation dialogs", async () => {
  const app = await openApp({
    width: 900,
    height: 510,
    platform: "windows",
    storage: { "zeedle.music-directory": musicDirectory },
  });
  await app.waitFor("text:一眼万年");
  await app.wait(300);
  await app.rightClick("text:一眼万年");
  await app.wait(100);
  await app.chooseMenuItem("Edit metadata…");
  await app.waitFor("text:Edit song metadata");
  expect(app.texts()).toContain("Edit song metadata");
  await app.press("id:edit-cancel");
  await app.wait(250);
  await app.rightClick("text:一眼万年");
  await app.wait(100);
  await app.chooseMenuItem("Delete song…");
  await app.waitFor("text:Delete this song?");
  expect(app.texts()).toContain("Delete this song?");
  await app.press("id:delete-cancel");
});

test("song rows start playback only on double click", async () => {
  const songs = JSON.parse(await Music.scan(musicDirectory)) as {
    song_name: string;
    singer: string;
  }[];
  if (!songs.length)
    throw new Error("The default Music folder must contain a song for this playback test");
  const app = await openApp({
    width: 900,
    height: 510,
    platform: "windows",
    colorScheme: "dark",
    storage: {
      "zeedle.music-directory": musicDirectory,
      "zeedle.light-theme": "false",
      "zeedle.show-spectrum": "false",
    },
  });

  await app.waitFor("text:万疆");
  await app.waitFor(`text:${songs[0].song_name} - ${songs[0].singer}`);
  await app.press("text:万疆");
  await app.wait(100);
  expect(app.texts()).toContain(`${songs[0].song_name} - ${songs[0].singer}`);
  expect(app.shows("text:万疆 - 李玉刚")).toBe(false);
  await app.press("text:万疆");
  await app.wait(100);
  expect(app.texts()).toContain("万疆 - 李玉刚");
});

test("double clicking the player song info jumps to the lyrics page", async () => {
  const app = await openApp({
    width: 900,
    height: 510,
    platform: "windows",
    colorScheme: "dark",
    storage: {
      "zeedle.music-directory": musicDirectory,
      "zeedle.light-theme": "false",
      "zeedle.show-spectrum": "false",
    },
  });

  await app.waitFor("id:player-song-info");
  await app.press("id:player-song-info");
  await app.wait(600);
  expect(app.shows("id:screen-2")).toBe(false);

  await app.press("id:player-song-info");
  await app.press("id:player-song-info");
  await app.waitFor("id:screen-2");
});

test("double clicking the player time jumps to the lyrics page", async () => {
  const app = await openApp({
    width: 900,
    height: 510,
    platform: "windows",
    colorScheme: "dark",
    storage: {
      "zeedle.music-directory": musicDirectory,
      "zeedle.light-theme": "false",
      "zeedle.show-spectrum": "false",
    },
  });

  await app.waitFor("id:player-time");
  await app.press("id:player-time");
  await app.press("id:player-time");
  await app.waitFor("id:screen-2");
});

test("double clicking the lyrics background returns to the gallery", async () => {
  const app = await openApp({
    width: 900,
    height: 510,
    platform: "windows",
    colorScheme: "dark",
    storage: {
      "zeedle.music-directory": musicDirectory,
      "zeedle.light-theme": "false",
      "zeedle.show-spectrum": "false",
    },
  });

  await app.press("id:nav-2");
  await app.waitFor("id:screen-2");
  await app.waitFor("id:lyrics-artwork");
  await app.press("id:lyrics-artwork");
  await app.press("id:lyrics-artwork");
  await app.waitFor("id:screen-0");
});

test("double clicking a lyric line keeps the lyrics page open", async () => {
  const app = await openApp({
    width: 900,
    height: 510,
    platform: "windows",
    colorScheme: "dark",
    storage: {
      "zeedle.music-directory": musicDirectory,
      "zeedle.light-theme": "false",
      "zeedle.show-spectrum": "false",
    },
  });

  await app.waitFor("text:Love Story");
  await app.press("text:Love Story");
  await app.press("text:Love Story");
  await app.waitFor("text:Love Story - Taylor Swift");
  await app.press("id:nav-2");
  await app.waitFor("text:We were both young when I first saw you");
  await app.press("text:We were both young when I first saw you");
  await app.press("text:We were both young when I first saw you");
  await app.wait(100);
  expect(app.shows("id:screen-2")).toBe(true);
});

test("pressing a lyric seeks the playing song", async () => {
  const app = await openApp({
    width: 900,
    height: 510,
    platform: "windows",
    colorScheme: "dark",
    storage: {
      "zeedle.music-directory": musicDirectory,
      "zeedle.light-theme": "false",
      "zeedle.show-spectrum": "false",
    },
  });

  await app.waitFor("text:Love Story");
  await app.press("text:Love Story");
  await app.press("text:Love Story");
  await app.waitFor("text:Love Story - Taylor Swift");
  await app.wait(200);
  const positionBeforeSeek = (JSON.parse(Music.state()) as { position: number }).position;
  await app.press("id:nav-2");
  await app.waitFor("text:We were both young when I first saw you");
  await app.press("text:We were both young when I first saw you");
  await app.wait(150);
  const seekState = JSON.parse(Music.state()) as { position: number; paused: boolean };
  expect(seekState.position > positionBeforeSeek + 10).toBe(true);
  await app.press("id:nav-0");
  await app.wait(120);
  expect(app.texts().some((text) => text.startsWith("00:16 /"))).toBe(true);
});

test("lyric seek is retained before playback starts", async () => {
  const directory = musicDirectory;
  const songs = JSON.parse(await Music.scan(directory)) as {
    song_name: string;
    singer: string;
    song_path: string;
  }[];
  const song = songs.find((item) => item.song_name === "Deadman");
  if (!song) throw new Error("Deadman seek fixture was not found");
  const lines = JSON.parse(await Music.lyrics(song.song_path)) as { time: number; text: string }[];
  const target = lines.find((line) => line.time >= 10);
  if (!target) throw new Error("Deadman seek fixture has no timestamped lyrics");

  Music.stop();
  const app = await openApp({
    width: 900,
    height: 510,
    platform: "windows",
    colorScheme: "dark",
    storage: {
      "zeedle.music-directory": directory,
      "zeedle.light-theme": "false",
      "zeedle.show-spectrum": "false",
    },
  });
  await app.waitFor(`text:${song.song_name} - ${song.singer}`);
  await app.press("id:nav-2");
  await app.waitFor(`text:${target.text}`);
  await app.press(`text:${target.text}`);
  await app.wait(200);
  const state = JSON.parse(Music.state()) as { position: number };
  expect(state.position >= target.time - 1).toBe(true);
});

test("playback keeps the active lyric in the visible list", async () => {
  const directory = musicDirectory;
  const songs = JSON.parse(await Music.scan(directory)) as {
    song_name: string;
    song_path: string;
  }[];
  const song = songs.find((item) => item.song_name === "Love Story");
  if (!song) throw new Error("Love Story fixture was not found");
  const lyricItems = JSON.parse(await Music.lyrics(song.song_path)) as { time: number }[];
  const targetTime = Math.max(
    ...lyricItems.filter((line) => line.time <= 90).map((line) => line.time),
  );
  const steps = new Set(
    lyricItems.filter((line) => line.time > 0 && line.time <= targetTime).map((line) => line.time),
  ).size;
  const app = await openApp({
    width: 900,
    height: 510,
    platform: "windows",
    colorScheme: "dark",
    storage: {
      "zeedle.music-directory": directory,
      "zeedle.light-theme": "false",
      "zeedle.show-spectrum": "false",
    },
  });

  await app.waitFor("text:Love Story");
  await app.press("text:Love Story");
  await app.press("text:Love Story");
  await app.waitFor("text:Love Story - Taylor Swift");
  await app.press("id:nav-2");
  for (let index = 0; index < steps; index++) await app.keyboard.press("right");
  await app.wait(120);
  expect(app.shows("id:lyric-active")).toBe(true);
});

test("the About page shows the NSH browser link", async () => {
  const app = await openApp({
    width: 900,
    height: 510,
    platform: "windows",
    colorScheme: "dark",
    storage: { "zeedle.light-theme": "false" },
  });
  await app.wait(100);
  await app.press("id:nav-4");
  await app.waitFor("text:NSH");
  expect(app.shows("id:about-nsh-link")).toBe(true);
});

test("clicking the progress bar seeks the playing song", async () => {
  const app = await openApp({
    width: 900,
    height: 510,
    platform: "windows",
    colorScheme: "dark",
    storage: {
      "zeedle.music-directory": musicDirectory,
      "zeedle.light-theme": "false",
      "zeedle.show-spectrum": "false",
    },
  });

  await app.waitFor("text:一眼万年");
  await app.press("text:一眼万年");
  await app.press("text:一眼万年");
  await app.waitFor("text:一眼万年 - S.H.E");
  await app.wait(200);
  const started = JSON.parse(Music.state()) as { position: number; duration: number };
  await app.press("id:progress-seek");
  await app.wait(150);
  const tapped = (JSON.parse(Music.state()) as { position: number }).position;
  expect(tapped > started.position + started.duration * 0.4).toBe(true);
});

test("dragging the progress slider seeks when the drag ends", async () => {
  const app = await openApp({
    width: 900,
    height: 510,
    platform: "windows",
    colorScheme: "dark",
    storage: {
      "zeedle.music-directory": musicDirectory,
      "zeedle.light-theme": "false",
      "zeedle.show-spectrum": "false",
    },
  });

  await app.waitFor("text:一眼万年");
  await app.press("text:一眼万年");
  await app.press("text:一眼万年");
  await app.waitFor("text:一眼万年 - S.H.E");
  await app.wait(150);
  const before = (JSON.parse(Music.state()) as { position: number }).position;
  const progressBefore = app.texts().find((text) => text.includes(" / 04:29"));
  await app.dragAndHold("label:Playback progress", { x: 150, y: 0 });
  await app.wait(100);
  await app.waitFor("id:progress-thumb-time");
  expect(app.shows("id:progress-thumb-time")).toBe(true);
  const during = (JSON.parse(Music.state()) as { position: number }).position;
  const progressDuring = app.texts().find((text) => text.includes(" / 04:29"));
  expect(progressDuring !== progressBefore).toBe(true);
  expect(during < before + 5).toBe(true);
  await app.drop();
  await app.wait(150);
  const after = (JSON.parse(Music.state()) as { position: number }).position;
  expect(after > before + 5).toBe(true);
});

test("dragging the volume slider changes playback volume when the drag ends", async () => {
  const app = await openApp({
    width: 900,
    height: 510,
    platform: "windows",
    colorScheme: "dark",
    storage: {
      "zeedle.music-directory": musicDirectory,
      "zeedle.light-theme": "false",
      "zeedle.show-spectrum": "false",
    },
  });

  await app.waitFor("text:一眼万年");
  await app.hover("id:volume-control");
  await app.waitFor("label:Volume");
  await app.wait(150);
  const before = (JSON.parse(Music.state()) as { volume: number }).volume;
  await app.dragAndHold("label:Volume", { x: 0, y: 20 });
  await app.wait(150);
  const during = (JSON.parse(Music.state()) as { volume: number }).volume;
  expect(Math.abs(during - before) < 0.01).toBe(true);
  await app.drop();
  await app.waitUntil(() => {
    const volume = (JSON.parse(Music.state()) as { volume: number }).volume;
    return Math.abs(volume - before) > 0.1;
  });
});

test("mounted settings restyle when the system appearance changes", async () => {
  const app = await openApp({
    width: 900,
    height: 510,
    platform: "windows",
    colorScheme: "dark",
  });

  await app.wait(100);
  expect(savedConfig().follow_system_theme).toBe(true);
  await app.press("id:nav-3");
  await app.wait(250);
  const darkPlayback = app.spanStyle("text:Playback").color;
  await app.setColorScheme("light");
  const lightPlayback = app.spanStyle("text:Playback").color;
  expect(lightPlayback === darkPlayback).toBe(false);
  await app.setColorScheme("dark");
  expect(app.spanStyle("text:Playback").color).toBe(darkPlayback);
});

test("turning off system-follow pins the current appearance", async () => {
  const app = await openApp({
    width: 900,
    height: 510,
    platform: "windows",
    colorScheme: "dark",
    storage: { "zeedle.light-theme": "false" },
  });

  await app.wait(100);
  await app.press("id:nav-3");
  await app.wait(250);
  await app.press("text:Follow system theme");
  await app.setColorScheme("light");
  const lightText = app.spanStyle("text:Music directory").color;
  await app.press("text:Follow system theme");
  await app.wait(300);
  expect(savedConfig().follow_system_theme).toBe(false);
  expect(savedConfig().light_ui).toBe(true);
  const pinnedText = app.spanStyle("text:Music directory").color;
  await app.setColorScheme("dark");
  await app.wait(100);
  expect(pinnedText).toBe(lightText);
  expect(app.spanStyle("text:Music directory").color).toBe(pinnedText);
});
