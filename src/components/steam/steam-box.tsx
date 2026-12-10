"use client";
import { useMemo } from "react";
import { renderBBCode } from "@/lib/steam/bbcode";
import { cn } from "@/lib/cn";

/** Steam-styled showcase block rendering BBCode at true width (632px content). */
export function SteamBox({ title, bbcode, bg, className, width = 652, guide }: { title?: string; bbcode: string; bg?: string | null; className?: string; width?: number; guide?: boolean }) {
  const html = useMemo(() => renderBBCode(bbcode), [bbcode]);
  return (
    <div className={cn("overflow-x-auto rounded-md p-4", className)} style={{ background: bg ? `url(${bg}) center top / cover` : "radial-gradient(circle at 50% 0%, #2a475e 0%, #0e141b 75%)" }}>
      <div style={{ width, fontFamily: '"Motiva Sans", Arial, Helvetica, sans-serif' }} className={cn("mx-auto rounded-[3px]", guide ? "bg-[#1b2838]" : "bg-[rgba(0,0,0,.55)]")}>
        {title !== undefined && (
          <div className="flex h-10 items-center px-2.5 text-[16px] font-light text-white" style={{ background: "linear-gradient(90deg, rgba(0,0,0,.25), rgba(0,0,0,0))" }}>
            {title}
          </div>
        )}
        <div className="steam-text px-2.5 pb-3 pt-4" dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    </div>
  );
}

/** Small BBCode toolbar that wraps the selection in a textarea. */
export function BBToolbar({ target, onChange }: { target: React.RefObject<HTMLTextAreaElement | null>; onChange: (v: string) => void }) {
  const wrap = (open: string, close: string) => {
    const ta = target.current;
    if (!ta) return;
    const { selectionStart: a, selectionEnd: b, value } = ta;
    const next = value.slice(0, a) + open + value.slice(a, b) + close + value.slice(b);
    onChange(next);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(a + open.length, b + open.length);
    });
  };
  const tools: [string, string, string][] = [
    ["H1", "[h1]", "[/h1]"],
    ["H2", "[h2]", "[/h2]"],
    ["H3", "[h3]", "[/h3]"],
    ["B", "[b]", "[/b]"],
    ["I", "[i]", "[/i]"],
    ["U", "[u]", "[/u]"],
    ["S", "[strike]", "[/strike]"],
    ["spoiler", "[spoiler]", "[/spoiler]"],
    ["url", "[url=https://]", "[/url]"],
    ["hr", "[hr][/hr]", ""],
    ["list", "[list]\n[*]", "\n[/list]"],
    ["quote", "[quote]", "[/quote]"],
    ["code", "[code]", "[/code]"],
    ["noparse", "[noparse]", "[/noparse]"],
  ];
  return (
    <div className="flex flex-wrap gap-1">
      {tools.map(([l, o, c]) => (
        <button key={l} type="button" onClick={() => wrap(o, c)} className="rounded border border-border px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground hover:border-signal hover:text-foreground">
          {l}
        </button>
      ))}
    </div>
  );
}
