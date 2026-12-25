import ABCSongs from "../src/js/songs";

const bundledTunes = {
  abcFiles: ["./alpha.abc", "./beta.abc"],
  abcSongs: ["X:1\nT:Alpha\nK:C\n|C|", "X:2\nT:Beta\nK:C\n|D|"],
};

const abc = (title) => `X:1\nT:${title}\nK:C\n|C|`;

class FakeABCSong {
  constructor(args) { Object.assign(this, args); }
}

// Storage in memory; the real one is localStorage.
function fakeStorage(initial) {
  class FakeStorage {
    constructor() { this.data = initial; }
    get() { return this.data; }
    set(value) {
      FakeStorage.sets.push(JSON.parse(JSON.stringify(value)));
      if (FakeStorage.failing) throw new Error("QuotaExceededError");
      this.data = value;
    }
  }
  FakeStorage.sets = [];
  return FakeStorage;
}

function make({ stored, failing = false } = {}) {
  const Storage = fakeStorage(stored);
  Storage.failing = failing;
  const songs = new ABCSongs({ ioc: { ABCSong: FakeABCSong, Storage }, bundledTunes });
  const player = {
    domBinding: {},
    currentTuneIndex: 0,
    reloadSongSelector: jest.fn(),
    changeSong: jest.fn(),
  };
  songs.playerInstance = player;
  return { songs, player, Storage };
}

describe("the bundled songs", () => {
  test("are the starting list", () => {
    const { songs } = make();
    expect(songs.getCount()).toBe(2);
    expect(songs.loadSong({ songIndex: 1 }).abc).toContain("T:Beta");
  });

  test("are not shared between instances", () => {
    const first = make().songs;
    first.addSong({ song: abc("Mine") });
    const second = make().songs;
    expect(first.getCount()).toBe(3);
    expect(second.getCount()).toBe(2);
  });

  test("a song's tempo, transposition and tuning default when unset", () => {
    const song = make().songs.loadSong({ songIndex: 0 });
    expect([song.tempo, song.transposition, song.tuning]).toEqual([80, 0, 0]);
  });
});

describe("load", () => {
  const stored = [
    { filename: "one-2", song: abc("One") },
    { filename: "two-3", song: abc("Two") },
  ];

  test("brings back the stored songs after the bundled ones", () => {
    const { songs, player } = make({ stored });
    songs.load({ playerInstance: player });
    expect(songs.getCount()).toBe(4);
    expect(songs.abcFiles.slice(2)).toEqual(["one-2", "two-3"]);
    expect(songs.loadSong({ songIndex: 3 }).abc).toContain("T:Two");
    expect(songs.isRuntimeSong({ songIndex: 2 })).toBe(true);
  });

  test("does not write storage back, so it cannot be cut short part way", () => {
    const { songs, player, Storage } = make({ stored });
    songs.load({ playerInstance: player });
    expect(Storage.sets).toEqual([]);
  });

  test("does not rebuild the song selector for each song", () => {
    const { songs, player } = make({ stored });
    songs.load({ playerInstance: player });
    expect(player.reloadSongSelector).not.toHaveBeenCalled();
  });

  test("a stored name added again is the same song", () => {
    const { songs, player } = make({ stored });
    songs.load({ playerInstance: player });
    expect(songs.addSong({ filename: "one-2", song: abc("One") }).index).toBe(2);
    expect(songs.getCount()).toBe(4);
  });

  test.each([
    ["nothing stored", undefined],
    ["a string", "garbage"],
    ["an object", { filename: "x", song: "y" }],
    ["null", null],
  ])("copes with %s in storage", (_label, value) => {
    const { songs, player } = make({ stored: value });
    expect(() => songs.load({ playerInstance: player })).not.toThrow();
    expect(songs.getCount()).toBe(2);
  });

  test("skips stored entries that are not songs", () => {
    const { songs, player } = make({
      stored: [null, {}, { filename: "x" }, { filename: "y", song: 5 }, { filename: "ok-2", song: abc("Ok") }],
    });
    songs.load({ playerInstance: player });
    expect(songs.getCount()).toBe(3);
    expect(songs.abcFiles[2]).toBe("ok-2");
  });
});

