import ABCSongs, { GENERAL_SONGS_LABEL, ADDED_SONGS_LABEL, categoryLabel } from "../src/js/songs";

const abc = (title) => `X:1\nT:${title}\nK:C\n|C|`;

class FakeABCSong {
  constructor(args) { Object.assign(this, args); }
}

class FakeStorage {
  get() {}
  set() {}
}

function make({ files, categories }) {
  return new ABCSongs({
    ioc: { ABCSong: FakeABCSong, Storage: FakeStorage },
    bundledTunes: {
      abcFiles: files,
      abcSongs: files.map((file) => abc(file)),
      ...(categories ? { abcCategories: categories } : {}),
    },
  });
}

const FILES = ["./Amazing.abc", "./Bonnie.abc", "./Exercises/Scale.abc", "./Exercises/Thirds.abc", "./Other_Tunes/Reel.abc"];
const CATEGORIES = ["", "", "Exercises", "Exercises", "Other_Tunes"];

describe("the folders of the songs", () => {
  test("a folder is shown by its name, with spaces for underscores", () => {
    expect(categoryLabel("Exercises")).toBe("Exercises");
    expect(categoryLabel("Chanter_Exercises")).toBe("Chanter Exercises");
    expect(categoryLabel("Exercises/Scales")).toBe("Exercises / Scales");
  });

  test("a song at the top is a general song, and one in a folder is under the folder's name", () => {
    const songs = make({ files: FILES, categories: CATEGORIES });
    expect([0, 1, 2, 3, 4].map((songIndex) => songs.getCategory({ songIndex }))).toEqual([
      GENERAL_SONGS_LABEL, GENERAL_SONGS_LABEL, "Exercises", "Exercises", "Other Tunes",
    ]);
  });

  test("a song added while the player runs is under My Songs", () => {
    const songs = make({ files: FILES, categories: CATEGORIES });
    const { index } = songs.registerSong({ filename: "mine-1", song: abc("Mine") });
    expect(index).toBe(FILES.length);
    expect(songs.getCategory({ songIndex: index })).toBe(ADDED_SONGS_LABEL);
  });

  test("there are folders only when a bundled song is in one", () => {
    expect(make({ files: FILES, categories: CATEGORIES }).hasCategories()).toBe(true);
    expect(make({ files: FILES }).hasCategories()).toBe(false);
    expect(make({ files: FILES, categories: ["", "", "", "", ""] }).hasCategories()).toBe(false);
  });

  test("a song is found by its path, or by its name without the folder", () => {
    const songs = make({ files: FILES, categories: CATEGORIES });
    expect(songs.indexOfFile("Exercises/Scale.abc")).toBe(2);
    expect(songs.indexOfFile("./Exercises/Thirds.abc")).toBe(3);
    expect(songs.indexOfFile("Scale.abc")).toBe(2);
    expect(songs.indexOfFile("Amazing.abc")).toBe(0);
    expect(songs.indexOfFile("Other/Scale.abc")).toBe(-1);
    expect(songs.indexOfFile("Missing.abc")).toBe(-1);
  });
});

describe("the dropdown of the songs, in folders", () => {
  function fakeDom() {
    const element = (tag) => ({
      tag, children: [], parent: null,
      appendChild(child) { child.parent = this; this.children.push(child); return child; },
      remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); },
    });
    const selector = {
      ...element("select"),
      options: [],
      add(opt) { this.options.push(opt); },
      querySelectorAll(tag) { return this.children.filter((child) => child.tag === tag); },
    };
    global.document = { createElement: element };
    return selector;
  }
  const groupsOf = (selector) => selector.children.map((group) => [group.label, group.children.map((option) => option.text)]);
  const player = (selector) => ({ domBinding: { currentSong: selector } });

  afterEach(() => {
    delete global.document;
  });

  test("each folder's songs are under its name, the general songs first", () => {
    const selector = fakeDom();
    const songs = make({ files: FILES, categories: CATEGORIES });
    songs.loadPlayerDropdown({ playerInstance: player(selector) });
    expect(groupsOf(selector)).toEqual([
      [GENERAL_SONGS_LABEL, [songs.getTitle({ songIndex: 0 }), songs.getTitle({ songIndex: 1 })]],
      ["Exercises", [songs.getTitle({ songIndex: 2 }), songs.getTitle({ songIndex: 3 })]],
      ["Other Tunes", [songs.getTitle({ songIndex: 4 })]],
    ]);
    //the values are the places in the whole list
    expect(selector.children.flatMap((group) => group.children.map((option) => option.value))).toEqual([0, 1, 2, 3, 4]);
  });

  test("a folder none of whose songs is shown is not shown", () => {
    const selector = fakeDom();
    const songs = make({ files: FILES, categories: CATEGORIES });
    songs.getVisibleIndexes = () => [0, 4];
    songs.loadPlayerDropdown({ playerInstance: player(selector) });
    expect(selector.children.map((group) => group.label)).toEqual([GENERAL_SONGS_LABEL, "Other Tunes"]);
  });

  test("the songs added while the player runs are the last group", () => {
    const selector = fakeDom();
    const songs = make({ files: FILES, categories: CATEGORIES });
    songs.abcFiles.push("mine-1");
    songs.abcSongs.push(abc("Mine"));
    songs.loadPlayerDropdown({ playerInstance: player(selector) });
    expect(selector.children.map((group) => group.label).pop()).toBe(ADDED_SONGS_LABEL);
  });

  test("loading it again starts over, leaving no empty groups behind", () => {
    const selector = fakeDom();
    const songs = make({ files: FILES, categories: CATEGORIES });
    songs.loadPlayerDropdown({ playerInstance: player(selector) });
    songs.loadPlayerDropdown({ playerInstance: player(selector) });
    expect(selector.children).toHaveLength(3);
  });

  test("with no folders it is one list, as it was", () => {
    const selector = fakeDom();
    const songs = make({ files: FILES });
    songs.loadPlayerDropdown({ playerInstance: player(selector) });
    expect(selector.children).toHaveLength(0);
    expect(selector.options).toHaveLength(5);
  });
});
