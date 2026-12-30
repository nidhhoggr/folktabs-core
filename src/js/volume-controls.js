//The volume of the player: a slider that sets how loud everything is (the tune, the drones, a note that is clicked).
//The sound goes through one gain node in abcjs (abcjs.synth.setMasterVolume), so a change is heard at once, even while
//a tune plays. The volume is kept in the browser, so the next visit has it.
//
//Markup: .volumeControls > .title + .controls > (input.volumeSlider[type=range] + span.currentVolume)
export const VOLUME_STORAGE_KEY = "folktabs.volume";
export const VOLUME_MIN = 0;
export const VOLUME_MAX = 150; //percent: 100 is the volume the player always had
export const VOLUME_DEFAULT = 100;
export const VOLUME_STEP = 5;

//A volume as the percent the slider shows: a whole number between the limits; the default for anything else
export function clampVolume(value) {
  const number = Math.round(Number(value));
  if (value === null || value === undefined || value === "" || !Number.isFinite(number)) return VOLUME_DEFAULT;
  return Math.min(VOLUME_MAX, Math.max(VOLUME_MIN, number));
}

//The volume kept in the browser (storage may be missing or refuse, as in a private window)
export function readStoredVolume(storage) {
  try {
    return clampVolume(storage?.getItem(VOLUME_STORAGE_KEY));
  } catch (error) {
    return VOLUME_DEFAULT;
  }
}

function storeVolume(storage, percent) {
  try {
    storage?.setItem(VOLUME_STORAGE_KEY, String(percent));
  } catch (error) {
    //the volume is just not kept
  }
}

//Connects the slider to the player. Returns { setVolume, getVolume }, or undefined when the page has no slider.
export function bindVolumeControls({ player, root = document, storage = globalThis.localStorage } = {}) {
  const slider = root.querySelector(".volumeSlider");
  if (!slider || !player?.abcjs?.synth?.setMasterVolume) return undefined;
  const readout = root.querySelector(".currentVolume");
  let percent = readStoredVolume(storage);

  const show = () => {
    slider.value = String(percent);
    slider.setAttribute("aria-valuetext", `${percent} percent`);
    if (readout) readout.textContent = `${percent}%`;
    slider.dataset.tooltip = percent === 0 ? "Muted" : `Volume ${percent}% (double-click for ${VOLUME_DEFAULT}%)`;
  };
  const setVolume = (value, { keep = true } = {}) => {
    percent = clampVolume(value);
    player.abcjs.synth.setMasterVolume(percent / 100);
    show();
    if (keep) storeVolume(storage, percent);
    return percent;
  };

  slider.min = String(VOLUME_MIN);
  slider.max = String(VOLUME_MAX);
  slider.step = String(VOLUME_STEP);
  slider.addEventListener("input", () => setVolume(slider.value));
  slider.addEventListener("dblclick", () => setVolume(VOLUME_DEFAULT));
  readout?.addEventListener("dblclick", () => setVolume(VOLUME_DEFAULT));
  setVolume(percent, { keep: false });
  return { setVolume, getVolume: () => percent };
}