describe("addSong", () => {
  test("adds the song after the existing ones and stores all runtime songs", () => {
    const { songs, Storage } = make();
    const { index, loaded } = songs.addSong({ song: abc("First") });
    expect(index).toBe(2);
    expect(loaded.abc).toContain("T:First");
    songs.addSong({ song: abc("Second") });
    expect(Storage.sets[1]).toEqual([
      { filename: "first-2", song: abc("First") },
      { filename: "second-3", song: abc("Second") },
    ]);
  });

  test("rebuilds the song selector", () => {
    const { songs, player } = make();
    songs.addSong({ song: abc("First") });
    expect(player.reloadSongSelector).toHaveBeenCalledTimes(1);
  });

  test("uses the given filename, and the same filename is the same song", () => {
    const { songs, Storage } = make();
    const first = songs.addSong({ filename: "from-url", song: abc("A") });
    const again = songs.addSong({ filename: "from-url", song: abc("A") });
    expect(again.index).toBe(first.index);
    expect(songs.getCount()).toBe(3);
    expect(Storage.sets).toHaveLength(1);
  });

  test("changeSong switches to the song, new or existing", () => {
    const { songs, player } = make();
    songs.addSong({ filename: "x", song: abc("A"), changeSong: true });
    expect(player.changeSong).toHaveBeenLastCalledWith({ currentTuneIndex: 2 });
    songs.addSong({ filename: "x", song: abc("A"), changeSong: true });
    expect(player.changeSong).toHaveBeenCalledTimes(2);
    expect(player.currentTuneIndex).toBe(2);
  });

  test("a filename that is also an Object property is still a new song", () => {
    const { songs } = make();
    const { index } = songs.addSong({ filename: "constructor", song: abc("Odd") });
    expect(index).toBe(2);
    expect(songs.loadSong({ songIndex: index }).abc).toContain("T:Odd");
    expect(songs.addSong({ filename: "toString", song: abc("Odd2") }).index).toBe(3);
  });

  test("still works when storage cannot be written", () => {
    const { songs } = make({ failing: true });
    let result;
    expect(() => { result = songs.addSong({ song: abc("Kept") }); }).not.toThrow();
    expect(songs.loadSong({ songIndex: result.index }).abc).toContain("T:Kept");
  });
});

