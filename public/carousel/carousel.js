import { PAINTINGS } from './paintings.js';
import { Card } from './card.js';
import { RipplePool } from './ripple-pool.js';
import { relative, sizes, growthAt, mixGrowth, rowBoxes, snapTarget, wheelStep, WHEEL_IDLE } from './layout.js';

const SETTINGS = {
  slide: 800,           // ms for a card to slide and grow into the large frame
  shown: 5,             // cards in view at once; the rest wait off to the sides
  haze: 320,            // ms for the small image to fade to haze; the ripple starts right after
  hold: 5500,           // ms each painting stays up in autoplay
  ripple: { dur: 1200, amp: 0.04, rainbow: 0.8, origin: [1, 0] },   // origin: [0, 1] is top-left, [1, 0] bottom-right
};
const DRAG_START = 6;   // px before a press counts as a drag

const $ = id => document.getElementById(id);
const stage = $('stage'), auto = $('auto'), live = $('live'), dotBar = $('dots');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const n = PAINTINGS.length;
const pool = new RipplePool(SETTINGS.ripple);
const cards = PAINTINGS.map(p => new Card(p, pool));
const easeInOut = t => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const easeOut = t => 1 - (1 - t) ** 3;
const wrap = i => ((i % n) + n) % n;

let size, pos = 0, growth = growthAt(0, n), target = 0, tween = null, drag = null, dragged = false;
let playing = !still.matches, hovering = false, held = 0, lastFrame = performance.now(), wheel = WHEEL_IDLE;

const dots = PAINTINGS.map((p, i) => {
  const b = Object.assign(document.createElement('button'), { type: 'button' });
  b.setAttribute('aria-label', `Show ${p.title}`);
  b.append(document.createElement('i'));
  return b;
});

// The dots' 32px hit areas overlap, so a pointer always means the dot it is closest to.
const gapTo = (b, x) => { const r = b.getBoundingClientRect(); return Math.abs(x - (r.left + r.right) / 2); };
const nearestDot = x => dots.reduce((best, b) => (gapTo(b, x) < gapTo(best, x) ? b : best));
const markDot = hit => dots.forEach(b => b.classList.toggle('near', b === hit));
dotBar.addEventListener('click', e => {
  const button = e.target.closest('button');
  if (button) show(dots.indexOf(e.detail ? nearestDot(e.clientX) : button));   // detail 0 is a keyboard press
});
dotBar.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') markDot(nearestDot(e.clientX)); });
dotBar.addEventListener('pointerleave', () => markDot(null));

function place() { rowBoxes(growth, pos, n, size).forEach(box => cards[box.i].place(box, size)); }

function measure() {
  const r = stage.getBoundingClientRect();
  const pad = parseFloat(getComputedStyle(document.querySelector('header')).paddingLeft);
  size = sizes(r.width - pad * 2, r.height, Math.min(SETTINGS.shown, n));
  place();
}

/** The active pill is a progress bar in reverse: full at the start, empty when the time is up. Full when paused. */
function showTime() {
  const dot = dots[wrap(target)];
  dot.style.setProperty('--spent', Math.min(1, held / SETTINGS.hold));
  dot.classList.toggle('counting', held > 0);
}

function label() {
  const i = wrap(target);
  dots.forEach(b => b.classList.remove('counting'));
  showTime();
  [cards.map(c => c.root), dots].forEach(list => list.forEach((node, k) =>
    (k === i ? node.setAttribute('aria-current', 'true') : node.removeAttribute('aria-current'))));
}

/** Slide to a position. Positions are not wrapped, so the row keeps moving the short way round. */
function go(to, { byUser = true, ease = easeInOut } = {}) {
  const changed = to !== target;
  const before = wrap(target), distance = Math.abs(to - pos);
  const far = distance > 2.01;                                // the card starts out of view
  const dur = SETTINGS.slide * (far ? 1.5 : distance > 1.5 ? 1.25 : 1);
  target = to;
  held = 0;
  if (still.matches) { pos = to; growth = growthAt(to, n); tween = null; place(); }
  else if (distance > 1e-4) tween = { from: pos, to, grewFrom: growth, growTo: growthAt(to, n), start: null, dur, ease };
  if (!changed) return;
  cards[before].leave();
  cards[wrap(to)].reveal(still.matches ? 0 : far ? dur * 0.45 : SETTINGS.haze);
  label();
  if (byUser) { const p = PAINTINGS[wrap(to)]; live.textContent = `${p.title}, ${p.by}`; }
}

