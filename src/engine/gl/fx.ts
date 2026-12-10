/**
 * Pixel effects with two interchangeable back-ends:
 *   GpuFx — WebGL2 fragment shaders (one uber-shader for post fx, one for per-layer key/adjust)
 *   CpuFx — the same maths in typed-array loops
 * The engine picks one via capabilities; outputs are visually equivalent.
 */
import type { ChromaKey } from "../scene/types";
import { hexToRgb, type ColorMatrix, type FxParams } from "../scene/color";

export interface LayerFxParams {
  matrix: ColorMatrix;
  gamma: number;
  adjust: boolean;
  chroma: (ChromaKey & { rgb: [number, number, number] }) | null;
}

export interface FxProcessor {
  readonly kind: "gpu" | "cpu";
  /** In-place post-processing of a full frame. `t` = 0..1 loop phase, `frame` = frame index (for grain seeds). */
  post(canvas: OffscreenCanvas | HTMLCanvasElement, p: FxParams, t: number, frame: number): void;
  /** In-place colour/key processing of a single layer canvas. */
  layer(canvas: OffscreenCanvas | HTMLCanvasElement, p: LayerFxParams): void;
  dispose(): void;
}

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;
type Ctx2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
const ctx2d = (c: AnyCanvas) => c.getContext("2d", { willReadFrequently: true }) as Ctx2D;

/* ───────────────────────────── shared GLSL ───────────────────────────── */

const VS = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = p*0.5+0.5; uv.y = 1.0-uv.y; gl_Position = vec4(p,0.,1.); }`;

const COLOR_FN = `
uniform mat3 uM; uniform vec3 uO; uniform float uGamma;
vec3 grade(vec3 c){ c = uM*c + uO; c = clamp(c,0.,1.); return pow(c, vec3(1.0/uGamma)); }`;

const POST_FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D uTex; uniform vec2 uRes; uniform float uT; uniform float uFrame;
uniform float uVig, uGrain, uScan, uGlitch, uSplit, uPix, uBloom, uPost, uSharp, uDuoMix;
uniform vec3 uDuoA, uDuoB;
${COLOR_FN}
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
vec4 S(vec2 q){ return texture(uTex, clamp(q, vec2(0.), vec2(1.))); }
void main(){
  vec2 q = uv;
  if(uPix > 0.0){ float cell = 1.0 + uPix*24.0; vec2 px = floor(q*uRes/cell)*cell + cell*0.5; q = px/uRes; }
  if(uGlitch > 0.0){
    float band = floor(q.y*24.0 + floor(uT*16.0)*3.0);
    float r = h(vec2(band, floor(uT*16.0)));
    if(r > 1.0 - uGlitch*0.35){ q.x += (h(vec2(band,1.7)) - 0.5) * 0.12 * uGlitch; }
  }
  vec4 c = S(q);
  if(uSplit > 0.0){ vec2 d = vec2(uSplit*6.0/uRes.x, 0.0); c.r = S(q + d).r; c.b = S(q - d).b; }
  if(uSharp > 0.0){
    vec2 e = 1.0/uRes;
    vec4 n = S(q+vec2(e.x,0.))+S(q-vec2(e.x,0.))+S(q+vec2(0.,e.y))+S(q-vec2(0.,e.y));
    c.rgb = c.rgb + (c.rgb*4.0 - n.rgb) * uSharp * 0.6;
  }
  if(uBloom > 0.0){
    vec3 acc = vec3(0.); float tot = 0.;
    for(int x=-3;x<=3;x++) for(int y=-3;y<=3;y++){
      vec2 off = vec2(float(x),float(y)) * 3.0 / uRes;
      vec3 s = S(q+off).rgb; float w = 1.0/(1.0+float(x*x+y*y));
      acc += max(s - 0.55, 0.0) * w; tot += w;
    }
    c.rgb += acc/tot * uBloom * 3.0;
  }
  c.rgb = grade(c.rgb);
  if(uDuoMix > 0.0){ float l = dot(c.rgb, vec3(0.2126,0.7152,0.0722)); c.rgb = mix(c.rgb, mix(uDuoA, uDuoB, l), uDuoMix); }
  if(uPost > 0.0){ float lv = mix(32.0, 3.0, uPost); c.rgb = floor(c.rgb*lv + 0.5)/lv; }
  if(uScan > 0.0){ float s = 0.5 + 0.5*sin(uv.y*uRes.y*3.14159); c.rgb *= 1.0 - uScan*0.45*(1.0-s); }
  if(uVig > 0.0){ vec2 d = uv-0.5; c.rgb *= 1.0 - uVig*smoothstep(0.25, 0.75, length(d)*1.25); }
  if(uGrain > 0.0){ float n = h(uv*uRes + uFrame*13.37) - 0.5; c.rgb += n*uGrain*0.25; }
  o = vec4(clamp(c.rgb,0.,1.), c.a);
}`;

