import { fold, getKey, getSearchText, getTitles, matchesText, normalizeKey } from "../src/js/song-filter";

describe("normalizeKey", () => {
  test.each([
    ["D", "D major"],
    ["Dmaj", "D major"],
    ["D major", "D major"],
    ["D ionian", "D major"],
    ["Am", "A minor"],
    ["Amin", "A minor"],
    ["A min", "A minor"],
    ["A minor", "A minor"],
    ["a aeolian", "A minor"],
    ["Bb", "Bb major"],
    ["Bbm", "Bb minor"],
    ["F#m", "F# minor"],
    ["F# minor", "F# minor"],
    ["Edor", "E dorian"],
    ["G mixolydian", "G mixolydian"],
    ["Gmix", "G mixolydian"],
    ["A phr", "A phrygian"],
    ["C lyd", "C lydian"],
    ["B loc", "B locrian"],
    //things that follow the key are not part of it
    ["D clef=bass", "D major"],
    ["Am transpose=-2", "A minor"],
    ["HP", "HP"],
    ["Hp", "Hp"],
    ["Hp ", "Hp"],
  ])("%s is %s", (field, key) => {
    expect(normalizeKey(field)).toBe(key);
  });

  test.each(["", "none", "  ", "?", undefined])("%p has no key", (field) => {
    expect(normalizeKey(field)).toBe("");
  });
});

describe("getKey", () => {
  test("is the key of the first K: line", () => {
    expect(getKey("X:1\nT:A\nK:Dmix\n|D|\nK:G\n|G|")).toBe("D mixolydian");
  });

  test("ignores a comment after the key", () => {
    expect(getKey("X:1\nK:Am % the A part\n|A|")).toBe("A minor");
  });

  test("works on lines that end in carriage returns", () => {
    expect(getKey("X:1\r\nT:A\r\nK:Em\r\n|E|")).toBe("E minor");
  });

  test("is empty without a key", () => {
    expect(getKey("X:1\nT:A\n|C|")).toBe("");
  });
});

describe("the names of a tune", () => {
  const abc = "X:1\nT:The Kesh\nT:Kesh Jig\nC:trad.\nK:G\n|G|\nT:not a name";

  test("are all the T: lines of the header", () => {
    expect(getTitles(abc)).toEqual(["The Kesh", "Kesh Jig"]);
  });

  test("are what is searched, without accents or capitals", () => {
    expect(getSearchText("X:1\nT:Éire Óg\nK:C", "f.abc")).toBe("eire og");
  });

  test("are the name of the file when the tune has none", () => {
    expect(getSearchText("X:1\nK:C", "Tunes/Reel.abc")).toBe("tunes/reel.abc");
  });
});

describe("matchesText", () => {
  const text = getSearchText("X:1\nT:The Kesh Jig\nT:Éire\nK:G", "a.abc");

  test("finds a part of a name", () => {
    expect(matchesText(text, "kesh")).toBe(true);
    expect(matchesText(text, "KES")).toBe(true);
    expect(matchesText(text, "eire")).toBe(true);
  });

  test("needs every word, in any order", () => {
    expect(matchesText(text, "jig the")).toBe(true);
    expect(matchesText(text, "kesh reel")).toBe(false);
  });

  test("lets everything through when nothing is typed", () => {
    expect(matchesText(text, "")).toBe(true);
    expect(matchesText(text, "   ")).toBe(true);
  });
});

test("fold", () => {
  expect(fold("Ünï Çode")).toBe("uni code");
  expect(fold(undefined)).toBe("");
});