describe("editSong", () => {
  function withRuntimeSong() {
    const ctx = make();
    ctx.songs.addSong({ song: abc("Mine") });//index 2, "mine-2"
    ctx.Storage.sets.length = 0;
    ctx.player.reloadSongSelector.mockClear();
    return ctx;
  }

  test("replaces the song's text in place", () => {
    const { songs, Storage } = withRuntimeSong();
    const { index, loaded } = songs.editSong({ songIndex: 2, song: abc("Mine Edited") });
    expect(index).toBe(2);
    expect(songs.getCount()).toBe(3);
    expect(loaded.abc).toContain("T:Mine Edited");
    expect(songs.loadSong({ songIndex: 2 }).abc).toContain("T:Mine Edited");
    expect(Storage.sets).toEqual([[{ filename: "mine_edited-2", song: abc("Mine Edited") }]]);
  });

  test("rebuilds the song selector", () => {
    const { songs, player } = withRuntimeSong();
    songs.editSong({ songIndex: 2, song: abc("Mine Edited") });
    expect(player.reloadSongSelector).toHaveBeenCalledTimes(1);
  });

  test("the song is still a runtime song afterwards, under its new name", () => {
    const { songs } = withRuntimeSong();
    songs.editSong({ songIndex: 2, song: abc("Mine Edited") });
    expect(songs.abcFiles[2]).toBe("mine_edited-2");
    expect(songs.isRuntimeSong({ songIndex: 2 })).toBe(true);
    expect(songs.getFromRuntime({ songIndex: 2 }).song).toBe(abc("Mine Edited"));
  });

  test("a second edit edits again instead of adding a duplicate", () => {
    const { songs, Storage } = withRuntimeSong();
    songs.editSong({ songIndex: 2, song: abc("Mine Edited") });
    songs.editSong({ songIndex: 2, song: abc("Mine Edited Again") });
    expect(songs.getCount()).toBe(3);
    expect(songs.runtimeSongs).toEqual([{ filename: "mine_edited_again-2", song: abc("Mine Edited Again") }]);
    expect(Storage.sets[Storage.sets.length - 1]).toHaveLength(1);
  });

  test("the old name no longer finds the song, the new one does", () => {
    const { songs } = withRuntimeSong();
    songs.editSong({ songIndex: 2, song: abc("Mine Edited") });
    expect(songs.filenameToIndexMap["mine-2"]).toBeUndefined();
    expect(songs.addSong({ filename: "mine_edited-2", song: abc("x") }).index).toBe(2);
  });

  test("editing a bundled song adds an edited copy and leaves the original", () => {
    const { songs } = make();
    const { index } = songs.editSong({ songIndex: 0, song: abc("Alpha Edited") });
    expect(index).toBe(2);
    expect(songs.loadSong({ songIndex: 0 }).abc).toContain("T:Alpha");
    expect(songs.loadSong({ songIndex: 0 }).abc).not.toContain("Edited");
  });

  test("changeSong switches to the edited song", () => {
    const { songs, player } = withRuntimeSong();
    songs.editSong({ songIndex: 2, song: abc("Mine Edited"), changeSong: true });
    expect(player.changeSong).toHaveBeenLastCalledWith({ currentTuneIndex: 2 });
  });

  test("edits the first runtime song when it is not the only one", () => {
    const { songs } = withRuntimeSong();
    songs.addSong({ song: abc("Other") });//index 3
    songs.editSong({ songIndex: 2, song: abc("Mine Edited") });
    expect(songs.runtimeSongs.map((s) => s.filename)).toEqual(["mine_edited-2", "other-3"]);
  });
});

describe("isRuntimeSong", () => {
  test("is false for a bundled song, including the one at index 0", () => {
    const { songs } = make();
    expect(songs.isRuntimeSong({ songIndex: 0 })).toBe(false);
    expect(songs.isRuntimeSong({ songIndex: 1 })).toBe(false);
  });

  test("is true for an added song, by index or by filename", () => {
    const { songs } = make();
    songs.addSong({ filename: "mine", song: abc("Mine") });
    expect(songs.isRuntimeSong({ songIndex: 2 })).toBe(true);
    expect(songs.isRuntimeSong({ filename: "mine" })).toBe(true);
    expect(songs.isRuntimeSong({ filename: "other" })).toBe(false);
  });
});

describe("loadSong", () => {
  test("gives the song the tunings of the player's instrument", () => {
    const { songs, player } = make();
    player.instrument = { possibleTunings: ["Solo", "Duo"] };
    expect(songs.loadSong({ songIndex: 0 }).possibleTunings).toEqual(["Solo", "Duo"]);
  });
});

// A song list with a few songs in different keys, to filter
function filterable({ favorites } = {}) {
  const ctx = make();
  const tune = (title, key) => `X:1\nT:${title}\nK:${key}\n|C|`;
  //the two bundled songs (Alpha, Beta) are in C
  ctx.songs.registerSong({ filename: "kesh.abc", song: tune("The Kesh", "G") });
  ctx.songs.registerSong({ filename: "wind.abc", song: tune("The Wind That Shakes", "Ador") });
  ctx.songs.registerSong({ filename: "drowsy.abc", song: tune("Drowsy Maggie", "Em") });
  ctx.songs.registerSong({ filename: "tam.abc", song: tune("Tam Lin", "Em") });
  if (favorites) favorites.forEach((songIndex) => ctx.songs.toggleFavorite({ songIndex }));
  return ctx;
}

