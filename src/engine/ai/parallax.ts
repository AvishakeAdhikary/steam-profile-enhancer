"use client";
/**
 * 3D parallax ("2.5D photo") from an image + depth map. Each output pixel marches along the camera
 * offset from near to far and takes the first surface it hits, so near objects correctly cover
 * what is behind them. WebGL2 when available, a JS loop otherwise. Exposed as a FrameSource so
 * every exporter (GIF fitting, video, showcases) works on it unchanged.
 */
import type { FrameSource } from "../decode";

export type ParallaxMotion = "circle" | "sway" | "vertical" | "figure8" | "dolly";

export interface ParallaxParams {
  motion: ParallaxMotion;
  /** camera travel, fraction of the width (0.005..0.08) */
  amount: number;
  /** depth plane that stays still (0 = far, 1 = near) */
  focus: number;
  durationMs: number;
  fps: number;
  /** grow near edges by this many depth pixels to reduce stretching halos */
  dilate: number;
  /** invert the depth map (for maps where white = far) */
  invert: boolean;
}

export const DEFAULT_PARALLAX: ParallaxParams = { motion: "circle", amount: 0.025, focus: 0.5, durationMs: 3000, fps: 25, dilate: 2, invert: false };

/** Camera offset (uv units) and dolly factor at phase u (0..1, loops seamlessly). */
export function cameraAt(p: Pick<ParallaxParams, "motion" | "amount">, u: number): { ox: number; oy: number; dolly: number } {
  const a = p.amount, w = 2 * Math.PI * u;
  switch (p.motion) {
    case "circle":
      return { ox: a * Math.cos(w), oy: a * Math.sin(w) * 0.6, dolly: 0 };
    case "sway":
      return { ox: a * Math.sin(w), oy: 0, dolly: 0 };
    case "vertical":
      return { ox: 0, oy: a * Math.sin(w), dolly: 0 };
    case "figure8":
      return { ox: a * Math.sin(w), oy: a * 0.5 * Math.sin(2 * w), dolly: 0 };
    case "dolly":
      return { ox: 0, oy: 0, dolly: a * 2.5 * (0.5 - 0.5 * Math.cos(w)) };
  }
}

/** Max-filter the near (bright) areas outward, then normalise to bytes. */
export function prepareDepth(depth: Float32Array, w: number, h: number, dilate: number, invert: boolean): Uint8Array {
  let a = invert ? depth.map((v) => 1 - v) : depth.slice();
  for (let k = 0; k < dilate; k++) {
    const b = new Float32Array(a.length);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let m = a[y * w + x];
        if (x > 0) m = Math.max(m, a[y * w + x - 1]);
        if (x < w - 1) m = Math.max(m, a[y * w + x + 1]);
        if (y > 0) m = Math.max(m, a[(y - 1) * w + x]);
        if (y < h - 1) m = Math.max(m, a[(y + 1) * w + x]);
        b[y * w + x] = m;
      }
    }
    a = b;
  }
  const out = new Uint8Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = Math.max(0, Math.min(255, a[i] * 255 + 0.5));
  return out;
}

