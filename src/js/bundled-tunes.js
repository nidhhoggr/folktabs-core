import _ from "lodash";

//Turns the list of bundled .abc files into the tunes the player starts with: the file names
//and the abc text, in matching order. It takes the file list and loader as arguments (instead
//of calling webpack's require.context itself, see abc-library.js) so it can be tested.
//
//A tune in a folder of the abc folder belongs to a category named for the folder ("./Exercises/Scale.abc" is in
//"Exercises"; a folder in a folder is "Exercises/Scales"); a tune at the top of the abc folder is in no category (""),
//which the player calls the general songs. The list is grouped by category, so that the player can show each under its
//name: the general songs first, then the folders in order of their names, and in each the tunes by their names.
//
//keys: the file names, like "./Some_Tune.abc" or "./Exercises/Some_Tune.abc"
//load: key => abc text
//isCompliant: bundled files may be left out (the DMCA ones in a prod build)
//
//Returns {abcFiles, abcSongs, abcCategories}: the three lists are in matching order.
export function buildBundledTunes({keys, load, isCompliant = () => true, debug = () => {}}) {
  //tunes are listed by their lowerFirst'ed name, and loaded by their real one
  const entries = {};
  keys.filter(key => !key.includes("disabled")).forEach(key => {
    const path = key.substring(2);
    const slash = path.lastIndexOf("/");
    const category = slash < 0 ? "" : path.substring(0, slash);
    const name = _.lowerFirst(path.substring(slash + 1));
    entries["./" + (category ? `${category}/` : "") + name] = {file: key, category, name};
  });

  //the general songs (no category) first, then the folders by their names
  const folders = _.uniq(Object.values(entries).map(({category}) => category)).filter(Boolean).sort((a, b) => a.localeCompare(b));
  const categories = ["", ...folders];
  const listed = Object.values(entries).sort((a, b) => (
    categories.indexOf(a.category) - categories.indexOf(b.category) || a.name.localeCompare(b.name)
  ));

  const abcFiles = [];
  const abcSongs = [];
  const abcCategories = [];
  listed.forEach(({file, category}) => {
    if (!isCompliant(file.replace("./", ""))) {
      debug(`Omitting ${file} from DCMA non-compliance`);
      return;
    }
    const abc = load(file);
    if (abc) {
      abcFiles.push(file);
      abcSongs.push(abc);
      abcCategories.push(category);
    }
  });
  return {abcFiles, abcSongs, abcCategories};
}
