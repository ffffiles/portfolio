// RippleReveal: reveal an image or video with a single blurred ripple from a corner.
// Markup: <div class="slot"><canvas></canvas></div>  (give .slot a size and overflow:hidden)
const VERT = `attribute vec2 a; varying vec2 v; void main(){ v = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }`;
const FRAG = `
precision highp float;
varying vec2 v;
uniform sampler2D tex;
uniform vec2 res, img, o;        // o: ripple origin in uv (0,1 = top-left)
uniform float t, amp, rb;        // rb: rainbow edge strength, 0..1
uniform vec3 bg;                // colour the unrevealed haze darkens toward
const float W = .5;              // width of the soft front, as a share of the card
const int TAPS = 14;
vec2 cover(vec2 p){ float k = max(res.x / img.x, res.y / img.y); return (p - .5) * res / (img * k) + .5; }
vec3 samp(vec2 q, vec2 ca){ return vec3(texture2D(tex, cover(q + ca)).r, texture2D(tex, cover(q)).g, texture2D(tex, cover(q - ca)).b); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 asp = vec2(res.x / res.y, 1.);
  vec2 p = (v - o) * asp;
  float d = length(p);
  float dn = d / length(max(o, 1. - o) * asp);       // 0 at origin, 1 at the farthest corner
  float f = mix(-.7, 1.6, 1. - pow(1. - t, 2.));     // where the front is
  float x = (dn - f) / W;                            // <0 passed, >0 still ahead
  float k = 1. - t * t * t;                          // ripple energy
  float wave = sin(x * 3.1416) * exp(-x * x * 2.) * k; // one crest + one trough
  vec2 dir = (d > 0. ? p / d : vec2(0.)) / asp;
  vec2 off = dir * wave * amp;
  float bl = smoothstep(-.6, .9, x);
  float rad = bl * .05 + abs(wave) * .015;
  float edge = exp(-pow((x - .15) * 2.2, 2.)) * (1. - t * t) * rb;   // soft band riding the front
  vec2 ca = dir * (bl * .004 + abs(wave) * .005 + edge * .012);   // stronger colour split at the edge
  vec3 col = vec3(0.);
  float rot = hash(v * res) * 6.2832;
  for (int i = 0; i < TAPS; i++) {
    float fi = float(i);
    float a = fi * 2.39996 + rot;
    col += samp(v + off + vec2(cos(a), sin(a)) * sqrt((fi + .5) / float(TAPS)) * rad / asp, ca);
  }
  col = col / float(TAPS) * (1. + wave * .1);
  col = mix(col, bg, smoothstep(0., 1.1, x) * .85);
  // Rainbow shimmer: hue runs along the edge and across it, and drifts over time.
  float ang = atan(p.y, p.x);
  float h = ang * .35 + x * .6 - t * 1.4 + sin(ang * 9. + t * 14.) * .05;
  vec3 hue = .5 + .5 * cos(6.2832 * (h + vec3(0., .33, .67)));
  hue = mix(hue, vec3(1.), .42);                                  // pastel, like light on film
  col = 1. - (1. - col) * (1. - hue * edge * .6);                 // screen blend
  gl_FragColor = vec4(col, 1. - smoothstep(.4, 1.2, x));
}`;

class RippleReveal {
  constructor(slot, opts = {}) {
    this.slot = slot;
    this.cv = slot.querySelector('canvas');
    this.opts = { dur: 2000, amp: 0.03, rainbow: 0.8, origin: [0, 1], bg: [0.082, 0.082, 0.082], ...opts };
    this.t = 0;
    this.gl = this.cv.getContext('webgl', { premultipliedAlpha: false });
    if (this.gl) this.setup();
    else console.warn('RippleReveal: WebGL unavailable, falling back to a fade');
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(slot);
  }