const VS = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = p * 0.5 + 0.5; uv.y = 1.0 - uv.y; gl_Position = vec4(p, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D img; uniform sampler2D dep;
uniform vec2 off; uniform float dolly; uniform float focus; uniform float zoom;
const int STEPS = 40;
void main(){
  vec2 q = (uv - 0.5) / zoom + 0.5;
  vec2 dir = off + (q - 0.5) * dolly;
  vec2 hit = q - (0.0 - focus) * dir;
  float prevL = 1.0; vec2 prevP = q - (1.0 - focus) * dir; float prevD = texture(dep, prevP).r;
  if (prevD >= 1.0) { hit = prevP; }
  else {
    for (int i = 1; i <= STEPS; i++) {
      float L = 1.0 - float(i) / float(STEPS);
      vec2 pp = q - (L - focus) * dir;
      float d = texture(dep, pp).r;
      if (d >= L) {
        // refine between the previous and this layer
        float t = (prevL - prevD) / max(1e-4, (prevL - prevD) - (L - d));
        hit = mix(prevP, pp, clamp(t, 0.0, 1.0));
        break;
      }
      prevL = L; prevP = pp; prevD = d; hit = pp;
    }
  }
  o = texture(img, clamp(hit, vec2(0.0), vec2(1.0)));
}`;

interface Renderer {
  render(ox: number, oy: number, dolly: number): OffscreenCanvas;
  dispose(): void;
}

function glRenderer(img: ImageBitmap, depth: Uint8Array, dw: number, dh: number, w: number, h: number, zoom: number, focus: number): Renderer | null {
  const c = new OffscreenCanvas(w, h);
  const gl = c.getContext("webgl2", { premultipliedAlpha: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tex = (unit: number) => {
    const t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const t0 = tex(0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  const t1 = tex(1);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, dw, dh, 0, gl.RED, gl.UNSIGNED_BYTE, depth);
  gl.uniform1i(gl.getUniformLocation(prog, "img"), 0);
  gl.uniform1i(gl.getUniformLocation(prog, "dep"), 1);
  gl.uniform1f(gl.getUniformLocation(prog, "focus"), focus);
  gl.uniform1f(gl.getUniformLocation(prog, "zoom"), zoom);
  const uOff = gl.getUniformLocation(prog, "off");
  const uDolly = gl.getUniformLocation(prog, "dolly");
  gl.viewport(0, 0, w, h);
  return {
    render(ox, oy, dolly) {
      gl.uniform2f(uOff, ox, oy);
      gl.uniform1f(uDolly, dolly);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return c;
    },
    dispose() {
      gl.deleteTexture(t0);
      gl.deleteTexture(t1);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

function cpuRenderer(img: ImageBitmap, depth: Uint8Array, dw: number, dh: number, w: number, h: number, zoom: number, focus: number): Renderer {
  const src = new OffscreenCanvas(w, h);
  const sctx = src.getContext("2d", { willReadFrequently: true })!;
  sctx.drawImage(img, 0, 0, w, h);
  const px = sctx.getImageData(0, 0, w, h).data;
  const out = new OffscreenCanvas(w, h);
  const octx = out.getContext("2d")!;
  const res = octx.createImageData(w, h);
  const STEPS = 20;
  const dAt = (u: number, v: number) => {
    const x = Math.min(dw - 1, Math.max(0, Math.round(u * dw - 0.5)));
    const y = Math.min(dh - 1, Math.max(0, Math.round(v * dh - 0.5)));
    return depth[y * dw + x] / 255;
  };
  return {
    render(ox, oy, dolly) {
      const d = res.data;
      for (let y = 0; y < h; y++) {
        const qv = ((y + 0.5) / h - 0.5) / zoom + 0.5;
        for (let x = 0; x < w; x++) {
          const qu = ((x + 0.5) / w - 0.5) / zoom + 0.5;
          const dx = ox + (qu - 0.5) * dolly, dy = oy + (qv - 0.5) * dolly;
          let hu = qu + focus * dx, hv = qv + focus * dy;
          for (let i = 0; i <= STEPS; i++) {
            const L = 1 - i / STEPS;
            const pu = qu - (L - focus) * dx, pv = qv - (L - focus) * dy;
            hu = pu;
            hv = pv;
            if (dAt(pu, pv) >= L) break;
          }
          const sx = Math.min(w - 1, Math.max(0, Math.round(hu * w - 0.5)));
          const sy = Math.min(h - 1, Math.max(0, Math.round(hv * h - 0.5)));
          const si = (sy * w + sx) * 4, di = (y * w + x) * 4;
          d[di] = px[si];
          d[di + 1] = px[si + 1];
          d[di + 2] = px[si + 2];
          d[di + 3] = px[si + 3];
        }
      }
      octx.putImageData(res, 0, 0);
      return out;
    },
    dispose() {},
  };
}

let pseq = 0;

export function makeParallaxSource(o: { name: string; image: ImageBitmap; depth: Float32Array; dw: number; dh: number; params: ParallaxParams; useGpu: boolean; maxSide?: number }): FrameSource & { engine: "gpu" | "cpu" } {
  const p = o.params;
  const max = o.maxSide ?? 1280;
  const s = Math.min(1, max / Math.max(o.image.width, o.image.height));
  const w = Math.round(o.image.width * s), h = Math.round(o.image.height * s);
  const depthBytes = prepareDepth(o.depth, o.dw, o.dh, p.dilate, p.invert);
  // zoom in a little so the edges never show what is outside the picture
  const zoom = 1 + Math.min(0.25, p.amount * 2.2 + (p.motion === "dolly" ? p.amount : 0));
  let r: Renderer | null = o.useGpu ? glRenderer(o.image, depthBytes, o.dw, o.dh, w, h, zoom, p.focus) : null;
  const engine = r ? "gpu" : "cpu";
  if (!r) r = cpuRenderer(o.image, depthBytes, o.dw, o.dh, w, h, zoom, p.focus);
  const frame = (t: number) => {
    const u = (((t % p.durationMs) + p.durationMs) % p.durationMs) / p.durationMs;
    const cam = cameraAt(p, u);
    return r!.render(cam.ox, cam.oy, cam.dolly);
  };
  return {
    id: `parallax_${Date.now().toString(36)}_${pseq++}`,
    name: o.name,
    kind: "animation",
    format: "png",
    width: w,
    height: h,
    durationMs: p.durationMs,
    fps: p.fps,
    frameCount: Math.max(2, Math.round((p.durationMs / 1000) * p.fps)),
    bytes: 0,
    url: "",
    getFrame: async (t) => frame(t),
    previewFrame: (t) => frame(t),
    dispose: () => r?.dispose(),
    notes: [`3D parallax · ${engine}`],
    engine,
  };
}
