import { buildBundledTunes } from "../src/js/bundled-tunes";

const abc = (name) => `X:1\nT:${name}\nK:C\n|C|`;
const build = (keys, extra = {}) => buildBundledTunes({ keys, load: (key) => abc(key), ...extra });

describe("buildBundledTunes", () => {
  test("lists the files and their text in matching order, sorted by their listed name", () => {
    const { abcFiles, abcSongs } = build(["./b.abc", "./a.abc", "./c.abc"]);
    expect(abcFiles).toEqual(["./a.abc", "./b.abc", "./c.abc"]);
    expect(abcSongs).toEqual(["./a.abc", "./b.abc", "./c.abc"].map(abc));
  });

  test("sorts by the lowerFirst'ed name but keeps the real file name", () => {
    const { abcFiles } = build(["./Zebra.abc", "./apple.abc", "./Mango.abc"]);
    //listed as apple, mango, zebra
    expect(abcFiles).toEqual(["./apple.abc", "./Mango.abc", "./Zebra.abc"]);
  });

  test("loads each file by its real name", () => {
    const load = jest.fn(abc);
    buildBundledTunes({ keys: ["./Zebra.abc"], load });
    expect(load).toHaveBeenCalledWith("./Zebra.abc");
  });

  test("leaves out disabled files", () => {
    const { abcFiles } = build(["./a.abc", "./disabled/b.abc", "./c-disabled.abc"]);
    expect(abcFiles).toEqual(["./a.abc"]);
  });

  test("leaves out files that are not compliant, without loading them", () => {
    const load = jest.fn(abc);
    const { abcFiles } = buildBundledTunes({
      keys: ["./a.abc", "./dmca-b.abc"],
      load,
      isCompliant: (name) => !name.includes("dmca-"),
    });
    expect(abcFiles).toEqual(["./a.abc"]);
    expect(load).not.toHaveBeenCalledWith("./dmca-b.abc");
  });

  test("leaves out files that load as nothing, keeping the two lists aligned", () => {
    const { abcFiles, abcSongs } = buildBundledTunes({
      keys: ["./a.abc", "./b.abc", "./c.abc"],
      load: (key) => (key === "./b.abc" ? "" : abc(key)),
    });
    expect(abcFiles).toEqual(["./a.abc", "./c.abc"]);
    expect(abcSongs).toEqual([abc("./a.abc"), abc("./c.abc")]);
  });

  test("a name that is the same once lowerFirst'ed is listed once", () => {
    const { abcFiles } = build(["./Foo.abc", "./foo.abc"]);
    expect(abcFiles).toHaveLength(1);
  });

  test("handles a few thousand files without trouble", () => {
    const keys = Array.from({ length: 5000 }, (_, i) => `./tune_${i}.abc`);
    const { abcFiles, abcSongs } = build(keys);
    expect(abcFiles).toHaveLength(5000);
    expect(abcSongs).toHaveLength(5000);
  });
});

describe("buildBundledTunes, tunes in folders", () => {
  const keys = ["./Zebra.abc", "./Exercises/Scale.abc", "./apple.abc", "./Exercises/arpeggio.abc", "./Another_Folder/Tune.abc"];

  test("a tune in a folder is in the category of the folder, and a tune at the top is in none", () => {
    const { abcFiles, abcCategories } = build(keys);
    const categoryOf = Object.fromEntries(abcFiles.map((file, i) => [file, abcCategories[i]]));
    expect(categoryOf).toEqual({
      "./apple.abc": "", "./Zebra.abc": "", "./Exercises/Scale.abc": "Exercises",
      "./Exercises/arpeggio.abc": "Exercises", "./Another_Folder/Tune.abc": "Another_Folder",
    });
  });

  test("the general songs come first, then the folders in order of their names, each tune by its name", () => {
    const { abcFiles } = build(keys);
    expect(abcFiles).toEqual([
      "./apple.abc", "./Zebra.abc",
      "./Another_Folder/Tune.abc",
      "./Exercises/arpeggio.abc", "./Exercises/Scale.abc",
    ]);
  });

  test("the three lists stay in matching order", () => {
    const { abcFiles, abcSongs, abcCategories } = build(keys);
    expect(abcSongs).toEqual(abcFiles.map(abc));
    expect(abcCategories).toHaveLength(abcFiles.length);
  });

  test("a folder in a folder is a category of its own", () => {
    const { abcCategories } = build(["./a.abc", "./Exercises/Scales/Major.abc"]);
    expect(abcCategories).toEqual(["", "Exercises/Scales"]);
  });

  test("a tune that is left out leaves its category out with it", () => {
    const { abcFiles, abcCategories } = buildBundledTunes({
      keys: ["./a.abc", "./Exercises/dmca-b.abc", "./Exercises/c.abc"],
      load: abc,
      isCompliant: (name) => !name.includes("dmca-"),
    });
    expect(abcFiles).toEqual(["./a.abc", "./Exercises/c.abc"]);
    expect(abcCategories).toEqual(["", "Exercises"]);
  });

  test("the same name in two folders is two tunes", () => {
    const { abcFiles } = build(["./a/Tune.abc", "./b/Tune.abc"]);
    expect(abcFiles).toHaveLength(2);
  });

  test("with no folders, every tune is in no category", () => {
    expect(build(["./b.abc", "./a.abc"]).abcCategories).toEqual(["", ""]);
  });
});

