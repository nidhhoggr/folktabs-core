import _ from "lodash";

//Deleting songs.
//
//A song is known by its place in the song list (the url, the loaded songs and what is known of each for the filter
//all go by it), so a song that is deleted is not taken out of the list: it is hidden, and the places of the others
//stay what they were. What is kept for the next visit:
// - a song that was added (imported, created) is taken out of what is stored, so it is gone for good,
// - a song that comes with the app is in the repo and cannot be taken out of it, so its filename is stored as deleted,
//   and it is hidden again each time the page loads. They can be brought back (restoreDeleted).
const DELETED_NAMESPACE = "deletedSongs";
const CONFIRM_MS = 10000; //how long the question is asked
const UNDO_MS = 8000; //how long a deleted song can be taken back, with the button that is shown for it

//Adds the deleting to the song list (songs.js calls this once, after the class is made)
export function extendSongs(ABCSongs) {
  const songs = ABCSongs.prototype;
  if (songs.deleteSong) return;

  const originalLoad = songs.load;
  const originalMatchesFilter = songs.matchesFilter;

  songs.load = function load(args) {
    //the places of the songs that are deleted, and the filenames of the songs that come with the app that are
    this.hidden = new Set();
    this.deleted = new Set();
    //of the same kind as the storage of the added songs (the list is given its class only to make that one)
    this.deletedStorage = new this.storage.constructor({namespace: DELETED_NAMESPACE});
    const names = this.deletedStorage.get();
    if (Array.isArray(names)) names.filter(_.isString).forEach((name) => this.deleted.add(name));
    originalLoad.call(this, args);
    //once the added songs are in the list too, so that a filename is found wherever it is
    this.deleted.forEach((filename) => {
      const songIndex = this.abcFiles.indexOf(filename);
      if (songIndex >= 0) this.hidden.add(songIndex);
    });
    //the button that brings them back is there from the start, if the page is already bound
    args?.playerInstance?.updateRestoreButton?.();
  };

  //a deleted song is shown nowhere: not in the selector, not in the steps from song to song, not in the count
  songs.matchesFilter = function matchesFilter(args) {
    if (this.hidden?.has(args.songIndex)) return false;
    return originalMatchesFilter.call(this, args);
  };

  songs.isHidden = function isHidden({songIndex}) {
    return !!this.hidden?.has(songIndex);
  };

  //how many songs there are, not how many places there are in the list (the count that is shown)
  songs.getAvailableCount = function getAvailableCount() {
    return this.abcSongs.length - (this.hidden?.size || 0);
  };

  songs.getCount = function getCount() {
    return this.getAvailableCount();
  };

  songs.getKeys = function getKeys() {
    const keys = new Set();
    for (let songIndex = 0; songIndex < this.abcSongs.length; songIndex++) {
      const {key} = this.getMeta({songIndex});
      if (key && !this.isHidden({songIndex})) keys.add(key);
    }
    return [...keys].sort((a, b) => a.localeCompare(b));
  };

  songs.persistDeleted = function persistDeleted() {
    try {
      this.deletedStorage.set([...this.deleted]);
      return true;
    }
    catch (err) {
      return false;
    }
  };

  //Deletes a song. The last one that is left is kept (the player has no song to play without it).
  //Returns {deleted, reason, record}: the record is what restoreSong needs to bring the song back.
  songs.deleteSong = function deleteSong({songIndex}) {
    const filename = this.abcFiles[songIndex];
    if (!filename || this.isHidden({songIndex})) return {deleted: false, reason: "missing"};
    if (this.getAvailableCount() <= 1) return {deleted: false, reason: "last"};
    const runtime = this.isRuntimeSong({songIndex});
    const record = {
      songIndex,
      filename,
      song: this.abcSongs[songIndex],
      title: this.getTitle({songIndex}),
      runtime,
      favorite: this.favorites.has(filename),
    };
    if (runtime) {
      _.remove(this.runtimeSongs, (s) => s.filename === filename);
      //so that the same file can be added again
      delete this.filenameToIndexMap[filename];
      record.saved = this.persist();
    }
    else {
      this.deleted.add(filename);
      record.saved = this.persistDeleted();
    }
    this.hidden.add(songIndex);
    if (record.favorite) {
      this.favorites.delete(filename);
      this.persistFavorites();
    }
    this.playerInstance.reloadSongSelector({playerInstance: this.playerInstance, silent: true});
    return {deleted: true, record};
  };

  //Takes back a deletion, with the record that deleteSong returned
  songs.restoreSong = function restoreSong(record) {
    const {songIndex, filename, song, runtime} = record;
    if (!this.hidden.has(songIndex)) return false;
    if (runtime) {
      this.runtimeSongs.push({filename, song});
      this.filenameToIndexMap[filename] = songIndex;
      this.persist();
    }
    else {
      this.deleted.delete(filename);
      this.persistDeleted();
    }
    this.hidden.delete(songIndex);
    if (record.favorite) {
      this.favorites.add(filename);
      this.persistFavorites();
    }
    this.playerInstance.reloadSongSelector({playerInstance: this.playerInstance, silent: true});
    return true;
  };

  //How many songs that come with the app are deleted
  songs.getDeletedCount = function getDeletedCount() {
    return [...(this.deleted || [])].filter((filename) => this.abcFiles.includes(filename)).length;
  };

  //Brings back every song that comes with the app. Returns how many.
  songs.restoreDeleted = function restoreDeleted() {
    const count = this.getDeletedCount();
    this.deleted.forEach((filename) => {
      const songIndex = this.abcFiles.indexOf(filename);
      if (songIndex >= 0) this.hidden.delete(songIndex);
    });
    this.deleted.clear();
    this.persistDeleted();
    if (count) this.playerInstance.reloadSongSelector({playerInstance: this.playerInstance, silent: true});
    return count;
  };
}

