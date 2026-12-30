// The hover effect: red rays over the dark card, brought in by a ripple. One CardFx per card.
var CARD_W = 400;
var CARD_H = 500;
var CARD_BG = [0.051, 0.051, 0.051];
export var FADE_MS = 200;

var RAYS = { threshold: 0.3, intensity: 2, speed: 0.5, width: 0.7, mouse: 0.5, damp: 0.25, introS: 0.9, pulseS: 1.5 };
var MAX_PULSES = 4;
var PULSE_GAP_S = 1;
// Quality levels. A device that can't keep up drops to the next one by itself.
// scale: canvas pixels per CSS pixel; steps: ray samples; taps: ripple blur samples; grain: softer where pixels are bigger.
export var TIERS = [
  { scale: 1.2, steps: 44, taps: 12, grain: 0.8 },
  { scale: 0.9, steps: 44, taps: 8, grain: 0.8 },
  { scale: 0.7, steps: 32, taps: 6, grain: 0.5 },
  { scale: 0.5, steps: 24, taps: 5, grain: 0.25 }
];

var PRECISION = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';
var VERT = 'attribute vec2 a; varying vec2 v; void main(){ v = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }';

// Each pixel ends up either ray or card, so it stops sampling as soon as that is settled.
var RAY_FRAG = PRECISION + [
  'uniform vec2 uRes, uOffset;',
  'uniform float uTime, uPhase, uGain, uJitter, uEdge, uLo, uSteps;',
  'uniform mat3 uOrient;',
  'uniform vec4 uPointer;',
  'uniform vec4 uPulses[4];',
  'uniform vec3 uIntro, uBg, uRay;',
  'float hash21(vec2 p) { p = floor(p); return fract(52.9829189 * fract(dot(p, vec2(0.065, 0.005)))); }',
  'float noise(vec2 px) {',
  '  vec2 q = mat2(0.8, -0.5, 0.5, 0.8) * mod(px + vec2(uTime * 30.0, -uTime * 21.0), 1024.0);',
  '  return 0.40 * hash21(q) + 0.25 * hash21(q * 2.0 + 17.0) + 0.20 * hash21(q * 4.0 + 47.0) + 0.10 * hash21(q * 8.0 + 113.0) + 0.05 * hash21(q * 16.0 + 191.0);',
  '}',
  'void main() {',
  '  vec2 frag = gl_FragCoord.xy;',
  '  vec2 toC = frag - 0.5 * uRes - uOffset;',
  '  float unit = 0.5 * min(uRes.x, uRes.y);',
  '  float radius = length(toC) / unit;',
  '  float x = min(radius, 1.0);',
  '  float s = pow(x * x * x * (x * (x * 6.0 - 15.0) + 10.0) * 0.5, 1.5);',
  '  float fade = mix(s, 1.0 - (1.0 - s) * (1.0 - s), 0.2);',
  '  float lift = 1.0;',
  '  for (int k = 0; k < 4; k++) {',
  '    vec4 pulse = uPulses[k];',
  '    if (pulse.y > 0.0) { float d = (radius - pulse.x) / pulse.z; lift += pulse.y * exp(-d * d) + pulse.w; }',
  '  }',
  '  if (uPointer.z > 0.0) { vec2 m = (frag - uPointer.xy) / unit; lift += uPointer.z * exp(-dot(m, m) / (uPointer.w * uPointer.w)); }',
  '  if (uIntro.z > 0.0) {',
  '    float ang = atan(toC.y, toC.x);',
  '    float streak = 0.5 + 0.22 * sin(ang * 5.0 + 1.3) + 0.16 * sin(ang * 13.0 + 4.1) + 0.12 * sin(ang * 29.0 + 2.2);',
  '    float front = uIntro.x * (0.7 + 0.3 * streak);',
  '    float d = (radius - front) / 0.2;',
  '    lift += uIntro.y * exp(-d * d);',
  '    lift *= 1.0 - smoothstep(front - 0.5, front, radius);',
  '  }',
  '  float gain = uGain * fade * lift;',
  '  float sum = 0.0;',
  '  float k = 44.0 / uSteps;',
  '  float most = 0.1 * k;', // the most one step can add
  '  if (gain * most * uSteps > uLo) {',
  '    float lo = uLo / gain, hi = (uLo + 0.12) / gain;',
  '    vec3 dir = normalize(vec3(2.0 * toC, uRes.y));',
  '    float n = 0.04 + (noise(frag) - 0.5) * uJitter;',
  '    float marchT = 0.0;',
  '    for (int i = 0; i < 44; i++) {',
  '      float left = uSteps - float(i);',
  '      if (left < 0.5 || sum > hi || sum + left * most < lo) break;',
  '      vec3 P = marchT * dir;',
  '      P.z -= 2.0;',
  '      float rad = length(P);',
  '      vec3 q = uOrient * (P * (10.0 / max(rad, 1e-4)));',
  '      float len = min(rad - 0.3, n) + 0.1;',
  '      float ray = smoothstep(uEdge, uEdge + 0.2, sin(q.x + cos(q.y) * cos(q.z)) * sin(q.z + sin(q.y) * cos(q.x + uPhase)));',
  '      sum += k * (0.05 / (0.4 + len)) * (1.0 - smoothstep(0.0, 5.0, rad)) * ray;',
  '      marchT += len * k;',
  '    }',
  '  }',
  '  gl_FragColor = vec4(mix(uBg, uRay, smoothstep(uLo, uLo + 0.12, sum * gain)), 1.0);',
  '}'
].join('\n');

