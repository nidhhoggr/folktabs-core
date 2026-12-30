import makePlayer from "./support/makePlayer";
import Instrument from "../src/js/instruments/base";
import ABCSongs from "../src/js/songs";
import {
  clampVolume, readStoredVolume, bindVolumeControls, VOLUME_STORAGE_KEY, VOLUME_DEFAULT, VOLUME_MAX,
} from "../src/js/volume-controls";

const masterVolume = require("../src/js/abcjs/src/synth/master-volume");

describe("the master volume of abcjs", () => {
  function fakeContext() {
    const gain = { gain: { value: 1 }, connect: jest.fn() };
    return { destination: "speakers", createGain: jest.fn(() => gain), gain };
  }

  afterEach(() => {
    delete global.window;
    masterVolume.setMasterVolume(1);
  });

  test("sounds go through one gain node that is connected to the speakers", () => {
    const ctx = fakeContext();
    global.window = { abcjsAudioContext: ctx };
    const out = masterVolume.masterOutput();
    expect(out).toBe(ctx.gain);
    expect(ctx.gain.connect).toHaveBeenCalledWith("speakers");
    expect(masterVolume.masterOutput()).toBe(out); //the same node every time
    expect(ctx.createGain).toHaveBeenCalledTimes(1);
  });

  test("a volume set before the sound exists is the volume of the node when it is made", () => {
    masterVolume.setMasterVolume(0.5);
    const ctx = fakeContext();
    global.window = { abcjsAudioContext: ctx };
    expect(masterVolume.masterOutput().gain.value).toBe(0.5);
  });

  test("a volume set later is heard at once, on the node that is playing", () => {
    const ctx = fakeContext();
    global.window = { abcjsAudioContext: ctx };
    masterVolume.masterOutput();
    masterVolume.setMasterVolume(1.5);
    expect(ctx.gain.gain.value).toBe(1.5);
    expect(masterVolume.getMasterVolume()).toBe(1.5);
  });

  test("never below silence, and anything that is not a number is the volume abcjs has", () => {
    expect(masterVolume.setMasterVolume(-3)).toBe(0);
    expect(masterVolume.setMasterVolume("loud")).toBe(1);
    expect(masterVolume.setMasterVolume(undefined)).toBe(1);
  });

  test("another audio context gets a node of its own", () => {
    const first = fakeContext();
    global.window = { abcjsAudioContext: first };
    masterVolume.masterOutput();
    const second = fakeContext();
    global.window = { abcjsAudioContext: second };
    masterVolume.masterOutput();
    expect(second.createGain).toHaveBeenCalledTimes(1);
  });
});

describe("the volume slider", () => {
  function fakeSlider() {
    const listeners = {};
    return {
      value: "", min: "", max: "", step: "", dataset: {},
      setAttribute(name, value) { this[name] = value; },
      addEventListener(type, fn) { listeners[type] = fn; },
      fire(type) { listeners[type]?.(); },
    };
  }
  function fakeRoot(slider, readout) {
    return { querySelector: (selector) => (selector === ".volumeSlider" ? slider : selector === ".currentVolume" ? readout : null) };
  }
  const fakeStorage = (initial = {}) => ({
    data: { ...initial },
    getItem(key) { return key in this.data ? this.data[key] : null; },
    setItem(key, value) { this.data[key] = value; },
  });
  const fakePlayer = () => ({ abcjs: { synth: { setMasterVolume: jest.fn() } } });

  test("a volume is a whole number of percent between silence and the maximum", () => {
    expect(clampVolume(70.4)).toBe(70);
    expect(clampVolume(-10)).toBe(0);
    expect(clampVolume(900)).toBe(VOLUME_MAX);
    expect(clampVolume("55")).toBe(55);
    ["", null, undefined, "loud", NaN].forEach((bad) => expect(clampVolume(bad)).toBe(VOLUME_DEFAULT));
  });

  test("the volume kept in the browser is read, and a storage that fails gives the default", () => {
    expect(readStoredVolume(fakeStorage({ [VOLUME_STORAGE_KEY]: "35" }))).toBe(35);
    expect(readStoredVolume(fakeStorage())).toBe(VOLUME_DEFAULT);
    expect(readStoredVolume({ getItem() { throw new Error("denied"); } })).toBe(VOLUME_DEFAULT);
    expect(readStoredVolume(undefined)).toBe(VOLUME_DEFAULT);
  });

  test("the player starts at the kept volume, which the slider shows", () => {
    const slider = fakeSlider();
    const readout = { textContent: "", addEventListener() {} };
    const player = fakePlayer();
    bindVolumeControls({ player, root: fakeRoot(slider, readout), storage: fakeStorage({ [VOLUME_STORAGE_KEY]: "40" }) });
    expect(player.abcjs.synth.setMasterVolume).toHaveBeenCalledWith(0.4);
    expect(slider.value).toBe("40");
    expect(readout.textContent).toBe("40%");
  });

  test("moving the slider sets the volume and keeps it", () => {
    const slider = fakeSlider();
    const player = fakePlayer();
    const storage = fakeStorage();
    bindVolumeControls({ player, root: fakeRoot(slider, { textContent: "", addEventListener() {} }), storage });
    slider.value = "125";
    slider.fire("input");
    expect(player.abcjs.synth.setMasterVolume).toHaveBeenLastCalledWith(1.25);
    expect(storage.data[VOLUME_STORAGE_KEY]).toBe("125");
  });

  test("a double click goes back to the usual volume", () => {
    const slider = fakeSlider();
    const player = fakePlayer();
    const control = bindVolumeControls({ player, root: fakeRoot(slider), storage: fakeStorage({ [VOLUME_STORAGE_KEY]: "20" }) });
    slider.fire("dblclick");
    expect(control.getVolume()).toBe(VOLUME_DEFAULT);
    expect(player.abcjs.synth.setMasterVolume).toHaveBeenLastCalledWith(1);
  });

  test("a page without the slider has nothing to bind", () => {
    expect(bindVolumeControls({ player: fakePlayer(), root: fakeRoot(null), storage: fakeStorage() })).toBeUndefined();
  });

  test("an old abcjs that cannot set the volume leaves the slider alone", () => {
    expect(bindVolumeControls({ player: { abcjs: { synth: {} } }, root: fakeRoot(fakeSlider()), storage: fakeStorage() })).toBeUndefined();
  });
});

