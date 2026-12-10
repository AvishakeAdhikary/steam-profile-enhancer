import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { validateEntry } from "../../scripts/build-gallery.mjs";
import { extract, findAttachment, slugFrom } from "../../scripts/gallery-intake.mjs";
import { cleanTags, matchEntry, submissionProblems, type GalleryEntry } from "@/lib/gallery";
import { uploadModeFor } from "@/lib/extension";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const spe = (tool = "designer", extra: Record<string, Uint8Array> = {}, types: Record<string, string> = { t1: "image/png" }) =>
  zipSync({ "project.json": strToU8(JSON.stringify({ format: "spe", version: 1, types, project: { id: "p", name: "x", tool, media: {}, state: { scenes: [] }, thumb: "t1" } })), "blobs/t1": PNG, ...extra });
const entry = { title: "Neon night", author: "someone", tool: "designer", tags: ["neon"], description: "glow", license: "CC0-1.0", added: "2026-12-10" };

function makeEntry(slug: string, files: Record<string, Uint8Array | string>) {
  const root = mkdtempSync(join(tmpdir(), "spe-gal-"));
  const dir = join(root, slug);
  mkdirSync(dir);
  for (const [n, d] of Object.entries(files)) writeFileSync(join(dir, n), d);
  return dir;
}

describe("gallery validation", () => {
  it("accepts a good entry and uses the project thumbnail as preview", () => {
    const r = validateEntry(makeEntry("neon-night", { "entry.json": JSON.stringify(entry), "project.spe": spe() }));
    expect(r.errors).toEqual([]);
    expect(r.preview?.ext).toBe("png");
  });
  it("rejects markup, bad licences, tool mismatches and stray files", () => {
    const r = validateEntry(makeEntry("Bad Slug", { "entry.json": JSON.stringify({ ...entry, title: "<script>", license: "MIT", tool: "workshop" }), "project.spe": spe(), "run.sh": "echo" }));
    const all = r.errors.join("\n");
    expect(all).toMatch(/folder name/);
    expect(all).toMatch(/unexpected file "run.sh"/);
    expect(all).toMatch(/title/);
    expect(all).toMatch(/license/);
    expect(all).toMatch(/made in "designer"/);
  });
  it("rejects non-media blobs and fake previews", () => {
    const r = validateEntry(makeEntry("evil", { "entry.json": JSON.stringify(entry), "project.spe": spe("designer", { "blobs/x": strToU8("<html>") }, { t1: "image/png", x: "text/html" }), "preview.gif": "not a gif" }));
    expect(r.errors.join("\n")).toMatch(/text\/html/);
    expect(r.errors.join("\n")).toMatch(/isn't a real GIF/);
  });
});

describe("gallery intake", () => {
  it("only takes zips attached on github.com", () => {
    expect(findAttachment("see https://evil.example/x.zip")).toBeNull();
    expect(findAttachment("[gallery_a.zip](https://github.com/user-attachments/files/123/gallery_a.zip)")).toBe("https://github.com/user-attachments/files/123/gallery_a.zip");
    expect(findAttachment("https://github.com/o/r/files/99/gallery_b.zip")).toBe("https://github.com/o/r/files/99/gallery_b.zip");
  });
  it("extracts top-level or one-folder zips and refuses traversal and extra files", () => {
    const z1 = zipSync({ "neon/entry.json": strToU8("{}"), "neon/project.spe": spe(), "__MACOSX/neon/._entry.json": strToU8("") });
    expect(Object.keys(extract(z1)).sort()).toEqual(["entry.json", "project.spe"]);
    expect(() => extract(zipSync({ "../entry.json": strToU8("{}"), "project.spe": spe() }))).toThrow(/unexpected path/);
    expect(() => extract(zipSync({ "entry.json": strToU8("{}"), "project.spe": spe(), "x.js": strToU8("") }))).toThrow(/unexpected file/);
    expect(() => extract(zipSync({ "entry.json": strToU8("{}") }))).toThrow(/project.spe/);
  });
  it("makes unique slugs", () => {
    const taken = new Set(["neon-night"]);
    expect(slugFrom("Neon Night!", (s: string) => taken.has(s))).toBe("neon-night-2");
    expect(slugFrom("☆", () => false)).toBe("entry");
  });
});

describe("gallery client helpers", () => {
  const e: GalleryEntry = { slug: "a", title: "Neon night", author: "kai", tool: "designer", tags: ["purple", "anime"], description: "fireflies", license: "CC0-1.0", added: "2026-12-10", preview: "", spe: "", bytes: 1, animated: false };
  it("searches every word across fields", () => {
    expect(matchEntry(e, "neon anime")).toBe(true);
    expect(matchEntry(e, "neon winter")).toBe(false);
    expect(matchEntry(e, "")).toBe(true);
  });
  it("cleans tags like the server does", () => {
    expect(cleanTags("Anime, #Purple  rain,,rain, a-b_c, -x")).toEqual(["anime", "purple", "rain", "a-bc", "x"]);
  });
  it("lists submission problems", () => {
    expect(submissionProblems({ title: "ok title", author: "kai", tags: [], description: "", license: "CC0-1.0" }, { id: "p", name: "n", tool: "designer", createdAt: 0, updatedAt: 0, media: {}, state: {}, thumb: "t" })).toEqual([]);
    expect(submissionProblems({ title: "x", author: "", tags: [], description: "", license: "CC0-1.0" }, null)).toHaveLength(3);
  });
});

describe("uploader modes", () => {
  it("maps showcases to Steam upload settings", () => {
    expect(uploadModeFor("workshop", 150, 600)).toBe("workshop");
    expect(uploadModeFor("artwork", 506, 506)).toBe("artwork");
    expect(uploadModeFor("featured", 630, 2000)).toBe("artwork-long");
    expect(uploadModeFor("screenshot", 506, 1500)).toBe("screenshot");
    expect(uploadModeFor("guide-cover", 512, 512)).toBeNull();
  });
});
