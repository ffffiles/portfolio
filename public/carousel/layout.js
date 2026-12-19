// Pure geometry and input maths for the carousel. No DOM in here, so it can be tested in Node.
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** Signed distance of card i from position pos on a loop of n cards, in [-n/2, n/2). */
export function relative(i, pos, n) {
  const d = (((i - pos + n / 2) % n) + n) % n;
  return d - n / 2;
}

/** Card sizes for a stage that shows n cards at once. The large frame is 4:5 and the small cards are square. */
export function sizes(stageW, stageH, n, { ratio = 1.25, caption = 56, minSmall = 84, fill = 0.9, shrink = 0.85 } = {}) {
  // fill: how much of the stage height the large frame may use; the rest is white space
  const gap = clamp(stageW * 0.012, 8, 18);
  const big = Math.max(120, Math.min(stageW * (stageW < 500 ? 0.74 : 0.66), (stageH * fill - caption) / ratio));
  const even = (stageW - big - gap * (n - 1)) / (n - 1);   // fills the row edge to edge
  const small = clamp(even, minSmall, big * 0.54) * shrink;   // shrink: unselected cards, as a share of the full-row size
  return { gap, big, bigH: big * ratio, small, shown: n };
}

/** How grown each card is (0 small, 1 large) when the row rests at, or is dragged through, pos. Sums to 1. */
export const growthAt = (pos, n) =>
  Array.from({ length: n }, (_, i) => Math.max(0, 1 - Math.abs(relative(i, pos, n))));

/** Blend two growth lists. Cards that are small in both stay small, so a long jump never swells the ones it passes. */
export const mixGrowth = (a, b, t) => a.map((g, i) => g + (b[i] - g) * t);

/** Boxes for the whole row: left edge (from the stage centre), width, height and opacity, in card order. */
export function rowBoxes(growth, pos, n, { gap, big, bigH, small, shown }) {
  const cards = growth
    .map((grow, i) => ({ i, grow, rel: relative(i, pos, n), width: small + (big - small) * grow }))
    .sort((a, b) => a.rel - b.rel);
  const placed = cards.reduce((row, c) => {
    const prev = row.at(-1);
    return [...row, { ...c, x: prev ? prev.x + prev.width + gap : 0 }];
  }, []);
  // The stage centre follows the cards in proportion to how grown they are.
  const centre = placed.reduce((sum, c) => sum + c.grow * (c.x + c.width / 2), 0);
  return placed
    .map(c => ({
      i: c.i, grow: c.grow, left: c.x - centre, width: c.width,
      height: small + (bigH - small) * c.grow,
      opacity: clamp((shown / 2 - Math.abs(c.rel)) * 2.5, 0, 1),   // only the cards in view; also hides the loop point
    }))
    .sort((a, b) => a.i - b.i);
}

/** Turns a drag release into a whole-card target. velocity is in cards per second. */
export function snapTarget(start, pos, velocity) {
  const thrown = pos + clamp(velocity * 0.18, -0.6, 0.6);
  const moved = pos - start;
  if (Math.abs(moved) > 0.12 && Math.abs(moved) < 0.6 && moved * velocity >= 0) return start + Math.sign(moved);
  return Math.round(thrown);
}

/** Wheel reducer: one step per swipe, ignoring trackpad momentum. Returns { state, step }. */
export const WHEEL_IDLE = { last: -1e9, size: 0, sum: 0, armed: true, stepped: -1e9 };
export function wheelStep(state, delta, now, threshold = 30) {
  const size = Math.abs(delta);
  const quiet = now - state.last > 160;
  const pushedAgain = size > state.size * 1.4 + 6 && now - state.stepped > 700;
  const fresh = quiet || (!state.armed && pushedAgain);
  const armed = state.armed || fresh;
  const sum = armed ? (fresh ? 0 : state.sum) + delta : 0;
  const step = armed && Math.abs(sum) >= threshold ? Math.sign(sum) : 0;
  return {
    step,
    state: { last: now, size, sum: step ? 0 : sum, armed: armed && !step, stepped: step ? now : state.stepped },
  };
}
