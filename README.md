# folktabs-core

The code that the FolkTabs players share: [sackpipa-player](https://github.com/nidhhoggr/sackpipa-player),
[tagelharpa-player](https://github.com/nidhhoggr/tagelharpa-player) and ghb-player (the Great Highland Bagpipe).
Each player is this module plus what is its own: its instrument, its config, its page and its styles.

The module is source only (there is no build step): each player's webpack and Jest compile it with their own Babel.

## What is in it

| Path | What |
| --- | --- |
| `src/js/player.js` | The player: audio, the note scroller, the controls, the URL params, the drones. |
| `src/js/songs.js`, `song.js` | The song list (bundled and added tunes) and a loaded song. |
| `src/js/state.js`, `storage.js`, `hps.js`, `utils.js`, `vanilla-js-dropdown.js` | State in the URL and the page, localStorage, the performance helper, the shared helpers, the song selector. |
| `src/js/bundled-tunes.js` | Builds the list of bundled tunes from the files a player's webpack finds. |
| `src/js/fingering-diagram.js` | The SVG of the holes to cover, for an instrument that has them. |
| `src/js/instruments/base.js` | The base class of an instrument: its tunings, drones, plugs and the questions the player asks of it. |
| `src/js/instruments/sackpipa.js` | The sackpipa, which is also the instrument that the shared tests run against. |
| `src/js/abcjs/` | The vendored abcjs fork. |
| `src/scss/` | The shared styles: `base/`, `dirty/`, `audio.css`, `vanilla-js-dropdown.css`. |
| `src/sw.js`, `build/ServiceWorkerPlugin.js` | The service worker and the webpack plugin that fills in its file list and version. |
| `test/` | The tests of all of the above. `test/support/` is what a player's own tests can use. |

Nothing in it is specific to one instrument. An instrument adds to the player through its `capabilities`
(`pluggableGroups`, `drones`, `fingeringDiagram`, `graceNotes`), and the player does nothing for a capability
that the instrument does not have.

## What a player provides

- **`config`**: the shared code does `import config from "config"`. Each player aliases it to its own config
  (webpack `resolve.alias`, and Jest `moduleNameMapper`; see below).
- **Its instrument** (`src/js/instruments/<name>.js`, extending `folktabs-core/src/js/instruments/base`), passed to `ABCPlayer` in `ioc.Instrument`.
- **Its bundled tunes**: the player's own `src/js/abc-library.js` calls webpack's `require.context` on its `src/abc/` and builds
  the list with `buildBundledTunes` (see `bundled-tunes.js`). It is given to `ABCSongs` as `bundledTunes`.
- **Its page and its styles**: `index.html`, `app.scss` (which imports the shared styles), the images, fonts and manifest.
- **`app.js`**, which wires it together:

```js
import ABCSongs from "folktabs-core/src/js/songs";
import ABCSong from "folktabs-core/src/js/song";
import ABCPlayer from "folktabs-core/src/js/player";
import Instrument from "./instruments/ghb";
import { bundledTunes } from "./abc-library";

const songs = new ABCSongs({ ioc: { ABCSong, Storage }, bundledTunes });
```

## Using it in a player

```
npm install github:nidhhoggr/folktabs-core#v1.0.0
```

A version is a git tag. To move a player to a new one, change the tag and run `npm install` again.

Webpack (`babel-loader` must compile this module, which `node_modules` excludes by default):

```js
{ test: /\.js$/, exclude: /node_modules\/(?!folktabs-core)/, loader: "babel-loader" }
```

Jest (`jest.config.js`):

```js
transformIgnorePatterns: ["/node_modules/(?!folktabs-core)"],
moduleNameMapper: { "^config$": "<rootDir>/test/support/config.js" },
```

Styles: `@import "~folktabs-core/src/scss/base/vars";` and so on from the player's `app.scss`.
Service worker: `new ServiceWorkerPlugin({ template: require.resolve("folktabs-core/src/sw.js") })`
with `require("folktabs-core/build/ServiceWorkerPlugin")`.

## Working on it

```
npm ci
npm test
npm run lint-js
```

The tests run against the sackpipa instrument and a fake one (`test/support/fakeInstrument.js`). What is
specific to an instrument's player is tested in that player.

A change here reaches a player when it moves to the new tag, so a change is made, tested and tagged here
first, and then each player is updated to it.