var RIPPLE_FRAG = PRECISION + [
  'varying vec2 v;',
  'uniform sampler2D tex;',
  'uniform vec2 res, o;',
  'uniform float t, amp, rb, taps;',
  'uniform vec3 bg;',
  'vec3 samp(vec2 q, vec2 ca){ return vec3(texture2D(tex, q + ca).r, texture2D(tex, q).g, texture2D(tex, q - ca).b); }',
  'float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
  'void main(){',
  '  vec2 asp = vec2(res.x / res.y, 1.);',
  '  vec2 p = (v - o) * asp;',
  '  float d = length(p);',
  '  float dn = d / length(max(o, 1. - o) * asp);',
  '  float f = mix(-.7, 1.6, 1. - (1. - t) * (1. - t));',
  '  float x = (dn - f) / .5;',
  '  float alpha = 1. - smoothstep(.4, 1.2, x);',
  '  if (alpha <= 0.) { gl_FragColor = vec4(0.); return; }', // still ahead of the ripple
  '  float k = 1. - t * t * t;',
  '  float wave = sin(x * 3.1416) * exp(-x * x * 2.) * k;',
  '  vec2 dir = (d > 0. ? p / d : vec2(0.)) / asp;',
  '  vec2 at = v + dir * wave * amp;',
  '  float bl = smoothstep(-.6, .9, x);',
  '  float rad = bl * .05 + abs(wave) * .015;',
  '  float ed = (x - .15) * 2.2;',
  '  float edge = exp(-ed * ed) * (1. - t * t) * rb;',
  '  vec2 ca = dir * (bl * .004 + abs(wave) * .005 + edge * .012);',
  '  vec3 col = vec3(0.);',
  '  float rot = hash(v * res) * 6.2832;',
  '  for (int i = 0; i < 12; i++) {',
  '    float fi = float(i);',
  '    if (fi >= taps) break;',
  '    float a = fi * 2.39996 + rot;',
  '    col += samp(at + vec2(cos(a), sin(a)) * sqrt((fi + .5) / taps) * rad / asp, ca);',
  '  }',
  '  col = col / taps * (1. + wave * .1);',
  '  col = mix(col, bg, smoothstep(0., 1.1, x) * .85);',
  '  float ang = atan(p.y, p.x);',
  '  float h = ang * .35 + x * .6 - t * 1.4 + sin(ang * 9. + t * 14.) * .05;',
  '  vec3 hue = mix(.5 + .5 * cos(6.2832 * (h + vec3(0., .33, .67))), vec3(1.), .42);',
  '  col = 1. - (1. - col) * (1. - hue * edge * .6);',
  '  gl_FragColor = vec4(col, alpha);',
  '}'
].join('\n');

