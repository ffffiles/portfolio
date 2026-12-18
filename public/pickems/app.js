import { CardFx, FADE_MS, TIERS } from './rays.js';

var ACCENT = '#FF4655'; // also --accent in style.css
var RIPPLE = { ms: 800, strength: 0.03, rainbow: 0.8 };
var SLOW_FRAME_MS = 24;
var SLOW_FRAMES = 15;
var RECOVER_FRAMES = 300; // after this many smooth frames, try the better level once more
var MIN_FRAME_MS = 10; // 120 Hz and faster screens draw every other frame
var TAPE_MS = 800;
var TAPE_SPEED = 300; // px per second: both tapes move this far each second, whatever the name
var TAPE_REPEATS = 36; // enough to fill a very wide screen
var TOUCH_HOLD_MS = 1600; // on touch screens the rays play this long after a pick, then stop
var FONT_WAIT_MS = 800; // hold the load-in for Tungsten, but never longer than this
var TILT_DEG = 10; // how far a hovered card leans at its edges
var TEAM_LABELS = ['LOUD', 'Team Vitality'];

// Where an event landed on the card, as [x, y] from its bottom-left corner, 0 to 1. Centre if it has no position.
function localUV(e) {
  var r = e.currentTarget.getBoundingClientRect();
  if (!r.width || (!e.clientX && !e.clientY)) return [0.5, 0.5];
  return [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height];
}

// Lean the card away under the cursor. Only the card face turns; the hover area stays flat, so edges don't flicker.
function tilt(card, uv) {
  var lean = function (v) { return (Math.min(1, Math.max(0, v)) * 2 - 1) * TILT_DEG; };
  card.style.setProperty('--rx', lean(uv[1]).toFixed(2) + 'deg');
  card.style.setProperty('--ry', lean(uv[0]).toFixed(2) + 'deg');
}

class Pickems {
  constructor() {
    this.state = {};
    this.cards = Array.from(document.querySelectorAll('.card'));
    this.shaker = document.querySelector('.shaker');
    this.bindCards();
  }

  // Merge a change into the state and update the page to match.
  setState(change) {
    this.state = Object.assign({}, this.state, change);
    this.render();
  }

  start() {
    this.timers = [];
    this.tier = this.bestTier = this.startTier();
    this.mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.noHover = window.matchMedia('(hover: none)');
    this.fx = [];
    this.holdForFont();
    // Set the graphics up while the page is idle, after the load-in, so neither stutters.
    this.warm = setTimeout(() => { this.getFx(0); this.getFx(1); }, 1000);
  }

  // Start the load-in once Tungsten is ready, so the letters don't change font mid-roll.
  holdForFont() {
    if (!document.fonts || !document.fonts.load) return;
    var go = () => { clearTimeout(this.fontWait); if ((this.state || {}).loading) this.setState({ loading: false }); };
    this.setState({ loading: true });
    this.fontWait = setTimeout(go, FONT_WAIT_MS);
    document.fonts.load('700 128px Tungsten').then(go, go);
  }

  // Phones, tablets and small laptops start one quality level down.
  startTier() {
    var small = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
    return small || window.matchMedia('(pointer: coarse)').matches ? 1 : 0;
  }

  // A card's effect, created on first use. Without WebGL the card shows still CSS rays instead.
  getFx(i) {
    if (!this.fx) return null;
    if (this.fx[i] === undefined) {
      var cv = this.cards[i].querySelector('.reveal');
      try {
        this.fx[i] = new CardFx(cv, i);
        this.fx[i].setTier(this.tier);
      } catch (err) {
        console.warn('WebGL rays unavailable; using still rays.', err);
        this.fx[i] = null;
        if (cv) cv.setAttribute('data-flat', '');
      }
    }
    return this.fx[i];
  }

  fxOpts() { return { accent: ACCENT, amp: RIPPLE.strength, rainbow: RIPPLE.rainbow }; }

