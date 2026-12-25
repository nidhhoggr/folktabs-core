import ABCPlayer from "../src/js/player";
import { durationToMs, notesWithGraceNotes } from "../src/js/grace-diagram";

const METER_4_4 = { getMeterFraction: () => ({ num: 4, den: 4 }) };

//the part of the player that draws the diagram, with a sequence of two gracenotes and the note they belong to
function makeFake({ graceNotes = 2, capable = true, msPerMeasure = 4000 } = {}) {
  const shown = [];
  return {
    shown,
    hasGraceNotes: () => capable,
    setNoteDiagram: (args) => { shown.push(args.pitchIndex); },
    currentSong: {
      entireNoteSequence: [
        { pitchIndex: 81, isGraceNote: true, duration: 0.025 }, //100 ms
        { pitchIndex: 79, isGraceNote: true, duration: 0.05 }, //200 ms
        { pitchIndex: 74, graceNotes },
      ],
    },
    audioParams: { visualObj: { ...METER_4_4, millisecondsPerMeasure: () => msPerMeasure } },
    showNoteWithGraceNotes: ABCPlayer.prototype.showNoteWithGraceNotes,
  };
}
const show = (player, args) => player.showNoteWithGraceNotes({ index: 2, pitchIndex: 74, duration: 0.25, ...args });

describe("the note diagram, with gracenotes", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test("shows each gracenote for as long as it sounds, then the note", () => {
    const player = makeFake();
    show(player);
    expect(player.shown).toEqual([81]);
    jest.advanceTimersByTime(99);
    expect(player.shown).toEqual([81]);
    jest.advanceTimersByTime(1);
    expect(player.shown).toEqual([81, 79]);
    jest.advanceTimersByTime(199);
    expect(player.shown).toEqual([81, 79]);
    jest.advanceTimersByTime(1);
    expect(player.shown).toEqual([81, 79, 74]);
  });

  test("goes at the tempo of the audio", () => {
    const player = makeFake({ msPerMeasure: 2000 }); //twice as fast: 50 ms and 100 ms
    show(player);
    jest.advanceTimersByTime(50);
    expect(player.shown).toEqual([81, 79]);
    jest.advanceTimersByTime(100);
    expect(player.shown).toEqual([81, 79, 74]);
  });

  test("shows only the note when it has no gracenotes", () => {
    const player = makeFake({ graceNotes: 0 });
    show(player);
    jest.runAllTimers();
    expect(player.shown).toEqual([74]);
  });

  test("shows only the note when the instrument has no gracenotes", () => {
    const player = makeFake({ capable: false });
    show(player);
    jest.runAllTimers();
    expect(player.shown).toEqual([74]);
  });

  test("the next note takes over from gracenotes that are still being shown", () => {
    const player = makeFake();
    show(player);
    show(player, { pitchIndex: 70 });
    jest.runAllTimers();
    expect(player.shown.filter((p) => p === 74).length).toBe(0);
    expect(player.shown.filter((p) => p === 70).length).toBe(1);
  });

  test("a note drawn some other way (a click on the score) stops the gracenotes that are being shown", () => {
    const player = makeFake();
    show(player);
    expect(player.shown).toEqual([81]);
    //the player's own setNoteDiagram: it clears the steps before it draws (here it has nothing to draw on)
    ABCPlayer.prototype.setNoteDiagram.call({ graceDiagramTimer: player.graceDiagramTimer, playerOptions: { showNoteDiagram: false } }, { pitchIndex: 69 });
    jest.runAllTimers();
    expect(player.shown).toEqual([81]);
  });
});

describe("how long a duration sounds", () => {
  test("is the measure's time, shared by the duration's share of the measure", () => {
    const visualObj = { ...METER_4_4, millisecondsPerMeasure: () => 4000 };
    expect(durationToMs({ duration: 0.25, visualObj })).toBe(1000);
    expect(durationToMs({ duration: 0.25, visualObj, warp: 200 })).toBe(500);
  });

  test("works for 6/8 at Q:80 (80 eighth notes a minute): a gracenote of 1/24 lasts 250 ms", () => {
    const pipes = { getMeterFraction: () => ({ num: 6, den: 8 }), millisecondsPerMeasure: () => 4500 };
    expect(durationToMs({ duration: 1 / 24, visualObj: pipes })).toBeCloseTo(250, 5);
  });

  test("falls back to a short time when the tune's timing is not known", () => {
    expect(durationToMs({ duration: 0.25, visualObj: undefined })).toBe(90);
    expect(durationToMs({ duration: 0.25, visualObj: { getMeterFraction: () => ({}) } })).toBe(90);
  });
});

describe("the written notes that have gracenotes", () => {
  test("are found in every voice of every staff and line", () => {
    const withGrace = { midiGraceNotePitches: [{ durationInMeasures: 0.1 }] };
    const other = { midiGraceNotePitches: [{ durationInMeasures: 0.2 }] };
    const visualObj = {
      lines: [
        { staff: [{ voices: [[{ midiGraceNotePitches: [] }, withGrace, {}], [other]] }] },
        {},
      ],
    };
    expect(notesWithGraceNotes(visualObj)).toEqual([withGrace, other]);
    expect(notesWithGraceNotes(visualObj)[0]).toBe(withGrace); //the notes themselves, to change them
  });

  test("none for a tune without lines", () => {
    expect(notesWithGraceNotes({})).toEqual([]);
    expect(notesWithGraceNotes(undefined)).toEqual([]);
  });
});
