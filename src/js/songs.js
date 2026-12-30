import _ from "lodash";
import utils from "./utils";
import { getKey, getSearchText, matchesText } from "./song-filter";
import { extendSongs } from "./song-delete";

const {
  debug,
  debugErr,
  getInfoField,
  isNumber,
} = utils({from: "songs"});

export const tempo = 80;
export const transposition = 0;
export const tuning = 0;

//bundledTunes: the songs that come with the app, as {abcFiles, abcSongs} (see bundled-tunes.js)
//What the player calls the songs that are not in a folder of the abc folder, and the songs added while it runs
export const GENERAL_SONGS_LABEL = "General Songs";
export const ADDED_SONGS_LABEL = "My Songs";

//The name of a folder as the player shows it: "Chanter_Exercises" is "Chanter Exercises", "Exercises/Scales" is "Exercises / Scales"
export const categoryLabel = (folder) => String(folder).split("/").map((part) => part.replace(/_/g, " ")).join(" / ");

function ABCSongs({ioc, bundledTunes}) {
  this.ABCSong = ioc.ABCSong;
  //copies: runtime songs are added to these, and instances must not share them
  this.abcFiles = [...bundledTunes.abcFiles];
  this.abcSongs = [...bundledTunes.abcSongs];
  //the folder of each bundled song ("" for the general songs), in the same order; the songs added later are after these
  this.abcCategories = bundledTunes.abcFiles.map((file, i) => bundledTunes.abcCategories?.[i] || "");
  //will store songs loaded (abc -> ABCSong) by thier index
  this.loaded = [];
  //stores an array of songs that were added at runtime
  this.runtimeSongs = [];
  //maps a filename to its index, for preventing duplicately added songs. No prototype, so a
  //filename like "constructor" is not found on it.
  this.filenameToIndexMap = Object.create(null);
  //must provide set and get methods
  this.storage = new ioc.Storage({namespace: "abcSongs"});
  //the favorites are kept by filename (an index changes when songs are added)
  this.favoritesStorage = new ioc.Storage({namespace: "favorites"});
  this.favorites = new Set();
  //what the song list is filtered by (see song-filter.js), and what is known of each song for that
  this.filter = {text: "", key: "", favoritesOnly: false};
  this.meta = [];
}

//Brings back the songs added in earlier sessions. They are only registered here: they are
//already in storage (so storage is not rewritten, which a failure part way through would
//truncate), and the song selector is built once afterwards by the player.
ABCSongs.prototype.load = function load({playerInstance}) {
  this.playerInstance = playerInstance;
  const favorites = this.favoritesStorage.get();
  if (Array.isArray(favorites)) {
    favorites.filter(_.isString).forEach((filename) => this.favorites.add(filename));
  }
  const stored = this.storage.get();
  if (!Array.isArray(stored)) return;
  stored.forEach((entry) => {
    const {filename, song} = entry || {};
    if (!_.isString(song)) return;
    debug(`Loading ${filename} from storage`);
    this.registerSong({filename, song});
  });
};

export default ABCSongs;

ABCSongs.prototype.loadSong = function({songIndex}) {
  let song;
  if (this.loaded[songIndex]) {
    song = this.loaded[songIndex];
  }
  else if (this.abcSongs[songIndex]) {
    song = new this.ABCSong({
      abc: this.abcSongs[songIndex],
      playerInstance: this.playerInstance,
      possibleTunings: this.playerInstance?.instrument?.possibleTunings,
    });
    if (song) {
      this.loaded[songIndex] = song;
      debug(`Loading new song at ${songIndex}`, this.loaded);
    }
  }
  if (song) {
    song.tempo ??= tempo;
    song.transposition ??= transposition;
    song.tuning ??= tuning;
    return song;
  }
};

//Adds a runtime song to the list and returns its index. A filename that was added before is the
//same song, and returns the index it already has (isNew: false).
ABCSongs.prototype.registerSong = function({filename, song}) {
  if (filename && filename in this.filenameToIndexMap) {
    return {index: this.filenameToIndexMap[filename], isNew: false};
  }
  const index = this.abcSongs.push(song) - 1;
  if (!filename) filename = `${_.snakeCase(getInfoField(song, "T"))}-${index}`;
  this.abcFiles[index] = filename;
  this.filenameToIndexMap[filename] = index;
  this.runtimeSongs.push({filename, song});
  return {index, isNew: true};
};

//Saving is best effort (a full or disabled localStorage throws): the songs still work for this session.
//Returns whether the songs were saved.
ABCSongs.prototype.persist = function persist() {
  try {
    this.storage.set(this.runtimeSongs);
    return true;
  }
  catch (err) {
    debugErr("Could not store the added songs", err);
    return false;
  }
};