  // One loop draws whichever cards are showing or fading, then stops.
  runFx() {
    if (this.fxRaf) return;
    var self = this, last = 0, frames = 0;
    var frame = function (now) {
      self.fxRaf = requestAnimationFrame(frame);
      var gap = last ? now - last : 1000 / 60;
      if (last && gap < MIN_FRAME_MS) return;
      last = now;
      if (++frames > 3) self.watchSpeed(gap);
      var opts = self.fxOpts(), busy = false;
      self.fx.forEach(function (fx) {
        if (!fx || !fx.visible) return;
        if (!fx.shown && now - fx.hiddenAt >= FADE_MS) { fx.clear(); return; }
        busy = true;
        if (fx.tier !== self.tier) fx.setTier(self.tier);
        fx.step(now, Math.min(0.05, gap / 1000), RIPPLE.ms);
        fx.draw(opts);
      });
      if (!busy) { cancelAnimationFrame(self.fxRaf); self.fxRaf = 0; }
    };
    this.fxRaf = requestAnimationFrame(frame);
  }

  // Drop a quality level when frames keep arriving late. Long gaps are a hidden tab, not a slow device.
  watchSpeed(gap) {
    if (gap > 250) return;
    this.slow = gap > SLOW_FRAME_MS ? (this.slow || 0) + 1 : Math.max(0, (this.slow || 0) - 0.5);
    this.smooth = gap > SLOW_FRAME_MS ? 0 : (this.smooth || 0) + 1;
    if (this.slow >= SLOW_FRAMES && this.tier < TIERS.length - 1) {
      this.tier += 1;
      this.slow = this.smooth = 0;
    } else if (this.smooth >= RECOVER_FRAMES && this.tier > this.bestTier && !this.retried) {
      this.tier -= 1;
      this.smooth = 0;
      this.retried = true;
    }
  }

  hoverIn(i, uv, ptr) {
    var now = performance.now(), fx = this.getFx(i);
    this.setState({ hover: i });
    this.fx.forEach(function (other, k) { if (other && k !== i) other.hide(now); });
    if (fx) {
      fx.ptr = this.mq.matches ? null : ptr;
      fx.show(uv, this.mq.matches);
      if (this.mq.matches) { fx.setTier(this.tier); fx.draw(this.fxOpts()); return; }
    }
    this.runFx();
  }

  hoverOut(i) {
    var fx = this.fx && this.fx[i];
    if ((this.state || {}).hover === i) this.setState({ hover: null });
    if (!fx) return;
    fx.hide(performance.now());
    if (this.mq.matches) fx.clear(); else this.runFx();
  }

  // One clock for both tapes: each frame both move TAPE_SPEED * dt px, the top one left and the bottom
  // one right. Every item on a strip is the same width, so wrapping at one item is seamless.
  runTapes() {
    if (this.tapeRaf || !this.mq || this.mq.matches || !(this.state || {}).tape) return;
    var self = this, last = 0, travelled = 0, tracks = [];
    var find = function () {
      tracks = Array.prototype.map.call(document.querySelectorAll('.track'), function (el) {
        return { el: el, item: el.offsetWidth / TAPE_REPEATS, right: el.parentNode.classList.contains('tape-bot') };
      });
    };
    var step = function (now) {
      if (!tracks.length || !tracks[0].el.isConnected) find();
      if (!tracks.length) { self.tapeRaf = 0; return; }
      travelled += last ? TAPE_SPEED * Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      tracks.forEach(function (tr) {
        if (!tr.item) return;
        var shift = travelled % tr.item;
        tr.el.style.transform = 'translate3d(' + (tr.right ? shift - tr.item : -shift).toFixed(2) + 'px,0,0)';
      });
      self.tapeRaf = requestAnimationFrame(step);
    };
    this.tapeRaf = requestAnimationFrame(step);
  }

  later(ms, fn) { this.timers.push(setTimeout(fn, ms)); }

