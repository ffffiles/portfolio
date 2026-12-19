// A few ripple canvases shared by all cards. Browsers cap how many WebGL canvases a page can run
// (about 8 on phones), so cards borrow one while they ripple instead of owning one each.
import { RippleReveal } from './ripple-reveal.js';

class SharedRipple extends RippleReveal {
  // The slot is scaled with CSS, so size the canvas from layout size, not the on-screen rect.
  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.cv.width = Math.max(1, Math.round(this.slot.offsetWidth * dpr));
    this.cv.height = Math.max(1, Math.round(this.slot.offsetHeight * dpr));
    this.draw();
  }
  finish() { super.finish(); this.opts.done(); }
  fallback() { this.opts.done(); }                // no WebGL: the image simply fades in
  stop() { cancelAnimationFrame(this.raf); }

  /** Move the canvas onto another slot. */
  attach(slot, opts) {
    this.stop();
    this.ro.disconnect();
    this.media = null;
    this.cv.classList.remove('on');
    this.slot = slot;
    this.opts = { ...this.opts, ...opts };
    slot.append(this.cv);
    this.resize();
    this.ro.observe(slot);
  }
}

export class RipplePool {
  constructor(opts, count = 3) {
    this.entries = Array.from({ length: count }, () => {
      const host = document.createElement('span');
      host.append(document.createElement('canvas'));
      return { ripple: new SharedRipple(host, { ...opts, done() {} }), owner: null, since: 0 };
    });
  }

  /** Borrow a free ripple, or the one in use the longest. onLost tells the card it was taken back. */
  take(slot, { bg, done, onLost }) {
    const entry = this.entries.reduce((a, b) => {
      if (!a.owner !== !b.owner) return a.owner ? b : a;
      return b.since < a.since ? b : a;
    });
    entry.owner?.onLost();
    Object.assign(entry, { owner: { onLost }, since: performance.now() });
    entry.ripple.attach(slot, { bg, done });
    return entry.ripple;
  }

  release(ripple) {
    ripple.stop();
    ripple.cv.classList.remove('on');
    const entry = this.entries.find(e => e.ripple === ripple);
    if (entry) entry.owner = null;
  }
}