describe("removing the gracenotes from the audio", () => {
  const instrument = new Instrument({ possibleTunings: ["HP"] });
  //volume 1 is how a gracenote comes out of abcjs when the player flattens the volumes
  const note = (start, duration, volume = 127, pitch = 69) => ({ cmd: "note", pitch, volume, start, duration });

  test("they go, and the note after them begins where they did and ends where it did", () => {
    const track = [note(0, 0.125, 1, 79), note(0, 0.125, 1, 74), note(0.25, 0.25), note(0.5, 0.5)];
    const sequence = instrument.removeGraceNotes({ sequence: { tracks: [track] } });
    expect(track).toHaveLength(2);
    expect(track[0]).toMatchObject({ start: 0, duration: 0.5, volume: 127 });
    expect(track[0].start + track[0].duration).toBe(0.5); //where it ended before
    expect(track[1]).toMatchObject({ start: 0.5, duration: 0.5 });
    expect(sequence.tracks[0]).toBe(track);
  });

  test("every note of a chord that began after them takes the time", () => {
    const track = [note(1, 0.25, 1, 79), note(1.25, 0.75, 127, 69), note(1.25, 0.75, 127, 57)];
    instrument.removeGraceNotes({ sequence: { tracks: [track] } });
    expect(track.map(({ start, duration }) => [start, duration])).toEqual([[1, 1], [1, 1]]);
  });

  test("a tune without gracenotes is not changed", () => {
    const track = [note(0, 0.5), note(0.5, 0.5)];
    const before = JSON.stringify(track);
    instrument.removeGraceNotes({ sequence: { tracks: [track] } });
    expect(JSON.stringify(track)).toBe(before);
  });

  test("the gracenotes that play when a note is clicked go too", () => {
    const timings = [{ midiGraceNotePitches: [{ pitch: 79 }] }, {}, { midiGraceNotePitches: [] }];
    instrument.removeGraceNotes({ sequence: { tracks: [] }, timings });
    expect(timings[0].midiGraceNotePitches).toEqual([]);
    expect(timings[1].midiGraceNotePitches).toBeUndefined();
  });

  test("an instrument has its gracenotes on unless it is told not to", () => {
    expect(new Instrument({ possibleTunings: ["HP"] }).graceNotesOn).toBe(true);
    expect(new Instrument({ possibleTunings: ["HP"], graceNotesOn: false }).graceNotesOn).toBe(false);
  });
});