  pick(i) {
    (this.timers || []).forEach(clearTimeout);
    this.timers = [];
    this.later(20, () => this.setState({ tape: 'in' }));
    this.later(TAPE_MS, () => this.setState({ tape: 'out' }));
    this.later(TAPE_MS + 320, () => this.setState({ tape: null }));
    if (this.noHover.matches) this.later(TOUCH_HOLD_MS, () => this.hoverOut(i));
    if (this.mq.matches) { this.setState({ picked: i, fxCard: null, phase: null, shake: false, tape: null }); return; }
    if (this.fx[i]) this.fx[i].pulse();
    this.setState({ picked: i, fxCard: i, phase: 'flash', shake: false, tape: null });
    this.later(25, () => this.setState({ phase: 'invert', shake: true }));
    this.later(70, () => this.setState({ phase: null }));
    this.later(95, () => this.setState({ phase: 'invert' }));
    this.later(125, () => this.setState({ phase: null }));
    this.later(200, () => this.setState({ shake: false }));
  }

  bindCards() {
    this.cards.forEach((card, i) => {
      // Touch screens have no hover, so a tap plays the hover effect and picks in one go.
      card.addEventListener('click', (e) => {
        if (this.noHover.matches) this.hoverIn(i, localUV(e), null);
        this.pick(i);
      });
      card.addEventListener('mouseenter', (e) => {
        if (this.noHover.matches) return;
        var uv = localUV(e);
        tilt(card, this.mq.matches ? [0.5, 0.5] : uv);
        this.hoverIn(i, uv, [e.clientX, e.clientY]);
      });
      card.addEventListener('mousemove', (e) => {
        if (this.noHover.matches || this.mq.matches) return;
        tilt(card, localUV(e));
        var fx = this.fx[i];
        if (fx && fx.shown) fx.ptr = [e.clientX, e.clientY];
      });
      card.addEventListener('focus', () => {
        if (this.noHover.matches || !card.matches(':focus-visible')) return;
        tilt(card, [0.5, 0.5]);
        this.hoverIn(i, [0, 1], null);
      });
      var leave = () => { if (!this.noHover.matches) this.hoverOut(i); };
      card.addEventListener('mouseleave', leave);
      card.addEventListener('blur', leave);
    });
  }

  render() {
    var s = this.state;
    this.shaker.classList.toggle('shake', !!s.shake);
    this.shaker.classList.toggle('is-loading', !!s.loading);
    this.cards.forEach(function (card, i) {
      card.classList.toggle('is-hover', s.hover === i);
      card.classList.toggle('is-shrunk', s.hover != null && s.hover !== i);
      card.classList.toggle('is-dim', s.picked != null && s.picked !== i && s.hover !== i);
      card.setAttribute('aria-pressed', String(s.picked === i));
      card.querySelector('.fx').classList.toggle('impact', s.fxCard === i && s.phase === 'invert');
      card.querySelector('.flash').classList.toggle('on', s.fxCard === i && s.phase === 'flash');
    });
    this.renderTapes(s);
    this.runTapes();
  }

  // The tapes only exist while they show, so each pick plays them from the start.
  renderTapes(s) {
    if (!s.tape) {
      (this.tapes || []).forEach(function (t) { t.remove(); });
      this.tapes = null;
      return;
    }
    this.tapes = this.tapes || ['tape-top', 'tape-bot'].map((side) => {
      var tape = document.createElement('div'), track = document.createElement('div');
      tape.className = 'tape ' + side;
      tape.setAttribute('aria-hidden', 'true');
      track.className = 'track';
      for (var n = 0; n < TAPE_REPEATS; n++) {
        var name = document.createElement('span');
        name.textContent = TEAM_LABELS[s.picked];
        track.appendChild(name);
      }
      tape.appendChild(track);
      this.shaker.parentNode.appendChild(tape);
      return tape;
    });
    this.tapes.forEach(function (t) { t.classList.toggle('out', s.tape === 'out'); });
  }
}

new Pickems().start();