const LAYER_FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D uTex; uniform float uAdj; uniform float uKey; uniform vec3 uKeyC; uniform float uSim, uSmooth, uSpill;
${COLOR_FN}
vec2 cc(vec3 c){ return vec2(-0.169*c.r - 0.331*c.g + 0.5*c.b, 0.5*c.r - 0.419*c.g - 0.081*c.b); }
void main(){
  vec4 c = texture(uTex, uv);
  if(c.a > 0.0) c.rgb /= c.a; // un-premultiply
  if(uKey > 0.0){
    float d = distance(cc(c.rgb), cc(uKeyC));
    float a = smoothstep(uSim*0.5, uSim*0.5 + uSmooth*0.5 + 0.001, d);
    c.a *= a;
    // spill suppression: pull the key hue out of edges
    float l = dot(c.rgb, vec3(0.2126,0.7152,0.0722));
    c.rgb = mix(c.rgb, mix(vec3(l), c.rgb, a), uSpill);
  }
  if(uAdj > 0.0) c.rgb = grade(c.rgb);
  o = vec4(c.rgb*c.a, c.a);
}`;

/* ───────────────────────────── GPU ───────────────────────────── */

export class GpuFx implements FxProcessor {
  readonly kind = "gpu" as const;
  private canvas: OffscreenCanvas | HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private post_: WebGLProgram;
  private layer_: WebGLProgram;
  private tex: WebGLTexture;
  private uniforms = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();

  constructor() {
    this.canvas = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(4, 4) : document.createElement("canvas");
    const gl = this.canvas.getContext("webgl2", { premultipliedAlpha: true, preserveDrawingBuffer: true }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error("WebGL2 unavailable");
    this.gl = gl;
    this.post_ = this.program(POST_FS);
    this.layer_ = this.program(LAYER_FS);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  }

  private program(fsSrc: string): WebGLProgram {
    const gl = this.gl;
    const mk = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader error");
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, mk(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fsSrc));
    gl.bindAttribLocation(p, 0, "p");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link error");
    return p;
  }

  private u(p: WebGLProgram, name: string) {
    let m = this.uniforms.get(p);
    if (!m) this.uniforms.set(p, (m = new Map()));
    if (!m.has(name)) m.set(name, this.gl.getUniformLocation(p, name));
    return m.get(name)!;
  }

  private run(p: WebGLProgram, target: AnyCanvas, setUniforms: () => void) {
    const gl = this.gl;
    const { width: w, height: h } = target;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.useProgram(p);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, target as TexImageSource);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1i(this.u(p, "uTex"), 0);
    setUniforms();
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const ctx = target.getContext("2d") as Ctx2D;
    ctx.save();
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(this.canvas as CanvasImageSource, 0, 0);
    ctx.restore();
  }

  private setColor(p: WebGLProgram, m: ColorMatrix, gamma: number) {
    const gl = this.gl;
    // GLSL mat3 is column-major
    gl.uniformMatrix3fv(this.u(p, "uM"), false, [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]]);
    gl.uniform3f(this.u(p, "uO"), m[3], m[7], m[11]);
    gl.uniform1f(this.u(p, "uGamma"), gamma);
  }

  post(canvas: AnyCanvas, f: FxParams, t: number, frame: number) {
    const gl = this.gl;
    const p = this.post_;
    this.run(p, canvas, () => {
      this.setColor(p, f.matrix, f.gamma);
      gl.uniform2f(this.u(p, "uRes"), canvas.width, canvas.height);
      gl.uniform1f(this.u(p, "uT"), t);
      gl.uniform1f(this.u(p, "uFrame"), frame);
      gl.uniform1f(this.u(p, "uVig"), f.vignette);
      gl.uniform1f(this.u(p, "uGrain"), f.grain);
      gl.uniform1f(this.u(p, "uScan"), f.scanlines);
      gl.uniform1f(this.u(p, "uGlitch"), f.glitch);
      gl.uniform1f(this.u(p, "uSplit"), f.rgbSplit);
      gl.uniform1f(this.u(p, "uPix"), f.pixelate);
      gl.uniform1f(this.u(p, "uBloom"), f.bloom);
      gl.uniform1f(this.u(p, "uPost"), f.posterize);
      gl.uniform1f(this.u(p, "uSharp"), f.sharpen);
      gl.uniform1f(this.u(p, "uDuoMix"), f.duoMix);
      gl.uniform3f(this.u(p, "uDuoA"), f.duoA[0] / 255, f.duoA[1] / 255, f.duoA[2] / 255);
      gl.uniform3f(this.u(p, "uDuoB"), f.duoB[0] / 255, f.duoB[1] / 255, f.duoB[2] / 255);
    });
  }

  layer(canvas: AnyCanvas, l: LayerFxParams) {
    const gl = this.gl;
    const p = this.layer_;
    this.run(p, canvas, () => {
      this.setColor(p, l.matrix, l.gamma);
      gl.uniform1f(this.u(p, "uAdj"), l.adjust ? 1 : 0);
      gl.uniform1f(this.u(p, "uKey"), l.chroma ? 1 : 0);
      if (l.chroma) {
        const [r, g, b] = l.chroma.rgb;
        gl.uniform3f(this.u(p, "uKeyC"), r / 255, g / 255, b / 255);
        gl.uniform1f(this.u(p, "uSim"), l.chroma.similarity);
        gl.uniform1f(this.u(p, "uSmooth"), l.chroma.smoothness);
        gl.uniform1f(this.u(p, "uSpill"), l.chroma.spill);
      }
    });
  }

  dispose() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

/* ───────────────────────────── CPU ───────────────────────────── */

const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export class CpuFx implements FxProcessor {
  readonly kind = "cpu" as const;

  post(canvas: AnyCanvas, f: FxParams, t: number, frame: number) {
    const ctx = ctx2d(canvas);
    const { width: W, height: H } = canvas;
    const img = ctx.getImageData(0, 0, W, H);
    const src = new Uint8ClampedArray(img.data);
    const d = img.data;
    const m = f.matrix;
    const invG = 1 / f.gamma;
    const gammaLut = new Float32Array(256);
    for (let i = 0; i < 256; i++) gammaLut[i] = i / 255;
    const cell = f.pixelate > 0 ? 1 + f.pixelate * 24 : 1;
    const split = Math.round(f.rgbSplit * 6);
    const tq = Math.floor(t * 16);
    const levels = f.posterize > 0 ? 32 + (3 - 32) * f.posterize : 0;
    const sample = (x: number, y: number, ch: number) => {
      x = x < 0 ? 0 : x >= W ? W - 1 : x | 0;
      y = y < 0 ? 0 : y >= H ? H - 1 : y | 0;
      return src[(y * W + x) * 4 + ch];
    };
    for (let y = 0; y < H; y++) {
      let shift = 0;
      if (f.glitch > 0) {
        const band = Math.floor((y / H) * 24 + tq * 3);
        if (hash(band, tq) > 1 - f.glitch * 0.35) shift = (hash(band, 1.7) - 0.5) * 0.12 * f.glitch * W;
      }
      const scan = f.scanlines > 0 ? 1 - f.scanlines * 0.45 * (1 - (0.5 + 0.5 * Math.sin((y + 0.5) * Math.PI))) : 1;
      for (let x = 0; x < W; x++) {
        let sx = x + shift;
        let sy = y;
        if (cell > 1) {
          sx = Math.floor(sx / cell) * cell + cell / 2;
          sy = Math.floor(sy / cell) * cell + cell / 2;
        }
        let r = sample(sx + split, sy, 0) / 255;
        let g = sample(sx, sy, 1) / 255;
        let b = sample(sx - split, sy, 2) / 255;
        const a = sample(sx, sy, 3);
        if (f.sharpen > 0) {
          const k = f.sharpen * 0.6;
          r += (r * 4 - (sample(sx + 1, sy, 0) + sample(sx - 1, sy, 0) + sample(sx, sy + 1, 0) + sample(sx, sy - 1, 0)) / 255) * k;
          g += (g * 4 - (sample(sx + 1, sy, 1) + sample(sx - 1, sy, 1) + sample(sx, sy + 1, 1) + sample(sx, sy - 1, 1)) / 255) * k;
          b += (b * 4 - (sample(sx + 1, sy, 2) + sample(sx - 1, sy, 2) + sample(sx, sy + 1, 2) + sample(sx, sy - 1, 2)) / 255) * k;
        }
        if (f.bloom > 0) {
          let ar = 0, ag = 0, ab = 0, tot = 0;
          for (let oy = -3; oy <= 3; oy += 2)
            for (let ox = -3; ox <= 3; ox += 2) {
              const w = 1 / (1 + ox * ox + oy * oy);
              ar += Math.max(sample(sx + ox * 3, sy + oy * 3, 0) / 255 - 0.55, 0) * w;
              ag += Math.max(sample(sx + ox * 3, sy + oy * 3, 1) / 255 - 0.55, 0) * w;
              ab += Math.max(sample(sx + ox * 3, sy + oy * 3, 2) / 255 - 0.55, 0) * w;
              tot += w;
            }
          r += (ar / tot) * f.bloom * 3;
          g += (ag / tot) * f.bloom * 3;
          b += (ab / tot) * f.bloom * 3;
        }
        let nr = m[0] * r + m[1] * g + m[2] * b + m[3];
        let ng = m[4] * r + m[5] * g + m[6] * b + m[7];
        let nb = m[8] * r + m[9] * g + m[10] * b + m[11];
        nr = nr < 0 ? 0 : nr > 1 ? 1 : nr;
        ng = ng < 0 ? 0 : ng > 1 ? 1 : ng;
        nb = nb < 0 ? 0 : nb > 1 ? 1 : nb;
        if (f.gamma !== 1) {
          nr = Math.pow(nr, invG);
          ng = Math.pow(ng, invG);
          nb = Math.pow(nb, invG);
        }
        if (f.duoMix > 0) {
          const l = 0.2126 * nr + 0.7152 * ng + 0.0722 * nb;
          const dr = (f.duoA[0] + (f.duoB[0] - f.duoA[0]) * l) / 255;
          const dg = (f.duoA[1] + (f.duoB[1] - f.duoA[1]) * l) / 255;
          const db = (f.duoA[2] + (f.duoB[2] - f.duoA[2]) * l) / 255;
          nr += (dr - nr) * f.duoMix;
          ng += (dg - ng) * f.duoMix;
          nb += (db - nb) * f.duoMix;
        }
        if (levels) {
          nr = Math.floor(nr * levels + 0.5) / levels;
          ng = Math.floor(ng * levels + 0.5) / levels;
          nb = Math.floor(nb * levels + 0.5) / levels;
        }
        let k = scan;
        if (f.vignette > 0) {
          const dx = x / W - 0.5, dy = y / H - 0.5;
          const len = Math.sqrt(dx * dx + dy * dy) * 1.25;
          const s = len <= 0.25 ? 0 : len >= 0.75 ? 1 : ((len - 0.25) / 0.5) ** 2 * (3 - 2 * ((len - 0.25) / 0.5));
          k *= 1 - f.vignette * s;
        }
        let n = 0;
        if (f.grain > 0) n = (hash(x + frame * 13.37, y + frame * 13.37) - 0.5) * f.grain * 0.25;
        const i = (y * W + x) * 4;
        d[i] = (nr * k + n) * 255;
        d[i + 1] = (ng * k + n) * 255;
        d[i + 2] = (nb * k + n) * 255;
        d[i + 3] = a;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  layer(canvas: AnyCanvas, l: LayerFxParams) {
    const ctx = ctx2d(canvas);
    const { width: W, height: H } = canvas;
    const img = ctx.getImageData(0, 0, W, H);
    const d = img.data;
    const m = l.matrix;
    const invG = 1 / l.gamma;
    const ch = l.chroma;
    const cb = (r: number, g: number, b: number) => -0.169 * r - 0.331 * g + 0.5 * b;
    const cr = (r: number, g: number, b: number) => 0.5 * r - 0.419 * g - 0.081 * b;
    const kb = ch ? cb(ch.rgb[0] / 255, ch.rgb[1] / 255, ch.rgb[2] / 255) : 0;
    const kr = ch ? cr(ch.rgb[0] / 255, ch.rgb[1] / 255, ch.rgb[2] / 255) : 0;
    const e0 = ch ? ch.similarity * 0.5 : 0;
    const e1 = ch ? e0 + ch.smoothness * 0.5 + 0.001 : 1;
    for (let i = 0; i < d.length; i += 4) {
      let r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
      let a = d[i + 3] / 255;
      if (ch) {
        const db = cb(r, g, b) - kb, dr = cr(r, g, b) - kr;
        const dist = Math.sqrt(db * db + dr * dr);
        const x = Math.min(1, Math.max(0, (dist - e0) / (e1 - e0)));
        const k = x * x * (3 - 2 * x);
        a *= k;
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        r += (lum + (r - lum) * k - r) * ch.spill;
        g += (lum + (g - lum) * k - g) * ch.spill;
        b += (lum + (b - lum) * k - b) * ch.spill;
      }
      if (l.adjust) {
        let nr = m[0] * r + m[1] * g + m[2] * b + m[3];
        let ng = m[4] * r + m[5] * g + m[6] * b + m[7];
        let nb = m[8] * r + m[9] * g + m[10] * b + m[11];
        nr = Math.min(1, Math.max(0, nr));
        ng = Math.min(1, Math.max(0, ng));
        nb = Math.min(1, Math.max(0, nb));
        if (l.gamma !== 1) {
          nr = Math.pow(nr, invG);
          ng = Math.pow(ng, invG);
          nb = Math.pow(nb, invG);
        }
        r = nr; g = ng; b = nb;
      }
      d[i] = r * 255;
      d[i + 1] = g * 255;
      d[i + 2] = b * 255;
      d[i + 3] = a * 255;
    }
    ctx.putImageData(img, 0, 0);
  }

  dispose() {}
}

/** Picks the most common corner colour of a canvas — used for chroma "auto". */
export function sampleKeyColor(canvas: AnyCanvas): [number, number, number] {
  const ctx = ctx2d(canvas);
  const { width: W, height: H } = canvas;
  const pts = [[2, 2], [W - 3, 2], [2, H - 3], [W - 3, H - 3], [W >> 1, 2], [2, H >> 1]];
  const cols = pts.map(([x, y]) => Array.from(ctx.getImageData(Math.max(0, x), Math.max(0, y), 1, 1).data.slice(0, 3)) as [number, number, number]);
  let best = cols[0];
  let bestScore = -1;
  for (const c of cols) {
    const score = cols.filter((o) => Math.abs(o[0] - c[0]) + Math.abs(o[1] - c[1]) + Math.abs(o[2] - c[2]) < 60).length;
    if (score > bestScore) {
      best = c;
      bestScore = score;
    }
  }
  return best;
}

export function chromaRgb(ch: ChromaKey, canvas: AnyCanvas): [number, number, number] {
  return ch.color === "auto" ? sampleKeyColor(canvas) : hexToRgb(ch.color);
}

let shared: FxProcessor | null = null;
let sharedKind: "gpu" | "cpu" | null = null;

export function getFx(kind: "gpu" | "cpu"): FxProcessor {
  if (shared && sharedKind === kind) return shared;
  shared?.dispose();
  try {
    shared = kind === "gpu" ? new GpuFx() : new CpuFx();
  } catch {
    shared = new CpuFx();
  }
  sharedKind = shared.kind;
  return shared;
}
