import ABCSongs from "../src/js/songs";
import ABCPlayer from "../src/js/player";

const bundledTunes = {
  abcFiles: ["./alpha.abc", "./beta.abc", "./gamma.abc"],
  abcSongs: ["X:1\nT:Alpha\nK:C\n|C|", "X:2\nT:Beta\nK:G\n|D|", "X:3\nT:Gamma\nK:G\n|E|"],
};
const abc = (title, key = "C") => `X:1\nT:${title}\nK:${key}\n|C|`;

class FakeABCSong {
  constructor(args) { Object.assign(this, args); }
}

//one storage for all the lists made with the same `disk`, like localStorage that is there for the next visit
function makeStorage(disk) {
  return class FakeStorage {
    constructor({ namespace }) { this.namespace = namespace; }
    get() { return disk[this.namespace]; }
    set(value) { disk[this.namespace] = JSON.parse(JSON.stringify(value)); }
  };
}

function make(disk = {}) {
  const songs = new ABCSongs({ ioc: { ABCSong: FakeABCSong, Storage: makeStorage(disk) }, bundledTunes });
  const player = { domBinding: {}, currentTuneIndex: 0, reloadSongSelector: jest.fn(), changeSong: jest.fn() };
  songs.load({ playerInstance: player });
  return { songs, player, disk };
}

describe("deleting a song that comes with the app", () => {
  test("hides it, and keeps its filename as deleted", () => {
    const { songs, disk } = make();
    const result = songs.deleteSong({ songIndex: 1 });
    expect(result.deleted).toBe(true);
    expect(songs.getVisibleIndexes()).toEqual([0, 2]);
    expect(songs.getAvailableCount()).toBe(2);
    expect(disk.deletedSongs).toEqual(["./beta.abc"]);
    expect(songs.getDeletedCount()).toBe(1);
  });

  test("is still hidden when the page is loaded again, and the others keep their places", () => {
    const { disk } = make();
    const first = make(disk);
    first.songs.deleteSong({ songIndex: 0 });
    const { songs } = make(disk);
    expect(songs.getVisibleIndexes()).toEqual([1, 2]);
    expect(songs.getTitle({ songIndex: 2 })).toBe("Gamma");
  });

  test("is brought back by undo, and by restoring them all", () => {
    const { songs, disk } = make();
    const { record } = songs.deleteSong({ songIndex: 1 });
    expect(songs.restoreSong(record)).toBe(true);
    expect(songs.getVisibleIndexes()).toEqual([0, 1, 2]);
    expect(disk.deletedSongs).toEqual([]);
    songs.deleteSong({ songIndex: 0 });
    songs.deleteSong({ songIndex: 2 });
    expect(songs.restoreDeleted()).toBe(2);
    expect(songs.getVisibleIndexes()).toEqual([0, 1, 2]);
    expect(disk.deletedSongs).toEqual([]);
  });

  test("a deleted file that is no longer in the app is ignored", () => {
    const { songs } = make({ deletedSongs: ["./gone.abc", 7] });
    expect(songs.getVisibleIndexes()).toEqual([0, 1, 2]);
    expect(songs.getDeletedCount()).toBe(0);
  });
});