describe("the gracenotes switch of the player", () => {
  const el = () => ({ classList: { toggle: jest.fn() }, textContent: "", dataset: {}, setAttribute: jest.fn() });

  function gracePlayer({ graceNotesOn = true, graceNotes = true } = {}) {
    const player = makePlayer();
    player.instrument = new Instrument({ possibleTunings: ["HP"], graceNotesOn, capabilities: { graceNotes } });
    player.domBinding = { graceNoteControls: el(), graceNotesToggle: el() };
    return player;
  }

  test("they are listed and played while they are on, and not while they are off", () => {
    expect(gracePlayer().hasGraceNotes()).toBe(true);
    expect(gracePlayer().areGraceNotesMuted()).toBe(false);
    expect(gracePlayer({ graceNotesOn: false }).hasGraceNotes()).toBe(false);
    expect(gracePlayer({ graceNotesOn: false }).areGraceNotesMuted()).toBe(true);
  });

  test("an instrument without gracenotes has nothing to mute", () => {
    const player = gracePlayer({ graceNotesOn: false, graceNotes: false });
    expect(player.areGraceNotesMuted()).toBe(false);
    player.instrumentReload = jest.fn();
    player.graceNotesToggle();
    expect(player.instrumentReload).not.toHaveBeenCalled();
  });

  test("the switch turns them off, and on again", () => {
    const player = gracePlayer();
    player.instrumentReload = jest.fn();
    player.graceNotesToggle();
    expect(player.instrumentReload).toHaveBeenLastCalledWith({ graceNotesOn: false });
    player.instrument.graceNotesOn = false;
    player.graceNotesToggle();
    expect(player.instrumentReload).toHaveBeenLastCalledWith({ graceNotesOn: true });
  });

  test("the control shows only for an instrument with gracenotes, and says whether they are on", () => {
    const on = gracePlayer();
    on.updateGraceNoteControls();
    expect(on.domBinding.graceNoteControls.classList.toggle).toHaveBeenCalledWith("hidden", false);
    expect(on.domBinding.graceNotesToggle.textContent).toBe("On");
    const off = gracePlayer({ graceNotesOn: false });
    off.updateGraceNoteControls();
    expect(off.domBinding.graceNotesToggle.textContent).toBe("Off");
    expect(off.domBinding.graceNotesToggle.classList.toggle).toHaveBeenCalledWith("off", true);
    const none = gracePlayer({ graceNotes: false });
    none.updateGraceNoteControls();
    expect(none.domBinding.graceNoteControls.classList.toggle).toHaveBeenCalledWith("hidden", true);
  });

  test("with them off the audio has none, and they are not shortened or given a volume", () => {
    const player = gracePlayer({ graceNotesOn: false });
    const sequence = { tracks: [[{ cmd: "note", volume: 1, start: 0, duration: 0.1 }, { cmd: "note", volume: 127, start: 0.1, duration: 0.4 }]] };
    player.instrument.shortenGraceNotes = jest.fn();
    player.instrument.fixGraceNoteVolume = jest.fn(({ sequence: s }) => s);
    const visualObj = {
      setUpAudio: jest.fn(() => sequence),
      getMeterFraction: () => ({ num: 4, den: 4 }),
      millisecondsPerMeasure: () => 2000,
      noteTimings: [],
      lines: [],
    };
    player.adaptSequenceToInstrument(visualObj);
    visualObj.setUpAudio({ voicesOff: true });
    expect(sequence.tracks[0]).toHaveLength(1);
    expect(sequence.tracks[0][0]).toMatchObject({ start: 0, duration: 0.5 });
    expect(player.instrument.shortenGraceNotes).not.toHaveBeenCalled();
    expect(player.instrument.fixGraceNoteVolume).not.toHaveBeenCalled();
  });
});

describe("the scale tune", () => {
  const el = () => ({ classList: { toggle: jest.fn() }, dataset: {} });

  function scalePlayer({ file = "ChanterScale.abc", files = ["./Other.abc", "./ChanterScale.abc"] } = {}) {
    const player = makePlayer();
    player.instrument = new Instrument({ possibleTunings: ["HP"] });
    if (file) player.instrument.getScaleTuneFile = jest.fn(() => file);
    player.songs = new ABCSongs({
      ioc: { ABCSong: class {}, Storage: class { get() {} set() {} } },
      bundledTunes: { abcFiles: files, abcSongs: files.map(() => "") },
    });
    player.changeSong = jest.fn();
    player.domBinding = { scaleTune: el() };
    return player;
  }

  test("a song is found by its file, whatever the folder spells in front", () => {
    const { songs } = scalePlayer();
    expect(songs.indexOfFile("ChanterScale.abc")).toBe(1);
    expect(songs.indexOfFile("./Other.abc")).toBe(0);
    expect(songs.indexOfFile("Missing.abc")).toBe(-1);
    expect(songs.indexOfFile(undefined)).toBe(-1);
  });

  test("the \"?\" opens the scale the instrument names", () => {
    const player = scalePlayer();
    player.scaleTune();
    expect(player.instrument.getScaleTuneFile).toHaveBeenCalledWith({ tuningKey: "HP" });
    expect(player.currentTuneIndex).toBe(1);
    expect(player.changeSong).toHaveBeenCalledWith({ currentTuneIndex: 1 });
  });

  test("an instrument without a scale, or a player without that song, does nothing", () => {
    const none = scalePlayer({ file: null });
    none.scaleTune();
    expect(none.changeSong).not.toHaveBeenCalled();
    const missing = scalePlayer({ files: ["./Other.abc"] });
    missing.scaleTune();
    expect(missing.changeSong).not.toHaveBeenCalled();
  });

  test("the \"?\" shows only when there is a scale to open, and says which tuning's", () => {
    const has = scalePlayer();
    has.updateScaleTuneControl();
    expect(has.domBinding.scaleTune.classList.toggle).toHaveBeenCalledWith("hidden", false);
    expect(has.domBinding.scaleTune.dataset.tooltip).toBe("Go to the scale tune for the HP tuning");
    const hasNot = scalePlayer({ file: null });
    hasNot.updateScaleTuneControl();
    expect(hasNot.domBinding.scaleTune.classList.toggle).toHaveBeenCalledWith("hidden", true);
  });
});
