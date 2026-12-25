//Reading abc files (one at a time or a whole folder of them) into tunes for the song list.

export const isAbcFile = (file) => /\.abc$/i.test(file?.name || "");

//A file can hold many tunes: each starts with an X: line. Anything before the first X: line
//is a file header, and a tune needs a key (K:) to be played.
export function splitAbcFile(text) {
  const lines = String(text ?? "").replace(/^\uFEFF/, "").split(/\r?\n/);
  const tunes = [];
  let current;
  lines.forEach((line) => {
    if (/^X:/.test(line)) {
      current = [];
      tunes.push(current);
    }
    current?.push(line);
  });
  return tunes
    .map((tuneLines) => tuneLines.join("\n").trim())
    .filter((tune) => /^K:/m.test(tune))
    .map((tune) => `${tune}\n`);
}

export function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

//Reads the abc files among the files, skipping the others (a folder holds pdfs, images ...).
//The filename of a tune is its path in the folder (and its place in the file, when the file has
//many tunes), so that importing the same folder again finds the tunes it already has.
export function readAbcFiles(files, { readText = readFileAsText } = {}) {
  const all = Array.from(files || []);
  const abcFiles = all
    .filter(isAbcFile)
    .sort((a, b) => (a.webkitRelativePath || a.name).localeCompare(b.webkitRelativePath || b.name));
  const result = { tunes: [], fileCount: abcFiles.length, ignored: all.length - abcFiles.length, failed: 0 };
  return Promise.all(abcFiles.map((file) => readText(file).then(
    (text) => ({ file, tunes: splitAbcFile(text) }),
    () => ({ file, tunes: [], failed: true }),
  ))).then((read) => {
    read.forEach(({ file, tunes, failed }) => {
      if (failed) result.failed += 1;
      const path = file.webkitRelativePath || file.name;
      tunes.forEach((song, i) => {
        result.tunes.push({ filename: tunes.length > 1 ? `${path}#${i + 1}` : path, song });
      });
    });
    return result;
  });
}
