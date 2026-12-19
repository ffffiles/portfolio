// One card: caption, small image, blurred haze underneath, and a borrowed ripple canvas on top.
const el = (tag, cls, ...kids) => {
  const node = Object.assign(document.createElement(tag), { className: cls });
  node.append(...kids);
  return node;
};

/** Crop img to 4:5 around its focus point, drawn at w × h. */
function crop(img, [fx, fy], w, h) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * k, dh = img.naturalHeight * k;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (w - dw) * fx, (h - dh) * fy, dw, dh);
  return c;
}

function averageColour(canvas) {
  const one = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
  one.drawImage(canvas, 0, 0, 1, 1);
  return [...one.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v / 255);
}

/** Soft blur: shrink to a few pixels, then double in size step by step so no grid shows. */
function haze(canvas) {
  return [[16, 20], [5, 6], [10, 12], [20, 24], [40, 48], [80, 96], [160, 192]].reduce((from, [w, h]) => {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(from, 0, 0, w, h);
    return c;
  }, canvas);
}

const BY_LINE = 14 * 1.25;   // px height of the artist line: font size x line height, as in .cap in style.css
const LEAVE = 200;    // ms for an interrupted ripple to clear; matches .leaving in style.css

export class Card {
  constructor(item, pool) {
    this.item = item;
    this.pool = pool;
    this.ready = false;
    this.img = Object.assign(el('img', ''), { alt: '', draggable: false, crossOrigin: 'anonymous' });
    this.img.style.objectPosition = item.focus.map(v => v * 100 + '%').join(' ');
    this.slot = el('span', 'slot', this.img);
    this.frame = el('span', 'frame', this.slot);
    this.name = el('b', '', item.title);
    this.by = el('small', '', `${item.by}, ${item.year}`);
    this.cap = el('span', 'cap', this.name, this.by);
    this.root = Object.assign(el('button', 'card', this.cap, this.frame), { type: 'button' });
    this.root.setAttribute('aria-label', `${item.title}, ${item.by}, ${item.year}`);
  }

  async load() {
    this.img.src = this.item.src;
    await this.img.decode();
    const mid = crop(this.img, this.item.focus, 64, 80);
    this.slot.style.backgroundImage = `url(${haze(mid).toDataURL()})`;
    this.bg = averageColour(mid);
    this.ready = true;
  }

  /** Fade the small image to haze, then ripple the painting in. */
  reveal(fade) {
    if (!this.ready) return;
    const opacity = getComputedStyle(this.img).opacity;
    this.cancel();
    this.drop();
    this.slot.classList.remove('leaving');
    this.img.classList.remove('on');
    // The ripple waits for the fade itself, not a timer, so a slow frame can't overlap the two.
    this.fade = this.img.animate([{ opacity }, { opacity: 0 }], { duration: fade, easing: 'ease-out', fill: 'forwards' });
    this.fade.onfinish = () => {
      this.ripple = this.pool.take(this.slot, {
        bg: this.bg, done: () => { if (!this.slot.classList.contains('leaving')) this.settle(); }, onLost: () => { this.ripple = null; },
      });
      this.ripple.cv.classList.add('on');
      this.ripple.reveal(crop(this.img, this.item.focus, 1024, 1280));
    };
  }

  cancel() { clearTimeout(this.timer); this.fade?.cancel(); this.ripple?.stop(); }

  /** Give the ripple canvas back. */
  drop() {
    if (this.ripple) this.pool.release(this.ripple);
    this.ripple = null;
  }

  /** The viewer moved on: clear the reveal quickly. The ripple keeps moving as it fades, so it never looks frozen. */
  leave() {
    if (!this.ready) return;
    clearTimeout(this.timer);
    const opacity = getComputedStyle(this.img).opacity;
    this.slot.classList.add('leaving');
    this.img.classList.add('on');
    this.fade?.cancel();
    this.fade = this.img.animate([{ opacity }, { opacity: 1 }], { duration: LEAVE, easing: 'ease-out' });
    this.ripple?.cv.classList.remove('on');
    this.timer = setTimeout(() => { this.drop(); this.slot.classList.remove('leaving'); }, LEAVE);
  }

  /** Show the plain image, at any size. */
  settle() {
    if (!this.ready) return;
    this.cancel();
    this.img.classList.add('on');
    // keep the last ripple frame up until the image underneath has faded in
    this.timer = setTimeout(() => this.drop(), 450);
  }

  place({ left, width, height, grow, opacity }, size) {
    Object.assign(this.slot.style, {
      width: size.big + 'px', height: size.bigH + 'px',
      transform: `translate(-50%, -50%) scale(${width / size.big})`,
    });
    Object.assign(this.frame.style, { width: width + 'px', height: height + 'px' });
    Object.assign(this.root.style, {
      transform: `translateX(${left}px)`, opacity, visibility: opacity ? 'visible' : 'hidden', zIndex: grow > 0.5 ? 1 : 0,
    });
    // As the card grows, the title first makes room, then the artist fades in, so the text is never cut off midway.
    const room = Math.min(1, Math.max(0, (grow - 0.55) / 0.3)), shown = Math.max(0, (grow - 0.85) / 0.15);
    Object.assign(this.by.style, { height: room * BY_LINE + 'px', opacity: shown, visibility: shown ? 'visible' : 'hidden' });
    this.cap.style.opacity = width < 120 ? 0 : 0.6 + grow * 0.4;   // no room for names on very small squares
  }
}
