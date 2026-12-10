import { describe, expect, it } from "vitest";
import { bbToPlain, renderBBCode } from "@/lib/steam/bbcode";
import { STYLE_BY_ID, decorate, codePointLength } from "@/lib/text/unicode";
import { letterOf } from "@/lib/steam/achievements";

describe("bbcode", () => {
  it("renders basic tags", () => {
    const h = renderBBCode("[b]bold[/b] [i]it[/i]");
    expect(h).toContain("<b>bold</b>");
    expect(h).toMatch(/<i>it<\/i>/);
  });
  it("escapes html", () => {
    expect(renderBBCode("<script>alert(1)</script>")).not.toContain("<script>");
  });
  it("only links http(s)", () => {
    expect(renderBBCode("[url=javascript:alert(1)]x[/url]")).not.toContain("javascript:");
    expect(renderBBCode("[url=https://example.com]x[/url]")).toContain('href="https://example.com/"');
  });
  it("[hr][/hr] renders one rule and no stray tag", () => {
    const h = renderBBCode("a[hr][/hr]b");
    expect(h).not.toContain("[/hr]");
    expect(h.match(/<hr/g)).toHaveLength(1);
  });
  it("plain text strips tags", () => {
    expect(bbToPlain("[h1]Title[/h1][b]x[/b]").replace(/\s+/g, " ").trim()).toBe("Title x");
  });
});

describe("unicode styles", () => {
  it("bold maps letters and digits", () => {
    expect(STYLE_BY_ID.bold.map("Ab1")).toBe("𝐀𝐛𝟏");
    expect(codePointLength(STYLE_BY_ID.bold.map("Ab1"))).toBe(3);
  });
  it("decorate fills the frame", () => {
    expect(decorate("hi", "-={}=-")).toBe("-=hi=-");
  });
});

describe("achievement letters", () => {
  it.each([
    ["A", "A"],
    ["letter b", "B"],
    ["The Letter Z", "Z"],
    ["“Q”", "Q"],
    ["#7", "7"],
    ["Number 3", "3"],
    ["Apple", null],
    ["AB", null],
  ])("%s → %s", (name, ch) => expect(letterOf(name)).toBe(ch));
});

describe("canvas font strings", async () => {
  const { fontString } = await import("@/engine/scene/text");
  it("never contain CSS var() (canvas silently ignores the whole font)", () => {
    const f = fontString({ fontFamily: "JetBrains Mono", italic: false, fontWeight: 800, fontSize: 109 });
    expect(f).not.toContain("var(");
    expect(f).toMatch(/^800 109px .*JetBrains Mono.*monospace$/);
    expect(fontString({ fontFamily: "Segoe UI", italic: true, fontWeight: 400, fontSize: 20 })).toBe('italic 400 20px "Segoe UI", sans-serif');
  });
});