describe("deleting a song that was added", () => {
  function withAdded() {
    const ctx = make();
    ctx.songs.addSong({ filename: "kesh.abc", song: abc("The Kesh", "Em") });
    return ctx;
  }

  test("takes it out of what is stored, so it is gone for good", () => {
    const { songs, disk } = withAdded();
    expect(disk.abcSongs.map((s) => s.filename)).toEqual(["kesh.abc"]);
    expect(songs.deleteSong({ songIndex: 3 }).deleted).toBe(true);
    expect(disk.abcSongs).toEqual([]);
    expect(disk.deletedSongs).toBeUndefined();
    expect(songs.getVisibleIndexes()).toEqual([0, 1, 2]);
    expect(make(disk).songs.getVisibleIndexes()).toEqual([0, 1, 2]);
  });

  test("lets the same file be added again, and undo puts it back where it was", () => {
    const { songs, disk } = withAdded();
    const { record } = songs.deleteSong({ songIndex: 3 });
    const again = songs.addSong({ filename: "kesh.abc", song: abc("The Kesh", "Em") });
    expect(again.index).toBe(4);
    expect(songs.getVisibleIndexes()).toEqual([0, 1, 2, 4]);
    songs.deleteSong({ songIndex: 4 });
    expect(songs.restoreSong(record)).toBe(true);
    expect(songs.getVisibleIndexes()).toEqual([0, 1, 2, 3]);
    expect(disk.abcSongs.map((s) => s.filename)).toEqual(["kesh.abc"]);
  });

  test("a favorite is not one any more, and is again after undo", () => {
    const { songs } = withAdded();
    songs.toggleFavorite({ songIndex: 3 });
    const { record } = songs.deleteSong({ songIndex: 3 });
    expect(songs.favorites.has("kesh.abc")).toBe(false);
    songs.restoreSong(record);
    expect(songs.isFavorite({ songIndex: 3 })).toBe(true);
  });
});

describe("with songs deleted", () => {
  test("they are not in the steps from song to song", () => {
    const { songs } = make();
    songs.deleteSong({ songIndex: 1 });
    expect(songs.getAdjacentIndex({ from: 0, step: 1 })).toBe(2);
    expect(songs.getAdjacentIndex({ from: 2, step: -1 })).toBe(0);
    expect(songs.getAdjacentIndex({ from: 1, step: 1 })).toBe(2);
  });

  test("their keys are not offered to filter by, and the filter does not show them", () => {
    const { songs } = make();
    songs.deleteSong({ songIndex: 0 });
    expect(songs.getKeys()).toEqual(["G major"]);
    songs.setFilter({ text: "alpha" });
    expect(songs.getVisibleIndexes()).toEqual([]);
  });

  test("the last song is not deleted", () => {
    const { songs } = make();
    songs.deleteSong({ songIndex: 0 });
    songs.deleteSong({ songIndex: 1 });
    expect(songs.deleteSong({ songIndex: 2 })).toEqual({ deleted: false, reason: "last" });
    expect(songs.getVisibleIndexes()).toEqual([2]);
  });

  test("a song that is deleted already, or is not there, is not deleted", () => {
    const { songs } = make();
    songs.deleteSong({ songIndex: 0 });
    expect(songs.deleteSong({ songIndex: 0 }).deleted).toBe(false);
    expect(songs.deleteSong({ songIndex: 9 }).deleted).toBe(false);
  });

  test("a storage that cannot be written still hides the song for this visit", () => {
    const { songs } = make();
    songs.deletedStorage.set = () => { throw new Error("QuotaExceededError"); };
    const result = songs.deleteSong({ songIndex: 1 });
    expect(result.deleted).toBe(true);
    expect(result.record.saved).toBe(false);
    expect(songs.getVisibleIndexes()).toEqual([0, 2]);
  });
});

