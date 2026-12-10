import { describe, expect, it } from "vitest";
import { zipSync } from "fflate";
import { imageSize, modeFor, readDropped, showcaseFromPath } from "@/lib/upload-queue";

const gif = (w: number, h: number) => Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, w & 255, w >> 8, h & 255, h >> 8, 0, 0, 0, 0x3b]);
const png = (w: number, h: number) => {
  const b = new Uint8Array(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
};
const jpg = (w: number, h: number) => Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 0, 0, 0]);
const file = (name: string, bytes: Uint8Array) => ({ name, arrayBuffer: async () => bytes.slice().buffer }) as unknown as File;

describe("uploader queue", () => {
  it("reads sizes from headers", () => {
    expect(imageSize(gif(150, 430))).toEqual({ width: 150, height: 430 });
    expect(imageSize(png(506, 2000))).toEqual({ width: 506, height: 2000 });
    expect(imageSize(jpg(630, 300))).toEqual({ width: 630, height: 300 });
  });

  it("knows the showcase from kit folders and file names", () => {
    expect(showcaseFromPath("01_workshop-A_tier3/01_workshop-A_row1_part1.gif")).toBe("workshop-A");
    expect(showcaseFromPath("02_workshop-B_tier1/x.gif")).toBe("workshop-B");
    expect(showcaseFromPath("03_artwork/01_artwork_main-506.gif")).toBe("artwork");
    expect(showcaseFromPath("06_video-showcase/a.gif")).toBe("video-showcase");
    expect(showcaseFromPath("07_guide-cover/cover.png")).toBe("guide-cover");
    expect(showcaseFromPath("01_workshop-A_row1_part1.gif")).toBe("workshop-A");
    expect(showcaseFromPath("my cat.gif")).toBe("artwork");
  });

  it("picks the upload route", () => {
    expect(modeFor("workshop-A", 150, 150)).toBe("workshop");
    expect(modeFor("artwork", 506, 3000)).toBe("artwork-long");
    expect(modeFor("artwork", 506, 400)).toBe("artwork");
    expect(modeFor("screenshot", 200, 1000)).toBe("screenshot");
    expect(modeFor("guide-cover", 200, 200)).toBeNull();
  });

  it("opens a kit zip in upload order and skips the preview and readme", async () => {
    const z = zipSync({
      "00_README.txt": new TextEncoder().encode("hi"),
      "00_preview.png": png(10, 10),
      "01_workshop-A_tier1/02_workshop-A_row1_part2.gif": gif(150, 150),
      "01_workshop-A_tier1/10_workshop-A_row1_part10.gif": gif(150, 150),
      "01_workshop-A_tier1/01_workshop-A_row1_part1.gif": gif(150, 150),
      "03_artwork/01_artwork_main-506.gif": gif(506, 3000),
    });
    const { items, skipped } = await readDropped([file("kit.zip", z), file("notes.pdf", new Uint8Array([1, 2]))]);
    expect(items.map((i) => i.name)).toEqual(["01_workshop-A_row1_part1.gif", "02_workshop-A_row1_part2.gif", "10_workshop-A_row1_part10.gif", "01_artwork_main-506.gif"]);
    expect(items.map((i) => i.mode)).toEqual(["workshop", "workshop", "workshop", "artwork-long"]);
    expect(skipped).toEqual(["notes.pdf (Steam only takes GIF, PNG or JPG)"]);
  });
});
