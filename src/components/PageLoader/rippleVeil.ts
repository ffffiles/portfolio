import { COVER_RGB, FRONT_WIDTH, RAINBOW } from './constants'

const VERT = `
attribute vec2 a;
varying vec2 v;
void main() { v = vec2(a.x * .5 + .5, .5 - a.y * .5); gl_Position = vec4(a, 0., 1.); }`

// Draws only what sits on top of the page: the cover, one crest and trough, and the rainbow edge.
const FRAG = `
precision highp float;
varying vec2 v;                  // 0,0 = top-left
uniform vec2 res;
uniform float t, front, width, rainbow;
uniform vec3 cover;

// Layers colour c at opacity a over dst (premultiplied).
vec4 over(vec4 dst, vec3 c, float a) { return vec4(c * a, a) + dst * (1. - a); }

void main() {
  vec2 p = v * res;
  float x = (length(p) / length(res) - front) / width;   // <0 passed, >0 still ahead
  float energy = 1. - t * t * t;

  float haze = 1. - (1. - .85 * smoothstep(0., 1.1, x)) * (1. - smoothstep(.4, 1.2, x));
  vec4 col = vec4(cover, 1.) * haze;

  float wave = sin(x * 3.1416) * exp(-x * x * 2.) * energy;
  col = over(col, vec3(1.), max(wave, 0.) * .25);
  col = over(col, vec3(.25, .28, .38), max(-wave, 0.) * .12);

  float ang = atan(p.y, p.x);
  float h = -ang * .18 + x * .6 - t * 1.4 + sin(-ang * 9. + t * 14.) * .05;
  vec3 hue = mix(.5 + .5 * cos(6.2832 * (h + vec3(0., .33, .67))), vec3(1.), .4);
  float edge = exp(-pow((x - .15) * 2.2, 2.)) * (1. - t * t) * rainbow;
  col = over(col, hue, edge * .5);

  // A touch of noise hides banding in the long, pale gradients.
  float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
  gl_FragColor = clamp(col + noise * 2.5 / 255. * step(.004, col.a), 0., 1.);
}`

export interface RippleVeil {
  draw(t: number, front: number): void
}

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('Could not create shader')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader failed to compile')
  }
  return shader
}

/** Sets up the veil on a canvas. Throws if WebGL is unavailable. */
export function createRippleVeil(canvas: HTMLCanvasElement): RippleVeil {
  const gl = canvas.getContext('webgl')
  if (!gl) throw new Error('WebGL is unavailable')

  const program = gl.createProgram()
  if (!program) throw new Error('Could not create WebGL program')
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERT))
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAG))
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) ?? 'WebGL program failed to link')
  }
  gl.useProgram(program)

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const position = gl.getAttribLocation(program, 'a')
  gl.enableVertexAttribArray(position)
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)

  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const res = uniform('res')
  const time = uniform('t')
  const frontPos = uniform('front')
  const [r, g, b] = COVER_RGB
  gl.uniform3f(uniform('cover'), r / 255, g / 255, b / 255)
  gl.uniform1f(uniform('width'), FRONT_WIDTH)
  gl.uniform1f(uniform('rainbow'), RAINBOW)

  return {
    draw(t, front) {
      // Everything here is soft, so half resolution looks the same and costs a quarter.
      const w = Math.max(1, Math.round(canvas.clientWidth / 2))
      const h = Math.max(1, Math.round(canvas.clientHeight / 2))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
        gl.viewport(0, 0, w, h)
      }
      gl.uniform2f(res, w, h)
      gl.uniform1f(time, t)
      gl.uniform1f(frontPos, front)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },
  }
}
