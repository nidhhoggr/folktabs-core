//For the note diagram, with gracenotes (see ABCPlayer.showNoteWithGraceNotes)
export const FALLBACK_GRACE_MS = 90; //for when the tune's timing cannot be worked out

//How many milliseconds a duration of the sequence lasts. Durations are in whole notes, and the synth turns them into
//time as: duration / the size of a measure in whole notes * the milliseconds in a measure, at the tempo that the tune
//is written with (the player writes its tempo into the tune) and the warp of the audio controls.
//(Not the player's tempo number: it is not in beats per minute of the tune's own beat.)
export function durationToMs({duration, visualObj, warp = 100}) {
  const meter = visualObj?.getMeterFraction?.();
  const msPerMeasure = visualObj?.millisecondsPerMeasure?.();
  const ms = ((duration / (meter?.num / meter?.den)) * msPerMeasure * 100) / (warp || 100);
  return Number.isFinite(ms) && ms > 0 ? ms : FALLBACK_GRACE_MS;
}

//The notes of a tune as written that have gracenotes. The player's note timings are made from them each time (abcjs's
//setTiming copies their gracenotes), so a change to the timings has to be made to these too.
export function notesWithGraceNotes(visualObj) {
  const found = [];
  (visualObj?.lines || []).forEach((line) => (line.staff || []).forEach((staff) => (staff.voices || []).forEach((voice) => {
    voice.forEach((element) => element?.midiGraceNotePitches?.length && found.push(element));
  })));
  return found;
}