function frame(now) {
  const dt = Math.min(now - lastFrame, 1000);
  lastFrame = now;
  if (tween) {
    tween = { ...tween, start: tween.start ?? now };          // clock starts on the first drawn frame, in step with the fade
    const t = Math.min(1, Math.max(0, (now - tween.start) / tween.dur));
    const e = tween.ease(t);
    pos = tween.from + (tween.to - tween.from) * e;
    growth = mixGrowth(tween.grewFrom, tween.growTo, e);
    if (t === 1) { pos = tween.to; tween = null; }
    place();
  }
  if (playing && !hovering && !drag && !tween) held += dt;
  showTime();
  if (held >= SETTINGS.hold) go(target + 1, { byUser: false });
  requestAnimationFrame(frame);
}

function setPlaying(on) { playing = on; held = 0; auto.setAttribute('aria-label', on ? 'Pause' : 'Play'); auto.classList.toggle('paused', !on); }

// Click a square or a dot: take the short way round
function show(i) { go(target + relative(i, target, n)); }
cards.forEach((c, i) => c.root.addEventListener('click', () => { if (!dragged) show(i); }));

// Tabbing to a card that runs off the edge brings it in, so it and its focus outline are fully visible
cards.forEach((c, i) => c.root.addEventListener('focus', () => {
  const r = c.frame.getBoundingClientRect();
  if (c.root.matches(':focus-visible') && (r.left < 4 || r.right > innerWidth - 4)) show(i);
}));

// Drag or swipe
stage.addEventListener('pointerdown', e => {
  dragged = false;
  if (e.button === 0 && e.isPrimary) drag = { id: e.pointerId, x: e.clientX, from: pos, lastX: e.clientX, lastT: e.timeStamp, v: 0 };
});
stage.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const unit = (size.big + size.small) / 2 + size.gap;
  if (!dragged) {
    if (Math.abs(e.clientX - drag.x) < DRAG_START) return;
    dragged = true;
    const caught = tween ? growth : null;                       // grabbed mid-slide: ease out of the current sizes
    tween = null;
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('dragging');
    drag = { ...drag, caught, x: e.clientX, from: pos, lastX: e.clientX, lastT: e.timeStamp };
    return;
  }
  const dt = Math.max(1, e.timeStamp - drag.lastT);
  const v = 0.6 * drag.v + 0.4 * (-(e.clientX - drag.lastX) / unit / dt * 1000);
  drag = { ...drag, lastX: e.clientX, lastT: e.timeStamp, v };
  pos = drag.from - (e.clientX - drag.x) / unit;
  const natural = growthAt(pos, n);
  growth = drag.caught ? mixGrowth(drag.caught, natural, Math.min(1, Math.abs(pos - drag.from) / 0.3)) : natural;
  place();
});
const release = e => {
  if (!drag || e.pointerId !== drag.id) return;
  const { from, v, lastT } = drag;
  drag = null;
  stage.classList.remove('dragging');
  if (dragged) go(snapTarget(Math.round(from), pos, e.timeStamp - lastT > 100 ? 0 : v), { ease: easeOut });
};
stage.addEventListener('pointerup', release);
stage.addEventListener('pointercancel', release);

// Wheel or trackpad
stage.addEventListener('wheel', e => {
  if (e.ctrlKey) return;                                        // pinch zoom
  e.preventDefault();
  const raw = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  const r = wheelStep(wheel, raw * (e.deltaMode === 1 ? 20 : 1), e.timeStamp);
  wheel = r.state;
  if (r.step) go(target + r.step);
}, { passive: false });

// Keyboard, autoplay button, hover pause
addEventListener('keydown', e => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!step || e.metaKey || e.ctrlKey || e.altKey) return;
  e.preventDefault();
  go(target + step);
});
auto.addEventListener('click', () => setPlaying(!playing));
stage.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') hovering = !!e.target.closest('.card'); });
stage.addEventListener('pointerleave', () => { hovering = false; });
still.addEventListener('change', () => { if (still.matches) setPlaying(false); });

async function start() {
  stage.append(...cards.map(c => c.root));
  dotBar.append(...dots);
  measure();
  new ResizeObserver(measure).observe(stage);
  label();
  setPlaying(playing);
  requestAnimationFrame(frame);
  await Promise.all(cards.map(async (c, i) => {
    try { await c.load(); } catch (err) { console.error(`Could not load ${c.item.src}`, err); return; }
    if (i === wrap(target)) c.reveal(100); else c.settle();
  }));
}
start();
