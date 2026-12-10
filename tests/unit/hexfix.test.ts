import { describe, expect, it } from "vitest";
import { hexFix, isHexFixed } from "@/engine/hexfix";

const gif = Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0x3b]);
const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0xff, 0xd9]);

describe("hexFix", () => {
  it("replaces the GIF trailer", () => {
    const r = hexFix(gif);
    expect(r.status).toBe("fixed");
    expect(r.bytes.length).toBe(gif.length);
    expect(r.bytes.at(-1)).toBe(0x21);
    expect(gif.at(-1)).toBe(0x3b); // input untouched
  });
  it("is idempotent", () => {
    const once = hexFix(gif).bytes;
    const twice = hexFix(once);
    expect(twice.status).toBe("already");
    expect(twice.bytes).toEqual(once);
  });
  it("appends to PNG and JPG", () => {
    for (const b of [png, jpg]) {
      const r = hexFix(b);
      expect(r.status).toBe("appended");
      expect(r.bytes.length).toBe(b.length + 1);
      expect(isHexFixed(r.bytes)).toBe(true);
    }
  });
  it("appends to a truncated GIF instead of overwriting data", () => {
    const t = Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 2, 3]);
    const r = hexFix(t);
    expect(r.status).toBe("appended");
    expect(r.bytes.slice(0, t.length)).toEqual(t);
  });
  it("rejects other formats", () => {
    expect(hexFix(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9])).status).toBe("invalid");
  });
});
