import { describe, expect, it } from "vitest";
import { archiveName, folderName, sliceFileName, slugify } from "@/lib/steam/naming";
import { featuredLayout, splitLayout, workshopLayout } from "@/lib/steam/layout";

describe("naming", () => {
  it("slugifies", () => {
    expect(slugify("  My Cool Profile!! ")).toBe("my-cool-profile");
    expect(slugify("")).toBe("untitled");
  });
  it("archive names carry project, kind and date", () => {
    expect(archiveName("My Kit", "steam-kit", new Date(2026, 11, 10))).toBe("my-kit_steam-kit_2026-12-10.zip");
  });
  it("folders are numbered with workshop tier", () => {
    expect(folderName(1, { showcase: "workshop", variant: "A", tier: 3 })).toBe("01_workshop-A_tier3");
    expect(folderName(3, { showcase: "artwork" })).toBe("03_artwork");
  });
  it("workshop parts name row and column in upload order", () => {
    const L = workshopLayout({ tier: 2, partHeight: 200, gapAware: true });
    const names = L.slices.map((s) => sliceFileName(s, { showcase: "workshop", variant: "B" }, "gif", 2));
    expect(names[0]).toBe("01_workshop-B_row1_part1.gif");
    expect(names[9]).toBe("10_workshop-B_row2_part5.gif");
    expect(new Set(names).size).toBe(names.length);
  });
  it("split and featured roles", () => {
    const a = splitLayout({ kind: "artwork", height: 300, gapAware: true });
    expect(a.slices.map((s) => sliceFileName(s, { showcase: "artwork" }, ".gif"))).toEqual(["01_artwork_main-506.gif", "02_artwork_side-100.gif"]);
    expect(sliceFileName(featuredLayout(300).slices[0], { showcase: "featured" }, "gif")).toBe("01_featured_630.gif");
  });
});