ABCSongs.prototype.addSong = function({filename, song, changeSong}) {
  const {index, isNew} = this.registerSong({filename, song});
  const loaded = this.loadSong({songIndex: index});
  if (isNew) {
    this.persist();
    //rebuilds the selector from the song list, so it includes this song
    this.playerInstance.reloadSongSelector({playerInstance: this.playerInstance});
  }
  if (changeSong) {
    this.playerInstance.currentTuneIndex = index;
    this.playerInstance.changeSong({currentTuneIndex: index});
  }
  return {
    index,
    loaded
  };
};

//Adds many songs at once (an imported folder): the list is saved and the selector is built once,
//not once per song. Songs that are already there (the same filename) are not added again.
ABCSongs.prototype.addSongs = function({songs, changeSong}) {
  let added = 0;
  let duplicates = 0;
  let firstIndex;
  songs.forEach(({filename, song}) => {
    const {index, isNew} = this.registerSong({filename, song});
    if (isNew) {
      added += 1;
      firstIndex ??= index;
    }
    else {
      duplicates += 1;
    }
  });
  let saved = true;
  if (added) {
    saved = this.persist();
    //silent: the song that is playing keeps playing
    this.playerInstance.reloadSongSelector({playerInstance: this.playerInstance, silent: true});
  }
  if (changeSong && firstIndex !== undefined) {
    this.playerInstance.currentTuneIndex = firstIndex;
    this.playerInstance.changeSong({currentTuneIndex: firstIndex});
  }
  return {added, duplicates, saved, firstIndex};
};

//Replaces the text of a runtime song. Anything else (a bundled song) cannot be changed, so
//the edit is added as a new song.
ABCSongs.prototype.editSong = function({songIndex, song, changeSong}) {
  const runtime = this.getFromRuntime({songIndex});
  const runtimeIndex = runtime ? _.findIndex(this.runtimeSongs, (s) => s.filename === runtime.filename) : -1;
  debug(runtime, songIndex, runtimeIndex);
  if (runtimeIndex < 0) {
    return this.addSong({song, changeSong});
  }
  const title = getInfoField(song, "T");
  const filename = `${_.snakeCase(title)}-${songIndex}`;
  this.runtimeSongs[runtimeIndex] = {
    filename,
    song
  };
  //the song keeps its index but gets a new name; every place that knows it by name must follow
  //(otherwise it is no longer found as a runtime song, and the next edit adds a duplicate)
  if (this.favorites.delete(runtime.filename)) {
    this.favorites.add(filename);
    this.persistFavorites();
  }
  delete this.filenameToIndexMap[runtime.filename];
  this.filenameToIndexMap[filename] = songIndex;
  this.abcFiles[songIndex] = filename;
  this.abcSongs[songIndex] = song;
  delete this.loaded[songIndex];
  delete this.meta[songIndex];
  this.persist();
  this.playerInstance.reloadSongSelector({playerInstance: this.playerInstance});
  if (changeSong) {
    this.playerInstance.currentTuneIndex = songIndex;
    this.playerInstance.changeSong({currentTuneIndex: songIndex});
  }
  return {
    index: songIndex,
    loaded: this.loadSong({songIndex})
  };
};

ABCSongs.prototype.getFromRuntime = function loadFromRuntime({songIndex}) {
  const filename = this.abcFiles[songIndex];
  if (filename) {
    const filtered = _.filter(this.runtimeSongs, (s) => s.filename === filename);
    if (filtered?.length === 1) {
      return filtered[0];
    }
  }
};

ABCSongs.prototype.isRuntimeSong = function({songIndex, filename}) {
  if (isNumber(songIndex)) {
    filename = this.abcFiles[songIndex];
  }
  const filtered = _.filter(this.runtimeSongs, (s) => s.filename === filename);
  return filtered?.length === 1;
};

ABCSongs.prototype.getCount = function() {
  return this.abcFiles.length;
};

ABCSongs.prototype.getTitle = function({songIndex}) {
  return getInfoField(this.abcSongs[songIndex], "T") || this.abcFiles[songIndex];
};

ABCSongs.prototype.isFavorite = function({songIndex}) {
  return this.favorites.has(this.abcFiles[songIndex]);
};

ABCSongs.prototype.persistFavorites = function() {
  try {
    this.favoritesStorage.set([...this.favorites]);
    return true;
  }
  catch (err) {
    debugErr("Could not store the favorites", err);
    return false;
  }
};

//Returns whether the song is a favorite now
ABCSongs.prototype.toggleFavorite = function({songIndex}) {
  const filename = this.abcFiles[songIndex];
  if (!filename) return false;
  if (this.favorites.has(filename)) this.favorites.delete(filename);
  else this.favorites.add(filename);
  this.persistFavorites();
  return this.favorites.has(filename);
};

ABCSongs.prototype.getMeta = function({songIndex}) {
  if (!this.meta[songIndex]) {
    const abc = this.abcSongs[songIndex];
    this.meta[songIndex] = {key: getKey(abc), searchText: getSearchText(abc, this.abcFiles[songIndex])};
  }
  return this.meta[songIndex];
};

ABCSongs.prototype.setFilter = function(filter) {
  this.filter = {...this.filter, ...filter};
};

