import { expect, test } from "nsh/test";
import { selectNextSong, selectPreviousSong } from "./playback";
import type { SongInfo } from "./types";

const songs = ["a", "b", "c"].map((songPath, index) => ({
  id: index,
  songName: songPath,
  singer: "artist",
  duration: "1:00",
  durationSecs: 60,
  songPath,
})) satisfies SongInfo[];

test("ordered navigation follows playlist order and wraps at either end", () => {
  expect(selectNextSong(songs, "c", "inOrder", [], -1)?.songPath).toBe("a");
  expect(selectPreviousSong(songs, "a", "inOrder", [], -1)?.songPath).toBe("c");
  expect(selectPreviousSong(songs, null, "inOrder", [], -1)?.songPath).toBe("c");
  expect(selectNextSong(songs, null, "inOrder", [], -1)?.songPath).toBe("a");
});

test("repeat next keeps the current song while previous remains navigable", () => {
  expect(selectNextSong(songs, "b", "recursive", ["a", "b", "c"], 0)?.songPath).toBe("b");
  expect(selectPreviousSong(songs, "b", "recursive", [], -1)?.songPath).toBe("a");
});

test("random navigation avoids the current song and follows visited history", () => {
  expect(selectNextSong(songs, "b", "random", [], -1, 0)?.songPath).toBe("a");
  expect(selectNextSong(songs, "b", "random", ["a", "b", "c"], 1)?.songPath).toBe("c");
  expect(selectPreviousSong(songs, "c", "random", ["a", "b", "c"], 2)?.songPath).toBe("b");
  expect(selectPreviousSong(songs, "c", "random", [], -1)?.songPath).toBe("b");
});

test("navigation safely handles an empty library and a one-song shuffle", () => {
  expect(selectNextSong([], null, "inOrder", [], -1)).toBe(null);
  expect(selectPreviousSong([], null, "random", [], -1)).toBe(null);
  expect(selectNextSong(songs.slice(0, 1), "a", "random", [], -1)?.songPath).toBe("a");
});
