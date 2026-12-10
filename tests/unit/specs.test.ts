import { describe, expect, it } from "vitest";
import { levelForXp, showcasePointCost, showcaseSlotsForLevel, totalXpForLevel, xpForNextLevel } from "@/lib/steam/specs";

describe("levels and points", () => {
  it("slots: first at 10, then every 10 levels", () => {
    expect(showcaseSlotsForLevel(9)).toBe(0);
    expect(showcaseSlotsForLevel(10)).toBe(1);
    expect(showcaseSlotsForLevel(59)).toBe(5);
  });
  it("xp per level grows every 10 levels", () => {
    expect(xpForNextLevel(0)).toBe(100);
    expect(xpForNextLevel(10)).toBe(200);
    expect(totalXpForLevel(10)).toBe(1000);
    expect(totalXpForLevel(20)).toBe(3000);
  });
  it("levelForXp inverts totalXpForLevel", () => {
    for (const l of [0, 1, 9, 10, 37, 100]) expect(levelForXp(totalXpForLevel(l))).toBe(l);
  });
  it("showcase point costs", () => {
    expect(showcasePointCost(1, false)).toBe(0);
    expect(showcasePointCost(3, false)).toBe(6000);
    expect(showcasePointCost(2, true)).toBe(9000);
  });
});
