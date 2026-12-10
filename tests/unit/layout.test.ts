import { describe, expect, it } from "vitest";
import { featuredLayout, guideLayout, splitLayout, squaresLayout, workshopAutoPartHeight, workshopLayout } from "@/lib/steam/layout";
import { SPLIT, WORKSHOP } from "@/lib/steam/specs";

describe("workshop layout", () => {
  it.each([1, 2, 3] as const)("tier %i has 5 × tier parts of 150px in upload order", (tier) => {
    const L = workshopLayout({ tier, partHeight: 430, gapAware: true });
    expect(L.slices).toHaveLength(5 * tier);
    expect(L.slices.map((s) => s.order)).toEqual(Array.from({ length: 5 * tier }, (_, i) => i + 1));
    for (const s of L.slices) {
      expect(s.w).toBe(WORKSHOP.partWidth);
      expect(s.h).toBe(430);
      expect(s.x + s.w).toBeLessThanOrEqual(L.width);
      expect(s.y + s.h).toBeLessThanOrEqual(L.height);
    }
  });

  it("gap-aware canvas maps to Steam's 632px container", () => {
    const L = workshopLayout({ tier: 1, partHeight: 150, gapAware: true });
    expect(Math.round(L.width * WORKSHOP.scale)).toBeCloseTo(WORKSHOP.containerDisplay, -1);
    const tight = workshopLayout({ tier: 1, partHeight: 150, gapAware: false });
    expect(tight.width).toBe(750);
  });

  it("parts never overlap", () => {
    const L = workshopLayout({ tier: 3, partHeight: 200, gapAware: true });
    for (const a of L.slices)
      for (const b of L.slices) {
        if (a === b) continue;
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap).toBe(false);
      }
  });

  it("squares are 150×150", () => {
    const L = squaresLayout(2, true);
    expect(L.slices.every((s) => s.w === 150 && s.h === 150)).toBe(true);
    expect(L.kind).toBe("squares");
  });

  it("auto part height keeps a source's aspect", () => {
    const h = workshopAutoPartHeight(1000, 500, 1, false);
    expect(h).toBe(375);
  });
});

describe("split / featured / guide", () => {
  it("artwork is 506 + gap + 100", () => {
    const L = splitLayout({ kind: "artwork", height: 300, gapAware: true });
    expect(L.width).toBe(SPLIT.mainWidth + SPLIT.gap + SPLIT.sideWidth);
    expect(L.slices.map((s) => s.w)).toEqual([506, 100]);
    expect(L.slices[1].x).toBe(506 + SPLIT.gap);
  });
  it("shorter right image", () => {
    const L = splitLayout({ kind: "screenshot", height: 400, gapAware: false, sideHeightRatio: 0.5 });
    expect(L.slices[1].h).toBe(200);
  });
  it("featured is 630 wide", () => {
    expect(featuredLayout(800).slices[0]).toMatchObject({ w: 630, h: 800 });
  });
  it("guide falls back to the first preset", () => {
    expect(guideLayout("nope").slices).toHaveLength(1);
  });
});