describe("the player deleting the song that is playing", () => {
  function status() {
    return {
      textContent: "",
      child: null,
      append(el) { this.child = el; },
      contains(el) { return this.child === el; },
    };
  }

  function makePlayer(songs, current) {
    const importStatus = status();
    return {
      songs,
      currentTuneIndex: current,
      domBinding: { importStatus },
      changeSong: jest.fn(),
      setImportStatus: jest.fn(),
      songFilterClear: jest.fn(),
      updateRestoreButton: jest.fn(),
    };
  }

  beforeEach(() => {
    jest.useFakeTimers();
    global.document = { createElement: () => ({ addEventListener(name, fn) { this.click = fn; } }) };
  });
  afterEach(() => {
    jest.useRealTimers();
    delete global.document;
  });

  test("goes on to the next song, and offers to take the deletion back", () => {
    const { songs } = make();
    const player = makePlayer(songs, 0);
    player.showUndoDelete = ABCPlayer.prototype.showUndoDelete;
    ABCPlayer.prototype.deleteSong.call(player);
    expect(player.currentTuneIndex).toBe(1);
    expect(player.changeSong).toHaveBeenCalledWith({ currentTuneIndex: 1 });
    expect(player.domBinding.importStatus.textContent).toContain("Deleted \u201CAlpha\u201D");
    player.domBinding.importStatus.child.click();
    expect(songs.getVisibleIndexes()).toEqual([0, 1, 2]);
    expect(player.changeSong).toHaveBeenLastCalledWith({ currentTuneIndex: 0 });
  });

  test("asks first, and deletes only when it is answered yes", () => {
    const { songs } = make();
    const player = makePlayer(songs, 0);
    player.deleteSong = jest.fn();
    const buttons = [];
    global.document = {
      createElement: () => {
        const el = { addEventListener(name, fn) { this.click = fn; }, append() {} };
        buttons.push(el);
        return el;
      },
    };
    player.domBinding.importStatus.append = (el) => { player.domBinding.importStatus.child = el; };
    player.domBinding.importStatus.querySelector = () => buttons.length;
    ABCPlayer.prototype.confirmDeleteSong.call(player);
    expect(player.domBinding.importStatus.textContent).toBe("Delete \u201CAlpha\u201D? ");
    expect(player.deleteSong).not.toHaveBeenCalled();
    expect(songs.getVisibleIndexes()).toEqual([0, 1, 2]);
    const [, confirm, cancel] = buttons; //the first is the row they are in
    expect(confirm.className).toBe("songConfirm");
    expect(cancel.className).toBe("songCancel");
    cancel.click();
    expect(player.domBinding.importStatus.textContent).toBe("");
    expect(player.deleteSong).not.toHaveBeenCalled();
    confirm.click();
    expect(player.deleteSong).toHaveBeenCalledTimes(1);
  });

  test("does not ask about the last song", () => {
    const { songs } = make();
    songs.deleteSong({ songIndex: 0 });
    songs.deleteSong({ songIndex: 1 });
    const player = makePlayer(songs, 2);
    ABCPlayer.prototype.confirmDeleteSong.call(player);
    expect(player.setImportStatus).toHaveBeenCalledWith("The last tune cannot be deleted.");
  });

  test("from the last song it goes round to the first", () => {
    const { songs } = make();
    const player = makePlayer(songs, 2);
    player.showUndoDelete = ABCPlayer.prototype.showUndoDelete;
    ABCPlayer.prototype.deleteSong.call(player);
    expect(player.currentTuneIndex).toBe(0);
  });

  test("puts a filter away when it shows no other song", () => {
    const { songs } = make();
    const player = makePlayer(songs, 0);
    player.showUndoDelete = ABCPlayer.prototype.showUndoDelete;
    songs.setFilter({ text: "alpha" });
    player.songFilterClear = jest.fn(() => songs.setFilter({ text: "" }));
    ABCPlayer.prototype.deleteSong.call(player);
    expect(player.songFilterClear).toHaveBeenCalled();
    expect(player.currentTuneIndex).toBe(1);
  });

  test("says so when it is the last song", () => {
    const { songs } = make();
    songs.deleteSong({ songIndex: 0 });
    songs.deleteSong({ songIndex: 1 });
    const player = makePlayer(songs, 2);
    ABCPlayer.prototype.deleteSong.call(player);
    expect(player.setImportStatus).toHaveBeenCalledWith("The last tune cannot be deleted.");
    expect(player.changeSong).not.toHaveBeenCalled();
  });

  test("the count is of the songs there are", () => {
    const { songs } = make();
    songs.deleteSong({ songIndex: 0 });
    const songFilterCount = { textContent: "" };
    const player = { songs, currentTuneIndex: 1, domBinding: { songFilterCount } };
    ABCPlayer.prototype.updateSongLibraryStatus.call(player, { visible: songs.getVisibleIndexes() });
    expect(songFilterCount.textContent).toBe("2 tunes");
    songs.setFilter({ text: "gamma" });
    ABCPlayer.prototype.updateSongLibraryStatus.call(player, { visible: songs.getVisibleIndexes() });
    expect(songFilterCount.textContent).toBe("1 of 2 tunes");
  });
});