describe("the filter", () => {
  test("shows every song when nothing is asked", () => {
    const { songs } = filterable();
    expect(songs.isFiltering()).toBe(false);
    expect(songs.getVisibleIndexes()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  test("by name finds the songs that have all of the words, and keeps their places in the whole list", () => {
    const { songs } = filterable();
    songs.setFilter({ text: "the" });
    expect(songs.getVisibleIndexes()).toEqual([2, 3]);
    songs.setFilter({ text: "wind shakes" });
    expect(songs.getVisibleIndexes()).toEqual([3]);
    expect(songs.isFiltering()).toBe(true);
  });

  test("by key matches the key however it is written", () => {
    const { songs } = filterable();
    songs.setFilter({ key: "E minor" });
    expect(songs.getVisibleIndexes()).toEqual([4, 5]);
    songs.setFilter({ key: "A dorian" });
    expect(songs.getVisibleIndexes()).toEqual([3]);
  });

  test("by name and key together needs both", () => {
    const { songs } = filterable();
    songs.setFilter({ key: "E minor", text: "tam" });
    expect(songs.getVisibleIndexes()).toEqual([5]);
  });

  test("by favorites shows only those", () => {
    const { songs } = filterable({ favorites: [1, 4] });
    songs.setFilter({ favoritesOnly: true });
    expect(songs.getVisibleIndexes()).toEqual([1, 4]);
  });

  test("the position of a song in the list that is shown", () => {
    const { songs } = filterable();
    songs.setFilter({ key: "E minor" });
    expect(songs.getVisiblePosition(5)).toBe(1);
    expect(songs.getVisiblePosition(0)).toBe(-1);
  });

  test("the dropdown has the songs that are shown, valued by their place in the whole list", () => {
    const { songs, player } = filterable();
    const options = [];
    const selector = { options: [], add: (opt) => options.push(opt) };
    player.domBinding.currentSong = selector;
    global.document = { createElement: () => ({}) };
    songs.setFilter({ key: "E minor" });
    songs.loadPlayerDropdown({ playerInstance: player });
    expect(options.map((o) => [o.value, o.text])).toEqual([[4, "Drowsy Maggie"], [5, "Tam Lin"]]);
  });

  test("the keys are those of all the songs, whatever is filtered", () => {
    const { songs } = filterable();
    songs.setFilter({ text: "tam" });
    expect(songs.getKeys()).toEqual(["A dorian", "C major", "E minor", "G major"]);
  });

  test("an edit that changes a key is seen by the filter", () => {
    const { songs, player } = filterable();
    songs.editSong({ songIndex: 5, song: "X:1\nT:Tam Lin\nK:D\n|D|" });
    songs.setFilter({ key: "D major" });
    expect(songs.getVisibleIndexes()).toEqual([5]);
    expect(player.reloadSongSelector).toHaveBeenCalled();
  });
});

describe("stepping through the songs", () => {
  test("goes to the next and the previous, wrapping round at the ends", () => {
    const { songs } = filterable();
    expect(songs.getAdjacentIndex({ from: 0, step: 1 })).toBe(1);
    expect(songs.getAdjacentIndex({ from: 5, step: 1 })).toBe(0);
    expect(songs.getAdjacentIndex({ from: 0, step: -1 })).toBe(5);
    expect(songs.getAdjacentIndex({ from: 3, step: -1 })).toBe(2);
  });

  test("stays among the songs that are shown", () => {
    const { songs } = filterable();
    songs.setFilter({ key: "E minor" });
    expect(songs.getAdjacentIndex({ from: 4, step: 1 })).toBe(5);
    expect(songs.getAdjacentIndex({ from: 5, step: 1 })).toBe(4);
    expect(songs.getAdjacentIndex({ from: 4, step: -1 })).toBe(5);
  });

  test("from a song that is hidden goes to the nearest shown, in the direction of the step", () => {
    const { songs } = filterable();
    songs.setFilter({ key: "E minor" });
    expect(songs.getAdjacentIndex({ from: 2, step: 1 })).toBe(4);
    expect(songs.getAdjacentIndex({ from: 2, step: -1 })).toBe(5);
    expect(songs.getAdjacentIndex({ from: 0, step: 1 })).toBe(4);
  });

  test("has nowhere to go when no song is shown", () => {
    const { songs } = filterable();
    songs.setFilter({ text: "nothing like this" });
    expect(songs.getAdjacentIndex({ from: 0, step: 1 })).toBeUndefined();
  });
});

describe("favorites", () => {
  test("are toggled by song, and kept", () => {
    const { songs, Storage } = filterable();
    expect(songs.toggleFavorite({ songIndex: 2 })).toBe(true);
    expect(songs.isFavorite({ songIndex: 2 })).toBe(true);
    expect(songs.toggleFavorite({ songIndex: 2 })).toBe(false);
    expect(songs.isFavorite({ songIndex: 2 })).toBe(false);
    expect(Storage.sets[Storage.sets.length - 1]).toEqual([]);
    songs.toggleFavorite({ songIndex: 2 });
    expect(Storage.sets[Storage.sets.length - 1]).toEqual(["kesh.abc"]);
  });

  test("come back by filename when the songs are loaded, and the songs list is not mistaken for them", () => {
    const stored = ["./beta.abc", "kesh.abc", 7, { filename: "x" }];
    const { songs, player } = make({ stored });
    songs.load({ playerInstance: player });
    expect([...songs.favorites]).toEqual(["./beta.abc", "kesh.abc"]);
    expect(songs.isFavorite({ songIndex: 1 })).toBe(true);
    expect(songs.isFavorite({ songIndex: 0 })).toBe(false);
  });

  test("are still saved for the session when they cannot be kept", () => {
    const { songs, Storage } = filterable();
    Storage.failing = true;
    expect(() => songs.toggleFavorite({ songIndex: 0 })).not.toThrow();
    expect(songs.isFavorite({ songIndex: 0 })).toBe(true);
  });

  test("a favorite song that is edited is still a favorite", () => {
    const { songs } = filterable();
    songs.toggleFavorite({ songIndex: 5 });
    songs.editSong({ songIndex: 5, song: "X:1\nT:Tam Lin Again\nK:Em\n|E|" });
    expect(songs.isFavorite({ songIndex: 5 })).toBe(true);
    expect(songs.favorites.has("tam.abc")).toBe(false);
  });
});

describe("addSongs", () => {
  const imported = (n) => ({ filename: `dir/${n}.abc`, song: abc(`Imported ${n}`) });

  test("adds the songs, saves once and rebuilds the selector once, without changing the song", () => {
    const { songs, player, Storage } = make();
    const result = songs.addSongs({ songs: [imported(1), imported(2), imported(3)] });
    expect(result).toEqual({ added: 3, duplicates: 0, saved: true, firstIndex: 2 });
    expect(songs.getCount()).toBe(5);
    expect(Storage.sets).toHaveLength(1);
    expect(Storage.sets[0]).toHaveLength(3);
    expect(player.reloadSongSelector).toHaveBeenCalledTimes(1);
    expect(player.reloadSongSelector).toHaveBeenCalledWith({ playerInstance: player, silent: true });
    expect(player.changeSong).not.toHaveBeenCalled();
  });

  test("does not add a song that is already there, as when the same folder is imported again", () => {
    const { songs, player, Storage } = make();
    songs.addSongs({ songs: [imported(1), imported(2)] });
    player.reloadSongSelector.mockClear();
    const result = songs.addSongs({ songs: [imported(2), imported(3)] });
    expect(result).toMatchObject({ added: 1, duplicates: 1, firstIndex: 4 });
    expect(songs.getCount()).toBe(5);
    const again = songs.addSongs({ songs: [imported(1), imported(2), imported(3)] });
    expect(again).toMatchObject({ added: 0, duplicates: 3, saved: true });
    expect(player.reloadSongSelector).toHaveBeenCalledTimes(1);
    expect(Storage.sets).toHaveLength(2);
  });

  test("goes to the first song added when asked", () => {
    const { songs, player } = make();
    songs.addSongs({ songs: [imported(1)], changeSong: true });
    expect(player.currentTuneIndex).toBe(2);
    expect(player.changeSong).toHaveBeenCalledWith({ currentTuneIndex: 2 });
  });

  test("says when the songs could not be kept, and still has them", () => {
    const { songs } = make({ failing: true });
    const result = songs.addSongs({ songs: [imported(1)] });
    expect(result.saved).toBe(false);
    expect(songs.getCount()).toBe(3);
  });
});
