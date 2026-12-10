/**
 * Probes the device once and decides whether heavy pixel work runs on the GPU (WebGL2 shaders)
 * or the CPU (typed-array loops in JS). Users can override in settings or with ?engine=cpu|gpu.
 */

export type EngineKind = "gpu" | "cpu";
export type EnginePref = "auto" | EngineKind;

export interface Capabilities {
  engine: EngineKind;
  reason: string;
  tier: "high" | "low";
  webgl2: boolean;
  webgpu: boolean;
  softwareGpu: boolean;
  gpuName: string;
  cores: number;
  memoryGB: number | null;
  webcodecs: boolean;
  imageDecoder: boolean;
  offscreen: boolean;
  workers: number;
  benchGpuMs: number | null;
  benchCpuMs: number;
}

let cached: Capabilities | null = null;
let override: EnginePref = "auto";

const SOFTWARE_RE = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic|mesa offscreen/i;

function probeGL(): { ok: boolean; name: string; software: boolean } {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2", { failIfMajorPerformanceCaveat: true }) as WebGL2RenderingContext | null;
    if (!gl) return { ok: false, name: "none", software: false };
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return { ok: true, name, software: SOFTWARE_RE.test(name) };
  } catch {
    return { ok: false, name: "none", software: false };
  }
}

/** Tiny benchmark: blur a 512² buffer on CPU vs. a full-screen shader pass on GPU. */
function benchCpu(): number {
  const n = 512 * 512 * 4;
  const a = new Uint8ClampedArray(n);
  for (let i = 0; i < n; i++) a[i] = i & 255;
  const t0 = performance.now();
  const out = new Uint8ClampedArray(n);
  for (let pass = 0; pass < 4; pass++) for (let i = 4; i < n - 4; i++) out[i] = (a[i - 4] + a[i] * 2 + a[i + 4]) >> 2;
  return performance.now() - t0;
}

function benchGpu(): number | null {
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const gl = c.getContext("webgl2");
    if (!gl) return null;
    const vs = gl.createShader(gl.VERTEX_SHADER)!;
    gl.shaderSource(vs, "#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0,1);}");
    gl.compileShader(vs);
    const fs = gl.createShader(gl.FRAGMENT_SHADER)!;
    gl.shaderSource(fs, "#version 300 es\nprecision highp float;out vec4 o;void main(){vec2 u=gl_FragCoord.xy/512.;float s=0.;for(int i=0;i<64;i++){s+=sin(u.x*float(i))*cos(u.y*float(i));}o=vec4(s,u,1);}");
    gl.compileShader(fs);
    const p = gl.createProgram()!;
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    gl.useProgram(p);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const px = new Uint8Array(4);
    const t0 = performance.now();
    for (let i = 0; i < 8; i++) gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // forces completion
    const t = performance.now() - t0;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return t;
  } catch {
    return null;
  }
}

export function readEngineOverride(): EnginePref {
  if (typeof window === "undefined") return "auto";
  const q = new URLSearchParams(window.location.search).get("engine");
  if (q === "cpu" || q === "gpu") return q;
  return override;
}

export function setEngineOverride(pref: EnginePref) {
  override = pref;
  if (cached) cached = { ...cached, ...decide(cached, readEngineOverride()) };
}

function decide(c: Omit<Capabilities, "engine" | "reason"> | Capabilities, pref: EnginePref): Pick<Capabilities, "engine" | "reason"> {
  if (pref === "cpu") return { engine: "cpu", reason: "forced cpu" };
  if (pref === "gpu") return c.webgl2 ? { engine: "gpu", reason: "forced gpu" } : { engine: "cpu", reason: "gpu forced but webgl2 unavailable" };
  if (!c.webgl2) return { engine: "cpu", reason: "webgl2 unavailable" };
  if (c.softwareGpu) return { engine: "cpu", reason: `software renderer (${c.gpuName})` };
  if (c.benchGpuMs !== null && c.benchGpuMs > c.benchCpuMs * 1.5) return { engine: "cpu", reason: "gpu slower than cpu in benchmark" };
  return { engine: "gpu", reason: "hardware webgl2" };
}

export function detectCapabilities(force = false): Capabilities {
  if (cached && !force) return cached;
  const gl = probeGL();
  const nav = navigator as Navigator & { deviceMemory?: number; gpu?: unknown };
  const cores = Math.max(1, nav.hardwareConcurrency || 2);
  const memoryGB = typeof nav.deviceMemory === "number" ? nav.deviceMemory : null;
  const cpuMs = benchCpu();
  const gpuMs = gl.ok ? benchGpu() : null;
  const base = {
    tier: (cores >= 6 && (memoryGB === null || memoryGB >= 4) ? "high" : "low") as "high" | "low",
    webgl2: gl.ok,
    webgpu: "gpu" in nav,
    softwareGpu: gl.software,
    gpuName: gl.name,
    cores,
    memoryGB,
    webcodecs: typeof (globalThis as { VideoEncoder?: unknown }).VideoEncoder === "function",
    imageDecoder: typeof (globalThis as { ImageDecoder?: unknown }).ImageDecoder === "function",
    offscreen: typeof OffscreenCanvas === "function",
    workers: Math.max(1, Math.min(cores - 1, memoryGB !== null && memoryGB <= 2 ? 2 : 8)),
    benchGpuMs: gpuMs === null ? null : Math.round(gpuMs * 10) / 10,
    benchCpuMs: Math.round(cpuMs * 10) / 10,
  };
  cached = { ...base, ...decide(base, readEngineOverride()) };
  return cached;
}

export function getCapabilities(): Capabilities | null {
  return cached;
}
