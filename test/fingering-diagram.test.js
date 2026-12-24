import { fingeringDiagram } from "../src/js/fingering-diagram";

//a chanter with a thumb hole on the back and seven in front, as the Great Highland Bagpipe's (see instruments/ghb.js
//in that app)
const HOLES = ["Left thumb", "Left index", "Left middle", "Left ring", "Right index", "Right middle", "Right ring", "Right pinky"];
const FINGERINGS = {
  67: [1, 1, 1, 1, 1, 1, 1, 1], //every hole covered
  69: [1, 1, 1, 1, 1, 1, 1, 0], //all but the bottom one
  81: [0, 1, 1, 1, 1, 1, 1, 0], //the thumb hole open
};

const count = (html, re) => (html.match(re) || []).length;

describe("fingeringDiagram", () => {
  test("draws a circle for each hole, covered or open as the fingering says", () => {
    const html = fingeringDiagram({ holes: HOLES, fingering: FINGERINGS[69] });
    expect(count(html, /<circle/g)).toBe(8);
    expect(count(html, /class="covered/g)).toBe(7);
    expect(count(html, /class="open/g)).toBe(1);
  });

  test("marks the thumb hole, which is on the back", () => {
    const html = fingeringDiagram({ holes: HOLES, fingering: FINGERINGS[81] });
    expect(count(html, /class="[^"]*thumb"/g)).toBe(1);
    expect(html).toMatch(/class="open thumb"/);
  });

  test("describes the fingering for a screen reader", () => {
    const html = fingeringDiagram({ holes: HOLES, fingering: FINGERINGS[67] });
    expect(html).toContain('aria-label="Left thumb covered, Left index covered');
    expect(html).toContain("Right pinky covered");
  });

  test("uses the class it is given", () => {
    expect(fingeringDiagram({ holes: HOLES, fingering: FINGERINGS[67], className: "mine" })).toMatch(/<svg class="mine"/);
  });

  test("draws nothing without a fingering for each hole", () => {
    expect(fingeringDiagram({ holes: HOLES, fingering: undefined })).toBe("");
    expect(fingeringDiagram({ holes: HOLES, fingering: [1, 0] })).toBe("");
    expect(fingeringDiagram()).toBe("");
  });
});
