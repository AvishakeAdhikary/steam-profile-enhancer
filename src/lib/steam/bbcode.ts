/**
 * Steam BBCode: parser → tree → HTML (DOM previews) or rich-text blocks (canvas painter).
 * Supported: h1 h2 h3 b u i strike spoiler noparse hr url list olist * quote code table tr th td img (shown as link)
 */

export type BBNode = { type: "text"; text: string } | { type: "tag"; tag: string; attr: string | null; children: BBNode[] };

const BLOCK = new Set(["h1", "h2", "h3", "hr", "list", "olist", "quote", "code", "table", "tr", "th", "td", "*"]);
const KNOWN = new Set(["h1", "h2", "h3", "b", "u", "i", "strike", "spoiler", "noparse", "hr", "url", "list", "olist", "*", "quote", "code", "table", "tr", "th", "td", "img", "previewyoutube"]);
const VOID = new Set(["hr", "*"]);

export const BBCODE_TAGS = ["h1", "h2", "h3", "b", "i", "u", "strike", "spoiler", "noparse", "url", "hr", "list", "olist", "quote", "code", "table"] as const;

export function parseBBCode(src: string): BBNode[] {
  const root: BBNode & { type: "tag" } = { type: "tag", tag: "root", attr: null, children: [] };
  const stack: (BBNode & { type: "tag" })[] = [root];
  const re = /\[(\/?)([a-z0-9*]+)(?:=([^\]]*))?\]/gi;
  let last = 0;
  let m: RegExpExecArray | null;
  const top = () => stack[stack.length - 1];
  const pushText = (t: string) => {
    if (!t) return;
    const c = top().children;
    const prev = c[c.length - 1];
    if (prev && prev.type === "text") prev.text += t;
    else c.push({ type: "text", text: t });
  };
  while ((m = re.exec(src))) {
    const [full, close, rawTag, attr] = m;
    const tag = rawTag.toLowerCase();
    // inside noparse/code everything is literal until the matching close
    const cur = top();
    if ((cur.tag === "noparse" || cur.tag === "code") && !(close && tag === cur.tag)) continue;
    if (!KNOWN.has(tag)) continue;
    pushText(src.slice(last, m.index));
    last = m.index + full.length;
    if (close) {
      if (tag === "hr") continue; // Steam writes [hr][/hr]; the closing tag means nothing
      const idx = stack.map((s) => s.tag).lastIndexOf(tag);
      if (idx > 0) stack.length = idx;
      else pushText(full);
      continue;
    }
    if (tag === "*") {
      // close a previous list item
      if (top().tag === "*") stack.pop();
      const li: BBNode & { type: "tag" } = { type: "tag", tag: "*", attr: null, children: [] };
      top().children.push(li);
      stack.push(li);
      continue;
    }
    const node: BBNode & { type: "tag" } = { type: "tag", tag, attr: attr ?? null, children: [] };
    top().children.push(node);
    if (!VOID.has(tag)) stack.push(node);
  }
  pushText(src.slice(last));
  return root.children;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function safeUrl(u: string): string | null {
  try {
    const url = new URL(u.trim());
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/** Steam-styled HTML (class names styled by .bb-* in globals.css). Never emits raw user HTML. */
export function bbToHtml(nodes: BBNode[]): string {
  const out: string[] = [];
  for (const n of nodes) {
    if (n.type === "text") {
      out.push(esc(n.text).replace(/\n/g, "<br>"));
      continue;
    }
    const inner = () => bbToHtml(n.children);
    const text = () => n.children.map((c) => (c.type === "text" ? c.text : "")).join("");
    switch (n.tag) {
      case "h1":
      case "h2":
      case "h3":
        out.push(`<div class="bb-${n.tag}">${inner()}</div>`);
        break;
      case "b":
        out.push(`<b>${inner()}</b>`);
        break;
      case "i":
        out.push(`<i>${inner()}</i>`);
        break;
      case "u":
        out.push(`<u>${inner()}</u>`);
        break;
      case "strike":
        out.push(`<s>${inner()}</s>`);
        break;
      case "spoiler":
        out.push(`<span class="bb-spoiler">${inner()}</span>`);
        break;
      case "noparse":
        out.push(esc(text()));
        break;
      case "hr":
        out.push(`<hr class="bb-hr">`);
        break;
      case "url": {
        const href = safeUrl(n.attr ?? text());
        out.push(href ? `<a class="bb-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${inner()}</a>` : inner());
        break;
      }
      case "img": {
        const href = safeUrl(text());
        out.push(href ? `<a class="bb-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">[image]</a>` : "");
        break;
      }
      case "list":
        out.push(`<ul class="bb-list">${inner()}</ul>`);
        break;
      case "olist":
        out.push(`<ol class="bb-list">${inner()}</ol>`);
        break;
      case "*":
        out.push(`<li>${inner().replace(/^(<br>)+|(<br>)+$/g, "")}</li>`);
        break;
      case "quote":
        out.push(`<blockquote class="bb-quote">${n.attr ? `<div class="bb-quote-author">Originally posted by <b>${esc(n.attr)}</b>:</div>` : ""}${inner()}</blockquote>`);
        break;
      case "code":
        out.push(`<pre class="bb-code">${esc(text())}</pre>`);
        break;
      case "table":
        out.push(`<table class="bb-table">${inner().replace(/<br>/g, "")}</table>`);
        break;
      case "tr":
      case "th":
      case "td":
        out.push(`<${n.tag}>${inner()}</${n.tag}>`);
        break;
      default:
        out.push(inner());
    }
  }
  return out.join("");
}

export function renderBBCode(src: string): string {
  return bbToHtml(parseBBCode(src));
}

/* ───────────────────────── canvas rich-text blocks ───────────────────────── */

export interface Run {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  spoiler?: boolean;
  link?: boolean;
  mono?: boolean;
}

export interface TextBlock {
  kind: "p" | "h1" | "h2" | "h3" | "hr" | "li" | "quote" | "code";
  runs: Run[];
  bullet?: string;
  indent?: number;
}

export function bbToBlocks(nodes: BBNode[]): TextBlock[] {
  const blocks: TextBlock[] = [];
  let cur: TextBlock = { kind: "p", runs: [] };
  const flush = () => {
    if (cur.runs.length || cur.kind !== "p") blocks.push(cur);
    cur = { kind: "p", runs: [] };
  };
  const walk = (ns: BBNode[], style: Omit<Run, "text">, ctx: { list?: "ul" | "ol"; n?: { i: number }; indent: number; kind?: TextBlock["kind"] }) => {
    for (const n of ns) {
      if (n.type === "text") {
        const parts = n.text.split("\n");
        parts.forEach((p, i) => {
          if (i > 0) {
            const k = cur.kind;
            flush();
            if (ctx.kind) cur.kind = ctx.kind;
            else cur.kind = k === "li" ? "p" : "p";
            cur.indent = ctx.indent;
          }
          if (p) cur.runs.push({ ...style, text: p });
        });
        continue;
      }
      const t = n.tag;
      if (t === "hr") {
        flush();
        blocks.push({ kind: "hr", runs: [] });
        continue;
      }
      if (t === "h1" || t === "h2" || t === "h3" || t === "quote" || t === "code") {
        flush();
        cur.kind = t;
        cur.indent = ctx.indent;
        if (t === "code") cur.runs.push({ text: n.children.map((c) => (c.type === "text" ? c.text : "")).join(""), mono: true });
        else walk(n.children, { ...style, bold: style.bold || t.startsWith("h") }, { ...ctx, kind: t });
        flush();
        continue;
      }
      if (t === "list" || t === "olist") {
        flush();
        walk(n.children, style, { list: t === "list" ? "ul" : "ol", n: { i: 0 }, indent: ctx.indent + 1 });
        flush();
        continue;
      }
      if (t === "*") {
        flush();
        cur.kind = "li";
        cur.indent = ctx.indent;
        cur.bullet = ctx.list === "ol" ? `${++ctx.n!.i}.` : "•";
        walk(n.children, style, { ...ctx, kind: undefined });
        flush();
        continue;
      }
      if (t === "table" || t === "tr" || t === "td" || t === "th") {
        if (t === "tr") flush();
        walk(n.children, { ...style, bold: style.bold || t === "th" }, ctx);
        if (t === "td" || t === "th") cur.runs.push({ ...style, text: "   " });
        if (t === "tr") flush();
        continue;
      }
      const ns2 = { ...style };
      if (t === "b") ns2.bold = true;
      if (t === "i") ns2.italic = true;
      if (t === "u") ns2.underline = true;
      if (t === "strike") ns2.strike = true;
      if (t === "spoiler") ns2.spoiler = true;
      if (t === "url" || t === "img") ns2.link = true;
      if (t === "noparse") {
        cur.runs.push({ ...style, text: n.children.map((c) => (c.type === "text" ? c.text : "")).join("") });
        continue;
      }
      walk(n.children, ns2, ctx);
    }
  };
  walk(nodes, {}, { indent: 0 });
  flush();
  return blocks;
}

/** strips tags (for counters / plain previews) */
export function bbToPlain(src: string): string {
  return src
    .replace(/\[\/(h[1-3]|quote|code|list|olist|table|tr|hr)\]/gi, "\n") // block ends break the line
    .replace(/\[\/?[a-z0-9*]+(?:=[^\]]*)?\]/gi, "");
}
