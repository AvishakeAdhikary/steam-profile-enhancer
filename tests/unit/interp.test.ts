import { describe, expect, it } from "vitest";
import { blendFrames, estimateFlow, interpPosition, motionInterp, needsInterp, snapFps } from "@/engine/scene/interp";
import { clampRange } from "@/components/ui/range";

type Img = { width: number; height: number; data: Uint8ClampedArray; colorSpace: "srgb" };
const img = (w: number, h: number, px: (x: number, y: number) => number): Img => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = px(x, y), k = (y * w + x) * 4;
      data[k] = data[k + 1] = data[k + 2] = v;
      data[k + 3] = 255;
    }
  return { width: w, height: h, data, colorSpace: "srgb" };
};
const blank = (w: number, h: number) => img(w, h, () => 0);
// a bright 12×12 square on black, top-left corner at (x, y)
const square = (x: number, y: number) => img(96, 64, (px, py) => (px >= x && px < x + 12 && py >= y && py < y + 12 ? 255 : 0));
const centroidX = (m: Img) => {
  let s = 0, n = 0;
  for (let y = 0; y < m.height; y++)
    for (let x = 0; x < m.width; x++) {
      const v = m.data[(y * m.width + x) * 4];
      s += x * v;
      n += v;
    }
  return s / n;
};

describe("frame generation", () => {
  it("knows when frames are missing", () => {
    expect(needsInterp(24, 50, 1)).toBe(true);
    expect(needsInterp(60, 50, 1)).toBe(false);
    expect(needsInterp(30, 30, 1)).toBe(false);
    expect(needsInterp(30, 30, 0.5)).toBe(true); // slow motion
    expect(needsInterp(0, 60, 1)).toBe(false); // stills
  });

  it("places output time between frame centres", () => {
    expect(interpPosition(0.5 * (1000 / 24), 24)).toEqual({ j: 0, alpha: 0 });
    const p = interpPosition(1000 / 24, 24);
    expect(p.j).toBe(0);
    expect(p.alpha).toBeCloseTo(0.5);
  });

  it("blends halfway", () => {
    const out = blendFrames(img(2, 2, () => 0) as ImageData, img(2, 2, () => 200) as ImageData, 0.5, blank(2, 2) as ImageData);
    expect(out.data[0]).toBe(100);
    expect(out.data[3]).toBe(255);
  });

  it("finds motion and puts the in-between square halfway, not ghosted at both ends", () => {
    const a = square(30, 26), b = square(40, 26);
    const flow = estimateFlow(a as ImageData, b as ImageData, { maxSide: 96, block: 8, radius: 12 });
    const moving = Array.from(flow.fx).filter((v) => Math.abs(v) > 0.5);
    expect(moving.length).toBeGreaterThan(0);
    expect(Math.max(...moving)).toBeCloseTo(10, 0);
    const mid = motionInterp(a as ImageData, b as ImageData, 0.5, flow, blank(96, 64) as ImageData);
    expect(centroidX(mid as Img)).toBeGreaterThan(38);
    expect(centroidX(mid as Img)).toBeLessThan(44);
    // the halfway square is solid where a blend would only be half bright
    expect(mid.data[(32 * 96 + 41) * 4]).toBeGreaterThan(200);
  });

  it("snaps measured rates to real ones", () => {
    expect(snapFps(23.9)).toBe(23.976);
    expect(snapFps(29.4)).toBe(29.97);
    expect(snapFps(59.2)).toBe(59.94);
    expect(snapFps(37)).toBe(37);
  });
});

describe("trim range", () => {
  it("never lets start pass end", () => {
    expect(clampRange(900, 1000, 0, 2000, 100, "start")).toEqual([900, 1000]);
    expect(clampRange(950, 1000, 0, 2000, 100, "start")).toEqual([900, 1000]);
    expect(clampRange(500, 520, 0, 2000, 100, "end")).toEqual([500, 600]);
  });
  it("keeps inside the clip", () => {
    expect(clampRange(-50, 3000, 0, 2000, 100, "start")).toEqual([0, 2000]);
    expect(clampRange(1950, 2500, 0, 2000, 100, "end")).toEqual([1900, 2000]);
  });
  it("moves both ends together without changing the length", () => {
    expect(clampRange(1500, 2500, 0, 2000, 100, "both")).toEqual([1000, 2000]);
    expect(clampRange(-300, 700, 0, 2000, 100, "both")).toEqual([0, 1000]);
  });
  it("copes with clips shorter than the minimum gap", () => {
    expect(clampRange(0, 50, 0, 60, 100, "end")).toEqual([0, 60]);
  });
});
