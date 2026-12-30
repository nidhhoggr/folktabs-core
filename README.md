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
| `src/js/song-filter.js`, `abc-import.js` | The song library: what a tune is searched and filtered by (name, key), and reading tunes from abc files, or a folder of them, that the player is given. |
| `src/js/bundled-tunes.js` | Builds the list of bundled tunes from the files a player's webpack finds. |
| `src/js/fit-to-tuning.js`, `fit-controls.js` | Fit (transposes the song in memory to the instrument's range, in a key of its drones) and Save (keeps a copy of the song as it is now). |
| `src/js/fingering-diagram.js` | The SVG of the holes to cover, for an instrument that has them. |
| `src/js/instruments/base.js` | The base class of an instrument: its tunings, drones, plugs and the questions the player asks of it. |
| `src/js/instruments/sackpipa.js` | The sackpipa, which is also the instrument that the shared tests run against. |
| `src/js/abcjs/` | The vendored abcjs fork. |
| `src/scss/` | The shared styles: `base/`, `dirty/`, `audio.css`, `vanilla-js-dropdown.css`, `songlibrary.scss`, `touch.scss`, `fit.scss`, `scrollingviewport.scss`, `folktabsfooter.scss`, `soundcontrols.scss`. |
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
  A control that the shared code drives is found in the page by its class, and does nothing when the page does not have it.
  The song library (favorites, filter, importing abc files) is the block `<div class="songLibrary">` after the song selector
  (copy it from a player's `index.html`) and `@import 'songlibrary';` in `app.scss`.
  Fit and Save: the page has `<span class="fitToTuning">Fit</span>` and `<span class="saveFitted" style="display: none"></span>`
  in the transposition `.controls`, and `<div class="fitStatus" role="status" style="display: none"></div>` at the end of
  `<body>`; `app.js` calls `bindFitControls({player})` (`fit-controls.js`) once the player has loaded, and `app.scss` has
  `@import 'fit';`. The instrument needs a `pitchRange` and its drones (`dronesEnabled`), which every instrument has.
  The row of scrolling notes is as wide as the screen when it is in `<div class="scrollingNotesViewport">` (around the
  `.scrollingNotesWrapper`), with `@import 'scrollingviewport';` in `app.scss`; `main` must not have `overflow-x: clip`
  (see `scrollingviewport.scss`).
- Folders of tunes: the bundled tunes (the player's `src/abc`) are shown in the dropdown under the name of the folder they are in
  (`src/abc/Exercises/Scale.abc` is under "Exercises"; underscores show as spaces). The tunes at the top of `src/abc` are the
  "General Songs", listed first, then the folders by name, and last "My Songs" (the ones added while the player runs). With no
  folders the dropdown is one list. An instrument's `getScaleTuneFile()` may name a file with or without its folder. The order is
  also the tune's index in the player's links (`?cti=`), so adding a folder or a tune moves the ones after it.
- Sound controls (`soundcontrols.scss`, `@import 'soundcontrols';`):
  - Volume: `.volumeControls > .title + .controls > (input.volumeSlider + span.currentVolume)`, and `bindVolumeControls({player})` from
    `volume-controls.js` once the player has loaded. It sets abcjs's master volume (`abcjs.synth.setMasterVolume`), 100% is the volume the
    player always had (up to 150%), and keeps it in the browser.
  - Gracenotes switch, for an instrument with `capabilities.graceNotes`: `.graceNoteControls.hidden > .title + .controls > span.graceNotesToggle`.
    URL parameter `gno` (0 is off).
  - The "?": `<span class="scaleTune">?</span>` inside the title of the tuning control (`.tuningControls > .title`), for an instrument with
    `getScaleTuneFile({tuningKey})` that names a bundled song. It opens that song; give it a `data-tooltip` ("Go to the scale tune") so the page's tooltips pick it up, and the player keeps the text current. A player whose tuning control is hidden (the
    Great Highland Bagpipe has one tuning) does not show it.
- The footer (the FolkTabs logo linking home, and links to the players and folktabs-core): a `<footer class="folktabsFooter">` after `</main>`,
  with `@import 'folktabsfooter';` in `app.scss`; the markup is in `folktabsfooter.scss`, and the logo image goes in `images/content`.
  `@import 'touch';` at the end of `app.scss` makes the controls' targets larger on a touch screen (`touch.scss`; the classes
  that it styles are those of the players' `index.html`).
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
npm install github:nidhhoggr/folktabs-core#vX.Y.Z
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

Styles: sass-loader looks in the module for what `app.scss` imports (`@import 'base/vars';`, `@import 'songlibrary';`):

```js
{ loader: "sass-loader", options: { sassOptions: { includePaths: [path.resolve(__dirname, "node_modules/folktabs-core/src/scss")] } } }
```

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

## Releasing

After a change is merged to `master`:

```
npm version minor        # or patch / major: bumps package.json, commits, and tags vX.Y.Z
git push --follow-tags
```

The tag starts `.github/workflows/release.yml`. It runs the tests here, then the tests, lint and production build of
each player against this version, then publishes a GitHub release and opens a pull request in each player that moves
it to the tag. The players' own checks run on those pull requests, and a person merges them.
It needs the secret `PLAYERS_TOKEN` (see the comment in the workflow).

A change that a player has to do something for (a new control in its page, say) must do nothing until the player
does it, so that the pull requests can be merged first and the page changed after.