  setup() {
    const gl = this.gl;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(pr);
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.u = Object.fromEntries(['res', 'img', 'o', 't', 'amp', 'rb', 'bg'].map(n => [n, gl.getUniformLocation(pr, n)]));
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]])
      gl.texParameteri(gl.TEXTURE_2D, k, val);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  }

  resize() {
    const r = this.slot.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    this.cv.width = Math.round(r.width * dpr);
    this.cv.height = Math.round(r.height * dpr);
    this.draw();
  }

  // src: an image or video URL (.mp4, .webm, .mov, .m4v, .ogv count as video), or an <img>, <canvas> or <video>.
  // Shows nothing until the media can be drawn. A video plays muted and looping; the ripple runs over the
  // moving frames, then hands off to the <video> element itself so playback costs nothing extra.
  async reveal(src) {
    cancelAnimationFrame(this.raf);
    this.detachVideo();
    this.media = null;
    this.draw();
    let media;
    try {
      media = await toMedia(src);
    } catch (err) {
      console.error('RippleReveal: media failed to load', err);
      return;
    }
    this.media = media;
    if (isVideo(media)) this.attachVideo(media);
    this.upload();
    this.play();
  }

  play() {
    const m = this.media;
    if (!m) return;
    cancelAnimationFrame(this.raf);
    if (isVideo(m)) m.style.opacity = '0';           // the canvas draws it during the reveal
    if (!this.gl) return this.fallback();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { this.t = 1; return this.finish(); }
    this.t = 0;
    const t0 = performance.now();
    const tick = now => {
      this.t = Math.min(1, (now - t0) / this.opts.dur);
      if (isVideo(m)) this.upload();                 // fresh frame each tick
      this.draw();
      if (this.t < 1) this.raf = requestAnimationFrame(tick);
      else this.finish();
    };
    this.raf = requestAnimationFrame(tick);
  }

  finish() {
    if (isVideo(this.media)) this.media.style.opacity = '1';
    this.draw();                                      // clears the canvas for video, final frame for images
  }

  attachVideo(v) {
    Object.assign(v.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', objectFit: 'cover', opacity: '0' });
    v.muted = true;
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    this.slot.insertBefore(v, this.cv);
    v.play().catch(err => console.warn('RippleReveal: video could not autoplay', err));
  }

  detachVideo() {
    const v = this.media;
    if (!isVideo(v)) return;
    v.pause();
    v.remove();
  }

  upload() {
    const { gl, media } = this;
    if (!gl || !media || (isVideo(media) && media.readyState < 2)) return;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, media);
  }

  draw() {
    const { gl, cv, u, media, opts } = this;
    if (!gl) return;
    gl.viewport(0, 0, cv.width, cv.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!media || (isVideo(media) && this.t >= 1)) return;   // a revealed video shows itself
    const [w, h] = mediaSize(media);
    gl.uniform2f(u.res, cv.width, cv.height);
    gl.uniform2f(u.img, w, h);
    gl.uniform2f(u.o, ...opts.origin);
    gl.uniform3f(u.bg, ...opts.bg);
    gl.uniform1f(u.t, this.t);
    gl.uniform1f(u.amp, opts.amp);
    gl.uniform1f(u.rb, opts.rainbow);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  fallback() {
    const m = this.media;
    if (isVideo(m)) {
      m.style.opacity = '1';
      m.animate([{ opacity: 0, filter: 'blur(20px)' }, { opacity: 1, filter: 'blur(0)' }], { duration: 900 });
      return;
    }
    const c = this.cv.getContext('2d'), { width: w, height: h } = this.cv, [iw, ih] = mediaSize(m), s = Math.max(w / iw, h / ih);
    c.drawImage(m, (w - iw * s) / 2, (h - ih * s) / 2, iw * s, ih * s);
    this.cv.animate([{ opacity: 0, filter: 'blur(20px)' }, { opacity: 1, filter: 'blur(0)' }], { duration: 900 });
  }
}

const VIDEO_EXT = /\.(mp4|webm|mov|m4v|ogv)(?=$|[?#])/i;
const isVideo = m => typeof HTMLVideoElement !== 'undefined' && m instanceof HTMLVideoElement;
const mediaSize = m => [m.videoWidth || m.naturalWidth || m.width, m.videoHeight || m.naturalHeight || m.height];

async function toMedia(src) {
  if (typeof src !== 'string') {
    if (isVideo(src)) await videoReady(src);
    return src;
  }
  if (VIDEO_EXT.test(src)) {
    const v = document.createElement('video');
    v.crossOrigin = 'anonymous';   // a cross-site video needs CORS to be used as a texture
    Object.assign(v, { muted: true, playsInline: true, loop: true, preload: 'auto', src });
    await videoReady(v);
    return v;
  }
  const img = new Image();
  img.crossOrigin = 'anonymous';   // a cross-site image needs CORS to be used as a texture
  img.src = src;
  await img.decode();
  return img;
}

function videoReady(v) {
  if (v.readyState >= 2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    v.addEventListener('loadeddata', resolve, { once: true });
    v.addEventListener('error', () => reject(v.error || new Error('video failed to load')), { once: true });
  });
}

export { RippleReveal };