function hexRgb(hex) {
  var h = String(hex || '').replace('#', '');
  if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
  var n = parseInt(h, 16);
  return isNaN(n) || h.length !== 6 ? [255, 70, 85] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rotX(a) { var c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; }
function rotY(a) { var c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; }
function rotZ(a) { var c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; }
function mul3(a, b) {
  var out = new Float32Array(9);
  for (var col = 0; col < 3; col++)
    for (var row = 0; row < 3; row++)
      out[col * 3 + row] = a[row] * b[col * 3] + a[3 + row] * b[col * 3 + 1] + a[6 + row] * b[col * 3 + 2];
  return out;
}

function buildProgram(gl, frag) {
  var pr = gl.createProgram();
  [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]].forEach(function (d) {
    var s = gl.createShader(d[0]);
    gl.shaderSource(s, d[1]);
    gl.compileShader(s);
    gl.attachShader(pr, s);
  });
  gl.bindAttribLocation(pr, 0, 'a');
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) {
    var logs = gl.getAttachedShaders(pr).map(function (s) { return gl.getShaderInfoLog(s); });
    throw new Error([gl.getProgramInfoLog(pr)].concat(logs).filter(Boolean).join('\n') || 'Shader link failed');
  }
  var u = {};
  for (var i = 0; i < gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS); i++) {
    var name = gl.getActiveUniform(pr, i).name;
    u[name.replace(/\[0\]$/, '')] = gl.getUniformLocation(pr, name);
  }
  return { program: pr, u: u };
}