ABCSongs.prototype.isFiltering = function() {
  const {text, key, favoritesOnly} = this.filter;
  return !!(text.trim() || key || favoritesOnly);
};

ABCSongs.prototype.matchesFilter = function({songIndex}) {
  const {text, key, favoritesOnly} = this.filter;
  if (favoritesOnly && !this.isFavorite({songIndex})) return false;
  const meta = this.getMeta({songIndex});
  if (key && meta.key !== key) return false;
  return matchesText(meta.searchText, text);
};

//Whether the bundled songs are in folders: the dropdown then shows each folder's songs under its name
ABCSongs.prototype.hasCategories = function hasCategories() {
  return this.abcCategories.some((category) => category !== "");
};

//The name the dropdown shows a song under: its folder, the general songs, or (for one added while the player runs) My Songs
ABCSongs.prototype.getCategory = function getCategory({songIndex}) {
  if (songIndex >= this.abcCategories.length) return ADDED_SONGS_LABEL;
  return this.abcCategories[songIndex] ? categoryLabel(this.abcCategories[songIndex]) : GENERAL_SONGS_LABEL;
};

//The index of the bundled song that came from the file (named as in the abc folder: "ChanterScale.abc", or "Exercises/ChanterScale.abc"), or -1
ABCSongs.prototype.indexOfFile = function indexOfFile(name) {
  const wanted = String(name || "").replace(/^\.\//, "");
  if (!wanted) return -1;
  const bare = (file) => String(file).replace(/^\.\//, "");
  const exact = this.abcFiles.findIndex((file) => bare(file) === wanted);
  //a name without its folder finds the song in any folder ("ChanterScale.abc" for "Exercises/ChanterScale.abc")
  if (exact >= 0 || wanted.includes("/")) return exact;
  return this.abcFiles.findIndex((file) => bare(file).split("/").pop() === wanted);
};

//The indexes of the songs that the filter lets through, in order. An index is always that of the
//whole list, so a song is the same song whatever the filter is.
ABCSongs.prototype.getVisibleIndexes = function() {
  const indexes = [];
  for (let songIndex = 0; songIndex < this.abcSongs.length; songIndex++) {
    if (this.matchesFilter({songIndex})) indexes.push(songIndex);
  }
  return indexes;
};

//Where the song is in the filtered list (-1 when the filter hides it)
ABCSongs.prototype.getVisiblePosition = function(songIndex) {
  return this.getVisibleIndexes().indexOf(songIndex);
};

//The song a step (1 or -1) from a song, in the filtered list and wrapping round at its ends. From a song
//that the filter hides it is the nearest song in that direction.
ABCSongs.prototype.getAdjacentIndex = function({from, step}) {
  const visible = this.getVisibleIndexes();
  if (!visible.length) return undefined;
  const position = visible.indexOf(from);
  if (position >= 0) return visible[(position + step + visible.length) % visible.length];
  if (step > 0) return visible.find((i) => i > from) ?? visible[0];
  return [...visible].reverse().find((i) => i < from) ?? visible[visible.length - 1];
};

//The keys that the songs are in
ABCSongs.prototype.getKeys = function() {
  const keys = new Set();
  for (let songIndex = 0; songIndex < this.abcSongs.length; songIndex++) {
    const {key} = this.getMeta({songIndex});
    if (key) keys.add(key);
  }
  return [...keys].sort((a, b) => a.localeCompare(b));
};

ABCSongs.prototype.clearPlayerDropdown = function({playerInstance, onFinish}) {
  const selector = playerInstance.domBinding.currentSong;
  var {length} = selector.options;
  for (let i = length - 1; i >= 0; i--) {
      selector.options[i] = null;
  }
  //the groups of the options, when the songs were shown in groups
  selector.querySelectorAll?.("optgroup").forEach((group) => group.remove());
  onFinish?.({selector});
};

//Fills the song selector: the songs the filter shows, in order. When the bundled songs are in folders each folder's
//songs are under its name (an optgroup, which the player's dropdown shows as a heading), the general songs first;
//the songs are in order of their folders, so each folder is in one piece. Without folders it is one list.
ABCSongs.prototype.loadPlayerDropdown = function({playerInstance, onFinish}) {
  this.clearPlayerDropdown({playerInstance,
onFinish: ({selector}) => {
    const grouped = this.hasCategories();
    let group;
    let groupLabel;
    this.getVisibleIndexes().forEach((songIndex) => {
      const opt = document.createElement("option");
      opt.value = songIndex;
      opt.text = this.getTitle({songIndex});
      if (!grouped) {
        selector.add(opt);
        return;
      }
      const label = this.getCategory({songIndex});
      if (label !== groupLabel) {
        group = document.createElement("optgroup");
        group.label = label;
        selector.appendChild(group);
        groupLabel = label;
      }
      group.appendChild(opt);
    });
    onFinish?.();
  }});
};

extendSongs(ABCSongs);
