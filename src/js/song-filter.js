//What the song list is filtered by. These are pure functions of the abc text, so they know
//nothing of the player or the instrument.

//The ways a mode is written (the first three letters, or all of it) and what it is called here
const MODE_NAMES = {
  major: ["maj", "major", "ion", "ionian"],
  minor: ["m", "min", "minor", "aeo", "aeolian"],
  mixolydian: ["mix", "mixolydian"],
  dorian: ["dor", "dorian"],
  phrygian: ["phr", "phrygian"],
  lydian: ["lyd", "lydian"],
  locrian: ["loc", "locrian"],
};
const MODES = {};
Object.keys(MODE_NAMES).forEach((name) => MODE_NAMES[name].forEach((written) => { MODES[written] = name; }));

//Lower case without accents, so that "Éire" is found by "eire"
export function fold(text) {
  return String(text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

//The value of the first K: line, which is the key of the tune (later K: lines change it)
function keyField(abc) {
  const found = String(abc ?? "").match(/^K:([^\r\n]*)/m);
  return found ? found[1].split("%")[0].trim() : "";
}

//One name for the many ways of writing a key: "Amin", "A minor", "Am" and "A min" are all
//"A minor", and a bare "D" is "D major". The pipes' keys (HP, Hp) are kept as they are.
export function normalizeKey(field) {
  const text = String(field ?? "").trim();
  if (!text || /^none$/i.test(text)) return "";
  if (/^hp(\s|$)/i.test(text)) return text.slice(0, 2);
  const tonic = text.match(/^([A-Ga-g])([#b]?)/);
  if (!tonic) return "";
  const word = text.slice(tonic[0].length).match(/^\s*([a-z]+)/i)?.[1]?.toLowerCase();
  const mode = MODES[word] || "major";
  return `${tonic[1].toUpperCase()}${tonic[2]} ${mode}`;
}

export function getKey(abc) {
  return normalizeKey(keyField(abc));
}

//Every T: line of the header: the title and the other names the tune is known by
export function getTitles(abc) {
  const titles = [];
  const lines = String(abc ?? "").split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (/^K:/.test(lines[i])) break;
    const title = lines[i].match(/^T:\s*(.*)$/);
    if (title && title[1].trim()) titles.push(title[1].trim());
  }
  return titles;
}

//The text that a search is made in: the names of the tune, or the name of the file when it has none
export function getSearchText(abc, filename) {
  const titles = getTitles(abc);
  return fold(titles.length ? titles.join("\n") : filename);
}

//Every word that was typed must be in the names of the tune, in any order
export function matchesText(searchText, typed) {
  const words = fold(typed).split(/\s+/).filter(Boolean);
  return words.every((word) => searchText.includes(word));
}