// One card's effect. While the ripple runs, the rays are drawn to a texture and rippled onto the card;
// once it has passed, the rays are drawn straight to the card and the ripple costs nothing.
export class CardFx {
  constructor(canvas, index) {
    this.cv = canvas;
    this.tier = -1;
    this.visible = false;
    this.shown = false;
    this.pulses = [];
    this.pulsedAt = -Infinity;
    this.pulseData = new Float32Array(MAX_PULSES * 4);
    this.ptr = null;
    this.t = 0;
    this.origin = [0.5, 0.5];
    this.s = { time: 0, phase: 4 + index * 9, kick: 0, intro: 1, x: CARD_W / 2, y: CARD_H / 2, tx: CARD_W / 2, ty: CARD_H / 2, touch: 0 };
    var self = this;
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); self.lost = true; });
    canvas.addEventListener('webglcontextrestored', function () { self.lost = false; self.build(); });
    this.gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false, antialias: false, depth: false, stencil: false });
    if (!this.gl) throw new Error('WebGL unavailable');
    this.build();
  }

  build() {
    var gl = this.gl;
    this.rays = buildProgram(gl, RAY_FRAG);
    this.ripple = buildProgram(gl, RIPPLE_FRAG);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (k) { gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); });
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (k) { gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); });
    this.fbo = gl.createFramebuffer();
    this.tier = -1;
  }

  setTier(n) {
    if (n === this.tier) return;
    this.tier = n;
    var gl = this.gl, q = Math.min(window.devicePixelRatio || 1, TIERS[n].scale);
    var w = this.cv.width = Math.round(CARD_W * q), h = this.cv.height = Math.round(CARD_H * q);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    gl.viewport(0, 0, w, h);
  }

  show(uv, reduced) {
    if (this.shown) return;
    this.shown = true;
    this.visible = true;
    this.origin = uv;
    this.t = reduced ? 1 : 0;
    this.startedAt = 0;
    this.s.intro = reduced ? 1 : 0;
    this.s.touch = 0;
    this.cv.style.transition = 'none';
    this.cv.style.opacity = '';
  }

  hide(now) {
    if (!this.shown) return;
    this.shown = false;
    this.ptr = null;
    this.hiddenAt = now;
    this.cv.style.transition = 'opacity ' + FADE_MS + 'ms ease-out';
    this.cv.style.opacity = '0';
  }

  clear() {
    var gl = this.gl;
    this.visible = false;
    this.pulses = [];
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.cv.style.transition = 'none';
    this.cv.style.opacity = '';
  }

  // At most one burst a second, so fast clicking can't make the rays flash.
  pulse() {
    if (this.s.time - this.pulsedAt < PULSE_GAP_S) return;
    this.pulsedAt = this.s.time;
    this.pulses = this.pulses.slice(1 - MAX_PULSES).concat([{ age: 0 }]);
    this.s.kick = Math.min(5, this.s.kick + 2.4);
  }

  step(now, dt, revealMs) {
    var s = this.s;
    this.startedAt = this.startedAt || now;
    this.t = Math.min(1, Math.max(0.001, (now - this.startedAt) / revealMs));
    s.intro = Math.min(1, s.intro + dt / RAYS.introS);
    s.time += dt;
    s.phase += dt * RAYS.speed * (1 + 3 * Math.pow(1 - s.intro, 2)) + s.kick * dt;
    s.kick = s.kick < 1e-3 ? 0 : s.kick * Math.exp(-dt * 3.5);
    if (this.ptr) {
      var r = this.cv.getBoundingClientRect();
      s.tx = (this.ptr[0] - r.left) / r.width * CARD_W;
      s.ty = (this.ptr[1] - r.top) / r.height * CARD_H;
      if (s.touch < 0.01) { s.x = s.tx; s.y = s.ty; }
    }
    var follow = 1 - Math.exp(-dt / (0.02 + RAYS.damp * 0.5));
    s.x += (s.tx - s.x) * follow;
    s.y += (s.ty - s.y) * follow;
    s.touch += ((this.ptr ? 1 : 0) - s.touch) * (1 - Math.exp(-dt * (this.ptr ? 5 : 2.5)));
    this.pulses = this.pulses
      .map(function (p) { return { age: p.age + dt }; })
      .filter(function (p) { return p.age <= RAYS.pulseS; });
  }

  draw(opts) {
    if (this.lost) return;
    var gl = this.gl, rippling = this.t < 1;
    gl.bindFramebuffer(gl.FRAMEBUFFER, rippling ? this.fbo : null);
    this.drawRays(opts.accent);
    if (!rippling) return;
    var u = this.ripple.u;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(this.ripple.program);
    gl.uniform2f(u.res, this.cv.width, this.cv.height);
    gl.uniform2f(u.o, this.origin[0], this.origin[1]);
    gl.uniform3fv(u.bg, CARD_BG);
    gl.uniform1f(u.t, this.t);
    gl.uniform1f(u.amp, opts.amp);
    gl.uniform1f(u.rb, opts.rainbow);
    gl.uniform1f(u.taps, TIERS[this.tier].taps);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  drawRays(accent) {
    var gl = this.gl, u = this.rays.u, s = this.s, w = this.cv.width, h = this.cv.height;
    var m = RAYS.mouse * s.touch, nx = (s.x / CARD_W) * 2 - 1, ny = (s.y / CARD_H) * 2 - 1;
    var offX = nx * 0.03 * m * w, offY = -ny * 0.03 * m * w, p = s.phase;
    var orient = mul3(mul3(rotZ(p * 0.17), rotY(p * 0.21)), rotX(p * 0.31));
    if (m > 0) orient = mul3(orient, mul3(rotY(nx * 0.3 * m), rotX(ny * 0.3 * m)));
    var pd = this.pulseData;
    pd.fill(0);
    this.pulses.forEach(function (q, k) {
      pd.set([q.age * 1.7, 1.6 * Math.pow(1 - q.age / RAYS.pulseS, 1.6), 0.2 + q.age * 0.16, 0.35 * Math.exp(-q.age * 7)], k * 4);
    });
    var reach = Math.hypot(w / 2 + Math.abs(offX), h / 2 + Math.abs(offY)) / (w / 2);
    var ray = hexRgb(accent).map(function (c) { return c / 255; });
    gl.useProgram(this.rays.program);
    gl.uniform2f(u.uRes, w, h);
    gl.uniform2f(u.uOffset, offX, offY);
    gl.uniform1f(u.uTime, s.time);
    gl.uniform1f(u.uPhase, p);
    gl.uniform1f(u.uGain, 2 * RAYS.intensity * Math.max(ray[0], ray[1], ray[2], 0.01));
    gl.uniform1f(u.uJitter, 0.1 * TIERS[this.tier].grain);
    gl.uniform1f(u.uEdge, 0.5 - 0.35 * (RAYS.width - 1));
    gl.uniform1f(u.uLo, RAYS.threshold);
    gl.uniform1f(u.uSteps, TIERS[this.tier].steps);
    gl.uniformMatrix3fv(u.uOrient, false, orient);
    gl.uniform4f(u.uPointer, s.x * w / CARD_W, (CARD_H - s.y) * h / CARD_H, 0.7 * m, 0.45);
    gl.uniform4fv(u.uPulses, pd);
    gl.uniform3f(u.uIntro, (1 - Math.pow(1 - s.intro, 3)) * (reach + 0.6) / 0.7, 1.6 * (1 - s.intro), s.intro < 1 ? 1 : 0);
    gl.uniform3fv(u.uBg, CARD_BG);
    gl.uniform3fv(u.uRay, ray);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
