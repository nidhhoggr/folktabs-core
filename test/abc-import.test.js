import { isAbcFile, readAbcFiles, splitAbcFile } from "../src/js/abc-import";

const tune = (n, title = `Tune ${n}`) => `X:${n}\nT:${title}\nK:G\n|G|`;

describe("splitAbcFile", () => {
  test("a file of one tune is one tune", () => {
    expect(splitAbcFile(tune(1))).toEqual([`${tune(1)}\n`]);
  });

  test("a file of many tunes is split at each X: line", () => {
    const tunes = splitAbcFile(`${tune(1)}\n\n${tune(2)}\n\n\n${tune(3)}\n`);
    expect(tunes).toHaveLength(3);
    expect(tunes.map((t) => t.match(/^T:(.*)$/m)[1])).toEqual(["Tune 1", "Tune 2", "Tune 3"]);
    tunes.forEach((t) => expect(t.startsWith("X:")).toBe(true));
  });

  test("drops what comes before the first tune (the header of the file)", () => {
    const tunes = splitAbcFile(`%abc-2.1\n%%score 1\n\n${tune(1)}`);
    expect(tunes).toEqual([`${tune(1)}\n`]);
  });

  test("drops a tune that has no key, which cannot be played", () => {
    expect(splitAbcFile(`X:1\nT:No key\n|C|\n\n${tune(2)}`)).toEqual([`${tune(2)}\n`]);
  });

  test("reads windows line endings and a byte order mark", () => {
    const tunes = splitAbcFile(`\uFEFF${tune(1)}\r\n\r\n${tune(2)}`.replace(/\n/g, "\r\n"));
    expect(tunes).toHaveLength(2);
    expect(tunes[0]).not.toContain("\r");
  });

  test("a file that is not abc has no tunes", () => {
    expect(splitAbcFile("just some text")).toEqual([]);
    expect(splitAbcFile("")).toEqual([]);
    expect(splitAbcFile(undefined)).toEqual([]);
  });
});

describe("isAbcFile", () => {
  test.each([["a.abc", true], ["A.ABC", true], ["a.abc.txt", false], ["a.pdf", false], [".DS_Store", false]])("%s", (name, expected) => {
    expect(isAbcFile({ name })).toBe(expected);
  });
});

describe("readAbcFiles", () => {
  const file = (name, text, webkitRelativePath = "") => ({ name, text, webkitRelativePath });
  const readText = (f) => (f.fails ? Promise.reject(new Error("no")) : Promise.resolve(f.text));

  test("reads the abc files of a folder and ignores the others", () => {
    const files = [
      file("b.abc", tune(1), "tunes/b.abc"),
      file("cover.pdf", "%PDF", "tunes/cover.pdf"),
      file("a.abc", `${tune(1)}\n${tune(2)}`, "tunes/a.abc"),
    ];
    return readAbcFiles(files, { readText }).then((result) => {
      expect(result.fileCount).toBe(2);
      expect(result.ignored).toBe(1);
      expect(result.failed).toBe(0);
      //in the order of the paths; a tune of a file of many is named by its place in it
      expect(result.tunes.map((t) => t.filename)).toEqual(["tunes/a.abc#1", "tunes/a.abc#2", "tunes/b.abc"]);
    });
  });

  test("names a tune by the name of its file when there is no folder", () => {
    return readAbcFiles([file("x.abc", tune(1))], { readText }).then((result) => {
      expect(result.tunes[0].filename).toBe("x.abc");
    });
  });

  test("a file that cannot be read does not stop the others", () => {
    const bad = { ...file("bad.abc", ""), fails: true };
    return readAbcFiles([bad, file("good.abc", tune(1))], { readText }).then((result) => {
      expect(result.failed).toBe(1);
      expect(result.tunes.map((t) => t.filename)).toEqual(["good.abc"]);
    });
  });

  test("nothing chosen is nothing read", () => {
    return readAbcFiles(undefined, { readText }).then((result) => {
      expect(result).toEqual({ tunes: [], fileCount: 0, ignored: 0, failed: 0 });
    });
  });
});
