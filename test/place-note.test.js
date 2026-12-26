const soundsCache = require("../src/js/abcjs/src/synth/sounds-cache");
const placeNote = require("../src/js/abcjs/src/synth/place-note");

//A stand-in for the browser's OfflineAudioContext that remembers what the note's gain and length were set to
function fakeContext() {
  const made = {};
  window.OfflineAudioContext = function OfflineAudioContext(channels, length, sampleRate) {
    made.length = length;
    made.sampleRate = sampleRate;
    made.ramps = [];
    this.destination = {};
    this.createBufferSource = () => ({
      connect() {},
      start() {},
      stop: (at) => { made.stoppedAt = at; },
    });
    this.createGain = () => ({
      connect() {},
      gain: { value: 0, linearRampToValueAtTime: (value, at) => made.ramps.push([value, at]) },
    });
    this.startRendering = () => {};
  };
  return made;
}

const sound = (extra) => ({ instrument: "bagpipe", pitch: 64, volume: 96, len: 1, pan: 0, tempoMultiplier: 2, ...extra });

describe("the release of a note", () => {
  beforeEach(() => { global.window = {}; soundsCache.bagpipe = { E4: {} }; });
  afterEach(() => { delete global.window; delete soundsCache.bagpipe; });

  test("is abcjs's 0.3 seconds unless the instrument says", () => {
    const made = fakeContext();
    placeNote.render(44100, sound());
    expect(made.ramps[1]).toEqual([0, 2.3]);
    expect(made.stoppedAt).toBe(2.5);
  });

  test("is what the instrument says", () => {
    const made = fakeContext();
    placeNote.render(44100, sound({ releaseSeconds: 0.06 }));
    expect(made.ramps[1][0]).toBe(0);
    expect(made.ramps[1][1]).toBeCloseTo(2.06);
    expect(made.stoppedAt).toBeCloseTo(2.26);
    expect(Math.abs(made.length - 2.26 * 44100)).toBeLessThanOrEqual(1);
  });

  test("is the default when it is not a number", () => {
    const made = fakeContext();
    placeNote.render(44100, sound({ releaseSeconds: NaN }));
    expect(made.ramps[1]).toEqual([0, 2.3]);
  });
});