//Adds the deleting to the player (player.js calls this once, after the class is made)
export function extendPlayer(ABCPlayer) {
  const player = ABCPlayer.prototype;
  if (player.deleteSong) return;
  const originalSetCurrentSong = player.setCurrentSongFromClientParam;

  //the song that is playing at the start is not one that is deleted (the url can have its place, and the first is one
  //that comes with the app)
  player.setCurrentSongFromClientParam = function setCurrentSongFromClientParam(...args) {
    const result = originalSetCurrentSong.apply(this, args);
    const songIndex = this.currentTuneIndex || 0;
    if (this.songs.isHidden({songIndex})) {
      this.currentTuneIndex = this.songs.getAdjacentIndex({from: songIndex, step: 1}) ?? 0;
    }
    return result;
  };

  //Deletes the song that is playing, and goes on to the next, with a button to take it back for a while
  //The icon asks first, in the status line, where the undo is shown after: nothing is deleted by one tap
  player.confirmDeleteSong = function confirmDeleteSong() {
    const status = this.domBinding.importStatus;
    const songIndex = this.currentTuneIndex || 0;
    if (this.songs.getAvailableCount() <= 1) {
      this.setImportStatus("The last tune cannot be deleted.");
      return;
    }
    if (!status) {
      this.deleteSong();
      return;
    }
    clearTimeout(this.undoDeleteTimer);
    status.textContent = `Delete \u201C${this.songs.getTitle({songIndex})}\u201D? `;
    //the buttons are on a row of their own, under the question
    const actions = document.createElement("div");
    actions.className = "songConfirmActions";
    status.append(actions);
    const makeButton = (className, text, onClick) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = className;
      button.textContent = text;
      button.addEventListener("click", onClick);
      actions.append(button);
      return button;
    };
    const clear = () => {
      clearTimeout(this.undoDeleteTimer);
      if (status.querySelector(".songConfirm")) status.textContent = "";
    };
    makeButton("songConfirm", "Delete", () => {
      clearTimeout(this.undoDeleteTimer);
      status.textContent = "";
      this.deleteSong();
    });
    makeButton("songCancel", "Cancel", clear);
    this.undoDeleteTimer = setTimeout(clear, CONFIRM_MS);
  };

  player.deleteSong = function deleteSong() {
    const songIndex = this.currentTuneIndex || 0;
    const result = this.songs.deleteSong({songIndex});
    if (!result.deleted) {
      this.setImportStatus(result.reason === "last" ? "The last tune cannot be deleted." : "This tune cannot be deleted.");
      return;
    }
    let next = this.songs.getAdjacentIndex({from: songIndex, step: 1});
    if (next === undefined) {
      //the filter shows nothing else: it is put away, to have a song to go on to
      this.songFilterClear();
      next = this.songs.getAdjacentIndex({from: songIndex, step: 1});
    }
    this.currentTuneIndex = next;
    this.changeSong({currentTuneIndex: next});
    this.showUndoDelete(result.record);
    this.updateRestoreButton();
  };

  player.showUndoDelete = function showUndoDelete(record) {
    const status = this.domBinding.importStatus;
    if (!status) return;
    clearTimeout(this.undoDeleteTimer);
    status.textContent = `Deleted \u201C${record.title}\u201D. `;
    const undo = document.createElement("button");
    undo.type = "button";
    undo.className = "songUndo";
    undo.textContent = "Undo";
    undo.addEventListener("click", () => {
      clearTimeout(this.undoDeleteTimer);
      status.textContent = "";
      if (this.songs.restoreSong(record)) {
        this.currentTuneIndex = record.songIndex;
        this.changeSong({currentTuneIndex: record.songIndex});
        this.updateRestoreButton();
      }
    });
    status.append(undo);
    this.undoDeleteTimer = setTimeout(() => {
      if (status.contains(undo)) status.textContent = "";
    }, UNDO_MS);
  };

  //the button that brings back the songs that come with the app, there while some are deleted
  player.updateRestoreButton = function updateRestoreButton() {
    const button = this.domBinding.songRestore;
    if (!button) return;
    const count = this.songs.getDeletedCount();
    button.hidden = count === 0;
    button.textContent = `Restore ${count} deleted tune${count === 1 ? "" : "s"}`;
  };

  //Called when the player is loaded: the icon, and the button that brings back what was deleted
  player.bindSongDelete = function bindSongDelete() {
    const {deleteSong, songRestore} = this.domBinding;
    deleteSong?.addEventListener("click", () => this.confirmDeleteSong());
    songRestore?.addEventListener("click", () => this.restoreDeletedSongs());
    this.updateRestoreButton();
  };

  player.restoreDeletedSongs = function restoreDeletedSongs() {
    clearTimeout(this.undoDeleteTimer);
    const count = this.songs.restoreDeleted();
    this.updateRestoreButton();
    this.setImportStatus(count ? `Brought back ${count} tune${count === 1 ? "" : "s"}.` : "");
  };
}
