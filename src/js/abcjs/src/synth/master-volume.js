// The player's volume: one gain node between everything abcjs plays and the speakers, so that a change is heard at
// once, in a tune that is playing, in a note that is clicked, and in the next tune. 1 is the volume abcjs plays at.
var activeAudioContext = require('./active-audio-context');

var level = 1;
var gain;
var gainContext;

// The node every sound is connected to, instead of the context's destination
function masterOutput() {
	var ctx = activeAudioContext();
	if (!gain || gainContext !== ctx) {
		gain = ctx.createGain();
		gain.gain.value = level;
		gain.connect(ctx.destination);
		gainContext = ctx;
	}
	return gain;
}

// Sets the volume (0 is silent, 1 is abcjs's own, more is louder); returns it
function setMasterVolume(volume) {
	var number = Number(volume);
	level = isFinite(number) ? Math.max(0, number) : 1;
	if (gain) gain.gain.value = level;
	return level;
}

function getMasterVolume() {
	return level;
}

module.exports = { masterOutput: masterOutput, setMasterVolume: setMasterVolume, getMasterVolume: getMasterVolume };
