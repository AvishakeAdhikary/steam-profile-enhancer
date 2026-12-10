import { describe, expect, it } from "vitest";
import { chwToRGBA, depthInputSize, floatToHalf, halfToFloat, levels, matteInputSize, normalizeMinMax, padUp, rgbaToCHW, rgbaToCHWPadded, tilePlan, writePly } from "@/engine/ai/prep";
import { MODELS, modelUrl } from "@/engine/ai/models";
import { cameraAt, prepareDepth } from "@/engine/ai/parallax";

describe("AI input sizes", () => {
  it("MODNet: short edge 512, multiples of 32", () => {
    expect(matteInputSize(1920, 1080)).toEqual({ w: 896, h: 512 });
    expect(matteInputSize(500, 500)).toEqual({ w: 512, h: 512 });
    const tall = matteInputSize(300, 3000);
    expect(tall.h).toBeLessThanOrEqual(1024);
    expect(tall.w % 32).toBe(0);
  });
  it("Depth Anything: 518 target, multiples of 14", () => {
    const s = depthInputSize(1920, 1080);
    expect(s.h).toBe(518);
    expect(s.w % 14).toBe(0);
    expect(Math.abs(s.w / s.h - 1920 / 1080)).toBeLessThan(0.03);
    expect(depthInputSize(4000, 400).w).toBeLessThanOrEqual(1036);
  });
  it("padUp", () => {
    expect(padUp(130, 8)).toBe(136);
    expect(padUp(128, 8)).toBe(128);
  });
});

describe("tensor conversion", () => {
  const rgba = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255]); // 2×2
  it("RGBA → CHW with mean/std", () => {
    const t = rgbaToCHW(rgba, 2, 2, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]);
    expect(Array.from(t.slice(0, 4))).toEqual([1, -1, -1, 1]); // R plane
    expect(Array.from(t.slice(8, 12))).toEqual([-1, -1, 1, 1]); // B plane
  });
  it("padding mirrors edges and round-trips", () => {
    const t = rgbaToCHWPadded(rgba, 2, 2, 4, 3);
    // row 0: x=2 mirrors x=1 (green), x=3 mirrors x=0 (red)
    expect(Array.from(t.slice(0, 4))).toEqual([1, 0, 0, 1]);
    const back = chwToRGBA(t, 4, 3, 0, 0, 2, 2);
    expect(Array.from(back)).toEqual(Array.from(rgba));
  });
});

describe("tiling", () => {
  it("kept areas cover the image exactly once", () => {
    const w = 301, h = 157;
    const cover = new Uint8Array(w * h);
    for (const t of tilePlan(w, h, 64, 12)) {
      expect(t.x + t.w).toBeLessThanOrEqual(w);
      expect(t.y + t.h).toBeLessThanOrEqual(h);
      for (let y = 0; y < t.kh; y++) for (let x = 0; x < t.kw; x++) cover[(t.y + t.ky + y) * w + t.x + t.kx + x]++;
    }
    expect(cover.every((c) => c === 1)).toBe(true);
  });
});

describe("numbers", () => {
  it("float16 round trip", () => {
    for (const v of [0, 1, -2.5, 0.333, 65504, 1e-5]) expect(halfToFloat(floatToHalf(v))).toBeCloseTo(v, v < 1e-3 ? 6 : 2);
  });
  it("normalize and levels", () => {
    expect(Array.from(normalizeMinMax(new Float32Array([2, 4, 6])))).toEqual([0, 0.5, 1]);
    expect(levels(0.5, 0.2, 0.8)).toBeCloseTo(0.5);
    expect(levels(0.1, 0.2, 0.8)).toBe(0);
    expect(levels(0.9, 0.2, 0.8)).toBe(1);
  });
});

describe("models", () => {
  it("every model has a file and a valid URL", () => {
    for (const m of MODELS) {
      const backends = Object.keys(m.files) as ("webgpu" | "wasm")[];
      expect(backends.length).toBeGreaterThan(0);
      for (const b of backends) expect(modelUrl("https://huggingface.co/", m, b)).toMatch(new RegExp(`^https://huggingface.co/${m.repo}/resolve/main/onnx/.+\\.onnx$`));
    }
  });
});

describe("parallax", () => {
  it("camera paths loop seamlessly", () => {
    for (const motion of ["circle", "sway", "vertical", "figure8", "dolly"] as const) {
      const a = cameraAt({ motion, amount: 0.03 }, 0), b = cameraAt({ motion, amount: 0.03 }, 1);
      expect(a.ox).toBeCloseTo(b.ox, 6);
      expect(a.oy).toBeCloseTo(b.oy, 6);
      expect(a.dolly).toBeCloseTo(b.dolly, 6);
    }
  });
  it("dilation grows near areas", () => {
    const d = new Float32Array(25);
    d[12] = 1;
    const out = prepareDepth(d, 5, 5, 1, false);
    expect([out[7], out[11], out[12], out[13], out[17]]).toEqual([255, 255, 255, 255, 255]);
    expect(out[0]).toBe(0);
    expect(prepareDepth(d, 5, 5, 0, true)[0]).toBe(255);
  });
});

describe("PLY", () => {
  it("writes a binary point cloud", () => {
    const ply = writePly({ x: new Float32Array([1, 2]), y: new Float32Array([3, 4]), z: new Float32Array([5, 6]), rgb: new Uint8Array([1, 2, 3, 4, 5, 6]) });
    const text = new TextDecoder().decode(ply.slice(0, 400));
    expect(text).toContain("element vertex 2");
    const start = text.indexOf("end_header\n") + "end_header\n".length;
    expect(ply.length).toBe(start + 30);
    const dv = new DataView(ply.buffer, start);
    expect(dv.getFloat32(15 + 8, true)).toBe(6);
    expect(dv.getUint8(15 + 14)).toBe(6);
  });
});
