import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { sniffBytes } from "@/engine/sniff";

const fx = (n: string) => new Uint8Array(readFileSync(fileURLToPath(new URL(`../fixtures/${n}`, import.meta.url))).subarray(0, 4096));

describe("sniff (magic bytes)", () => {
  it.each([
    ["clip.mp4", "mp4", "video"],
    ["clip.webm", "webm", "video"],
    ["clip.mkv", "mkv", "video"],
    ["anim.gif", "gif", "animation"],
    ["anim.apng", "apng", "animation"],
    ["still.png", "png", "image"],
  ])("%s → %s", (file, format, cls) => {
    const r = sniffBytes(fx(file), file);
    expect(r.format).toBe(format);
    expect(r.cls).toBe(cls);
  });
  it("ignores misleading extensions", () => {
    expect(sniffBytes(fx("still.png"), "photo.gif").format).toBe("png");
  });
  it("detects jpg, svg and unknown", () => {
    expect(sniffBytes(Uint8Array.from([0xff, 0xd8, 0xff, 0xe1])).format).toBe("jpg");
    expect(sniffBytes(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>')).format).toBe("svg");
    expect(sniffBytes(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])).format).toBe("unknown");
  });
});
