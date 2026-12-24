//Draws which holes of a chanter to cover for a note, as an svg to put in the page.
//
//holes: the names of the holes, top to bottom, the first being the thumb hole on the back (see
//instruments/ghb.js); fingering: for each hole, 1 when it is covered and 0 when it is open.
//The back hole is drawn to the left of the front ones, level with the left index finger.
const FRONT_X = 38;
const THUMB_X = 12;
const TOP = 12;
const SPACING = 17;
const RADIUS = 6;
const WIDTH = 56;
const HEIGHT = 130;

export function fingeringDiagram({holes, fingering, className = "fingering"} = {}) {
  if (!Array.isArray(fingering) || fingering.length !== holes?.length) return "";
  const circles = holes.map((hole, i) => {
    const covered = !!fingering[i];
    const isThumb = i === 0;
    const x = isThumb ? THUMB_X : FRONT_X;
    //the front holes start at the top; the thumb is level with the first of them
    const y = TOP + (isThumb ? 0 : i - 1) * SPACING;
    return `<circle class="${covered ? "covered" : "open"}${isThumb ? " thumb" : ""}" cx="${x}" cy="${y}" r="${RADIUS}"><title>${hole}: ${covered ? "covered" : "open"}</title></circle>`;
  });
  const description = holes.map((hole, i) => `${hole} ${fingering[i] ? "covered" : "open"}`).join(", ");
  return `<svg class="${className}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${description}">${circles.join("")}</svg>`;
}

export default fingeringDiagram;
