"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, CopyButton, Field, NumberInput, PageHeader, Panel, Segmented, Select, Slider, TextArea, TextInput, Toggle } from "@/components/ui";
import { Dropzone } from "@/components/ui/dropzone";
import { BBToolbar, SteamBox } from "@/components/steam/steam-box";
import { BLANKS, DECOR_FRAMES, UNICODE_STYLES, decorate, steamLength } from "@/lib/text/unicode";
import { ABOUT_TEMPLATES, DEFAULT_FIELDS, INFOBOX_TEMPLATES, PALETTES, type Fields } from "@/lib/text/templates";
import { bbToPlain } from "@/lib/steam/bbcode";
import { LIMITS } from "@/lib/steam/specs";
import { useProfile } from "@/store/profile";
import { toast } from "@/store/toasts";
import { decodeFile } from "@/engine/decode";
import { downloadBlob } from "@/engine/zip";
import { cn } from "@/lib/cn";

/* ───────────────────────── local persistence ───────────────────────── */

export function usePersistent<T>(key: string, init: T): [T, (v: T | ((p: T) => T)) => void] {
  const [v, setV] = useState<T>(init);
  const loaded = useRef(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(`spe:text:${key}`);
      if (raw) setV({ ...(init as object), ...JSON.parse(raw) } as T);
    } catch {
      /* ignore */
    }
    loaded.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (loaded.current) localStorage.setItem(`spe:text:${key}`, JSON.stringify(v));
  }, [key, v]);
  return [v, setV];
}

function useBgUrl() {
  const bgKey = useProfile((p) => p.background);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!bgKey) return setUrl(null);
    import("@/lib/idb").then(({ blobUrl }) => blobUrl(bgKey).then(setUrl));
  }, [bgKey]);
  return url;
}

function Counter({ n, max, label = "chars" }: { n: number; max: number; label?: string }) {
  return (
    <span className={cn("font-hud text-[10px] tabular-nums", n > max ? "text-destructive" : n > max * 0.9 ? "text-warning" : "text-subtle")}>
      {n.toLocaleString()} / {max.toLocaleString()} {label}
    </span>
  );
}

/* ───────────────────────── nickname ───────────────────────── */

export function NameTool() {
  const [st, set] = usePersistent("name", { text: "your name", frame: "{}", hideRisky: false });
  const all = UNICODE_STYLES.filter((s) => !st.hideRisky || !s.risky).map((s) => ({ s, out: decorate(s.map(st.text), st.frame) }));
  return (
    <div>
      <PageHeader n="04.3" title="Nickname Fonts" prompt="click any style to copy" />
      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <Panel n="01" title="your name">
          <div className="space-y-3">
            <TextInput aria-label="nickname" value={st.text} onChange={(e) => set({ ...st, text: e.target.value })} autoFocus />
            <Field label="decoration">
              <div className="grid max-h-56 grid-cols-2 gap-1 overflow-auto pr-1">
                {DECOR_FRAMES.map((f) => (
                  <button key={f} onClick={() => set({ ...st, frame: f })} className={cn("truncate rounded border px-1.5 py-1 text-left text-[12px]", st.frame === f ? "border-signal bg-signal-faint" : "border-border text-muted-foreground hover:text-foreground")}>
                    {decorate("name", f)}
                  </button>
                ))}
              </div>
            </Field>
            <Toggle label="hide styles that may show as boxes" checked={st.hideRisky} onChange={(hideRisky) => set({ ...st, hideRisky })} />
            <div className="space-y-1 border-t border-border pt-3">
              <p className="text-[12px] text-muted-foreground">Invisible name</p>
              <div className="flex gap-2">
                <CopyButton text={BLANKS.hangulFiller} label="copy ㅤ (hangul filler)" size="xs" />
                <CopyButton text={BLANKS.braille} label="copy ⠀ (braille blank)" size="xs" />
              </div>
              <p className="text-[11px] text-subtle">Paste as your profile name. Steam trims normal spaces, but keeps these.</p>
            </div>
          </div>
        </Panel>
        <Panel n="02" title={`${all.length} styles`}>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {all.map(({ s, out }) => {
              const len = steamLength(out);
              return (
                <li key={s.id}>
                  <button
                    onClick={async () => {
                      await navigator.clipboard.writeText(out);
                      toast.success(`Copied ${s.id}`);
                    }}
                    className="group flex w-full items-center gap-2 rounded-md border border-border px-2.5 py-2 text-left hover:border-signal"
                  >
                    <span className="min-w-0 flex-1 truncate text-[15px]" style={{ fontFamily: "Arial, sans-serif" }}>
                      {out || " "}
                    </span>
                    <span className={cn("font-hud text-[10px]", len > LIMITS.nicknameChars ? "text-destructive" : "text-subtle")}>{len}/32</span>
                    {s.risky && <span title="may show as boxes on some systems" className="text-[10px] text-warning">!</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-[11px] text-subtle">Many fancy letters count as 2 characters toward Steam&apos;s 32-character limit; the counter shows the real count.</p>
        </Panel>
      </div>
    </div>
  );
}

/* ───────────────────────── info box ───────────────────────── */

export function InfoBoxTool() {
  const [st, set] = usePersistent("infobox", { title: "", body: "", palette: "red", fields: DEFAULT_FIELDS as Fields });
  const ref = useRef<HTMLTextAreaElement>(null);
  const bg = useBgUrl();
  const pal = PALETTES.find((p) => p.id === st.palette) ?? PALETTES[0];
  const n = st.body.length;
  const apply = (id: string) => {
    const t = INFOBOX_TEMPLATES.find((x) => x.id === id)!;
    set({ ...st, title: t.title(st.fields, pal), body: t.body(st.fields, pal) });
  };
  const toProfile = () => {
    const p = useProfile.getState();
    const ex = p.showcases.find((s) => s.kind === "infobox");
    if (ex) p.setShowcase(ex.id, { title: st.title, text: st.body });
    else p.addShowcase({ kind: "infobox", tier: 1, extraSlot: false, images: [], title: st.title, text: st.body });
    toast.success("Sent to Profile Preview");
  };
  return (
    <div>
      <PageHeader n="04.1" title="Custom Info Box" prompt="bbcode with a live steam preview">
        <Button size="sm" onClick={toProfile}>
          → profile preview
        </Button>
      </PageHeader>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4">
          <Panel n="01" title="edit" right={<Counter n={n} max={LIMITS.infoBoxChars} />}>
            <div className="space-y-2">
              <div className="flex gap-2">
                <TextInput aria-label="box title" className="flex-1" value={st.title} onChange={(e) => set({ ...st, title: e.target.value })} placeholder="box title" />
                <CopyButton text={st.title} label="copy title" />
              </div>
              <BBToolbar target={ref} onChange={(body) => set({ ...st, body })} />
              <TextArea aria-label="info box text (BBCode)" ref={ref} rows={12} value={st.body} onChange={(e) => set({ ...st, body: e.target.value })} className="font-mono text-[13px]" placeholder="[h1]Hello[/h1]" />
              <div className="flex justify-end gap-2">
                <CopyButton text={st.body} label="copy bbcode" />
              </div>
            </div>
          </Panel>
          <Panel n="02" title="steam preview">
            <SteamBox title={st.title || "Custom Info Box"} bbcode={st.body || "[i]empty[/i]"} bg={bg} />
            {!bg && <p className="mt-2 text-[11px] text-subtle">Set a background in Profile Preview to see the box over it.</p>}
          </Panel>
        </div>
        <div className="space-y-4">
          <Panel n="T" title="templates">
            <div className="space-y-3">
              <Field label="emoji palette (steam has no text colours)">
                <div className="flex flex-wrap gap-1">
                  {PALETTES.map((p) => (
                    <button key={p.id} title={p.label} onClick={() => set({ ...st, palette: p.id })} className={cn("rounded border px-1.5 py-0.5 text-[14px]", st.palette === p.id ? "border-signal" : "border-border")}>
                      {p.block}
                    </button>
                  ))}
                </div>
              </Field>
              <div className="grid grid-cols-2 gap-1">
                {INFOBOX_TEMPLATES.map((t) => (
                  <button key={t.id} onClick={() => apply(t.id)} className="rounded border border-border px-2 py-1.5 text-left text-[12px] text-muted-foreground hover:border-signal hover:text-foreground">
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </Panel>
          <FieldsPanel fields={st.fields} onChange={(fields) => set({ ...st, fields })} />
        </div>
      </div>
    </div>
  );
}

function FieldsPanel({ fields, onChange }: { fields: Fields; onChange: (f: Fields) => void }) {
  return (
    <Panel n="F" title="template fields" collapsible defaultOpen={false}>
      <div className="space-y-2">
        {(Object.keys(fields) as (keyof Fields)[]).map((k) => (
          <Field key={k} label={k}>
            <TextInput value={fields[k]} onChange={(e) => onChange({ ...fields, [k]: e.target.value })} />
          </Field>
        ))}
        <p className="text-[11px] text-subtle">Pick a template again to apply new values.</p>
      </div>
    </Panel>
  );
}

/* ───────────────────────── about me ───────────────────────── */

export function AboutTool() {
  const [st, set] = usePersistent("about", { body: "", palette: "blue", fields: DEFAULT_FIELDS as Fields });
  const ref = useRef<HTMLTextAreaElement>(null);
  const pal = PALETTES.find((p) => p.id === st.palette) ?? PALETTES[0];
  return (
    <div>
      <PageHeader n="04.4" title="About Me" prompt="profile summary templates">
        <Button size="sm" onClick={() => (useProfile.getState().set({ summary: st.body }), toast.success("Summary sent to Profile Preview"))}>
          → profile preview
        </Button>
      </PageHeader>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4">
          <Panel n="01" title="summary">
            <div className="space-y-2">
              <BBToolbar target={ref} onChange={(body) => set({ ...st, body })} />
              <TextArea aria-label="about me text (BBCode)" ref={ref} rows={8} value={st.body} onChange={(e) => set({ ...st, body: e.target.value })} className="font-mono text-[13px]" />
              <div className="flex justify-end">
                <CopyButton text={st.body} label="copy" />
              </div>
            </div>
          </Panel>
          <Panel n="02" title="preview">
            <SteamBox bbcode={st.body || "[i]No information given.[/i]"} width={440} />
          </Panel>
        </div>
        <div className="space-y-4">
          <Panel n="T" title="templates">
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1">
                {PALETTES.map((p) => (
                  <button key={p.id} onClick={() => set({ ...st, palette: p.id })} className={cn("rounded border px-1.5 py-0.5 text-[14px]", st.palette === p.id ? "border-signal" : "border-border")}>
                    {p.block}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1">
                {ABOUT_TEMPLATES.map((t) => (
                  <button key={t.id} onClick={() => set({ ...st, body: t.body(st.fields, pal) })} className="rounded border border-border px-2 py-1.5 text-left text-[12px] text-muted-foreground hover:border-signal hover:text-foreground">
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </Panel>
          <FieldsPanel fields={st.fields} onChange={(fields) => set({ ...st, fields })} />
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── center text ───────────────────────── */

const PAD_CHARS: { value: string; label: string }[] = [
  { value: "⠀", label: "braille blank ⠀" },
  { value: "　", label: "ideographic space" },
  { value: " ", label: "em space" },
  { value: " ", label: "en space" },
];

let mctx: CanvasRenderingContext2D | null = null;
function measure(s: string, font: string) {
  if (!mctx) mctx = document.createElement("canvas").getContext("2d")!;
  mctx.font = font;
  return mctx.measureText(s).width;
}

/** pads each line with blank characters so it sits centred in `width` px */
export function centerLines(text: string, width: number, font: string, big: string): string {
  const thin = " "; // fine adjustment
  const wb = measure(big, font), wt = measure(thin, font);
  return text
    .split("\n")
    .map((line) => {
      const w = measure(line, font);
      let gap = (width - w) / 2;
      if (gap <= 0) return line;
      const nb = Math.floor(gap / wb);
      gap -= nb * wb;
      const nt = wt > 0 ? Math.round(gap / wt) : 0;
      return big.repeat(nb) + thin.repeat(nt) + line;
    })
    .join("\n");
}

export function CenterTool() {
  const [st, set] = usePersistent("center", { text: "welcome to my profile\n★ ★ ★", target: "infobox", custom: 632, pad: "⠀", size: 13 });
  const width = st.target === "infobox" ? 632 : st.target === "summary" ? 420 : st.target === "title" ? 612 : st.custom;
  const font = `${st.size}px "Motiva Sans", Arial, sans-serif`;
  const [out, setOut] = useState("");
  useEffect(() => setOut(centerLines(st.text, width, font, st.pad)), [st.text, width, font, st.pad]);
  return (
    <div>
      <PageHeader n="04.2" title="Center Text" prompt="padding that steam won't trim" />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <Panel n="01" title="text">
            <TextArea aria-label="text to center" rows={5} value={st.text} onChange={(e) => set({ ...st, text: e.target.value })} />
          </Panel>
          <Panel n="02" title="centred" right={<CopyButton text={out} label="copy" size="xs" />}>
            <SteamBox title={st.target === "title" ? out.split("\n")[0] : undefined} bbcode={st.target === "title" ? "" : out} width={width + 20} />
          </Panel>
        </div>
        <Panel n="S" title="settings">
          <div className="space-y-3">
            <Field label="where it goes">
              <Segmented size="xs" value={st.target} onChange={(target) => set({ ...st, target })} options={[{ value: "infobox", label: "info box" }, { value: "summary", label: "summary" }, { value: "title", label: "showcase title" }, { value: "custom", label: "custom" }]} />
            </Field>
            {st.target === "custom" && (
              <Field label="width">
                <NumberInput value={st.custom} min={50} max={2000} suffix="px" onChange={(custom) => set({ ...st, custom })} />
              </Field>
            )}
            <Field label="padding character">
              <Select value={st.pad} onChange={(pad) => set({ ...st, pad })} options={PAD_CHARS} />
            </Field>
            <Slider label="font size" value={st.size} min={10} max={24} step={1} onChange={(size) => set({ ...st, size })} format={(v) => `${v}px`} />
            <p className="text-[11px] leading-relaxed text-subtle">Widths are measured with your browser&apos;s fallback for Steam&apos;s font (Motiva Sans → Arial), so results can be a few pixels off. Use H1/H2 sizes for headings.</p>
            <div className="space-y-1 border-t border-border pt-3">
              <p className="text-[12px] text-muted-foreground">Invisible showcase title</p>
              <CopyButton text={BLANKS.braille} label="copy blank title ⠀" size="xs" />
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

/* ───────────────────────── text art ───────────────────────── */

type ArtMode = "braille" | "ascii" | "blocks";
const RAMP = " .:-=+*#%@";
const BLOCKS = " ░▒▓█";

function toArt(img: ImageData, mode: ArtMode, threshold: number, invert: boolean, dither: boolean): string {
  const { width: W, height: H, data } = img;
  const lum = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const a = data[i * 4 + 3] / 255;
    let l = ((data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114) / 255) * a + (1 - a);
    if (invert) l = 1 - l;
    lum[i] = l;
  }
  if (mode === "braille") {
    if (dither) {
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const i = y * W + x, old = lum[i], nw = old < threshold ? 0 : 1, err = old - nw;
          lum[i] = nw;
          if (x + 1 < W) lum[i + 1] += (err * 7) / 16;
          if (y + 1 < H) {
            if (x > 0) lum[i + W - 1] += (err * 3) / 16;
            lum[i + W] += (err * 5) / 16;
            if (x + 1 < W) lum[i + W + 1] += err / 16;
          }
        }
    }
    const bits = [
      [0, 0, 0x01], [0, 1, 0x02], [0, 2, 0x04], [1, 0, 0x08], [1, 1, 0x10], [1, 2, 0x20], [0, 3, 0x40], [1, 3, 0x80],
    ];
    const lines: string[] = [];
    for (let y = 0; y < H; y += 4) {
      let line = "";
      for (let x = 0; x < W; x += 2) {
        let code = 0;
        for (const [dx, dy, b] of bits) {
          const px = x + dx, py = y + dy;
          if (px < W && py < H && lum[py * W + px] < threshold) code |= b;
        }
        // U+2800 (empty braille cell) is not whitespace, so blank areas keep their width in Steam
        line += String.fromCharCode(0x2800 + code);
      }
      lines.push(line);
    }
    return lines.join("\n");
  }
  const ramp = mode === "ascii" ? RAMP : BLOCKS;
  const lines: string[] = [];
  for (let y = 0; y < H; y++) {
    let line = "";
    for (let x = 0; x < W; x++) {
      const l = 1 - lum[y * W + x];
      line += ramp[Math.min(ramp.length - 1, Math.max(0, Math.floor(l * ramp.length)))];
    }
    lines.push(line);
  }
  return lines.join("\n");
}

export function ArtTool() {
  const [mode, setMode] = useState<ArtMode>("braille");
  const [cols, setCols] = useState(44);
  const [threshold, setThreshold] = useState(0.5);
  const [invert, setInvert] = useState(false);
  const [dither, setDither] = useState(true);
  const [bmp, setBmp] = useState<CanvasImageSource & { width: number; height: number } | null>(null);
  const [name, setName] = useState("art");
  const art = useMemo(() => {
    if (!bmp) return "";
    const charAspect = mode === "braille" ? 1 : 0.5;
    const pxW = mode === "braille" ? cols * 2 : cols;
    const pxH = Math.max(1, Math.round((bmp.height / bmp.width) * pxW * (mode === "braille" ? 1 : charAspect)));
    const c = document.createElement("canvas");
    c.width = pxW;
    c.height = pxH;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, pxW, pxH);
    ctx.drawImage(bmp, 0, 0, pxW, pxH);
    return toArt(ctx.getImageData(0, 0, pxW, pxH), mode, threshold, invert, dither);
  }, [bmp, mode, cols, threshold, invert, dither]);

  return (
    <div>
      <PageHeader n="04.5" title="Text Art" prompt="pictures made of characters" />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <Dropzone
            compact={!!bmp}
            accept="image/*"
            onFiles={async ([f]) => {
              const src = await decodeFile(f);
              const fr = await src.getFrame(0);
              const c = document.createElement("canvas");
              c.width = src.width;
              c.height = src.height;
              c.getContext("2d")!.drawImage(fr, 0, 0);
              setBmp(c);
              setName(f.name.replace(/\.[^.]+$/, ""));
              src.dispose();
            }}
            label="drop an image (high contrast works best)"
          />
          {art && (
            <Panel n="01" title="steam preview" right={<span className="font-hud text-[10px] text-subtle">{art.length.toLocaleString()} chars</span>}>
              <SteamBox bbcode={`[noparse]${art}[/noparse]`} />
            </Panel>
          )}
        </div>
        <Panel n="S" title="settings">
          <div className="space-y-3">
            <Segmented value={mode} onChange={setMode} options={[{ value: "braille", label: "braille ⣿" }, { value: "ascii", label: "ascii #" }, { value: "blocks", label: "blocks ▓" }]} />
            <Slider label="width (characters)" value={cols} min={10} max={mode === "braille" ? 60 : 110} step={1} onChange={setCols} />
            <Slider label="threshold" value={threshold} min={0.05} max={0.95} onChange={setThreshold} />
            <Toggle label="invert" checked={invert} onChange={setInvert} />
            {mode === "braille" && <Toggle label="dither" checked={dither} onChange={setDither} />}
            <div className="flex gap-2">
              <CopyButton text={art} label="copy" />
              <Button size="sm" variant="ghost" disabled={!art} onClick={() => downloadBlob(new Blob([art], { type: "text/plain" }), `${name}_${mode}-art.txt`)}>
                ⤓ .txt
              </Button>
            </div>
            <p className="text-[11px] leading-relaxed text-subtle">Braille art keeps its shape best in Steam. Around 44 characters fills the info box width. Long art counts toward the box&apos;s character limit.</p>
          </div>
        </Panel>
      </div>
    </div>
  );
}

/* ───────────────────────── guide editor ───────────────────────── */

interface Section {
  id: string;
  title: string;
  body: string;
}

export function GuideEditorTool() {
  const [st, set] = usePersistent("guide", { title: "My Guide", sections: [{ id: "s1", title: "Introduction", body: "[h1]Welcome[/h1]\nWrite your guide here." }] as Section[], active: "s1" });
  const ref = useRef<HTMLTextAreaElement>(null);
  const sec = st.sections.find((s) => s.id === st.active) ?? st.sections[0];
  const upd = (p: Partial<Section>) => set({ ...st, sections: st.sections.map((s) => (s.id === sec.id ? { ...s, ...p } : s)) });
  const plain = st.sections.reduce((n, s) => n + bbToPlain(s.body).length, 0);
  return (
    <div>
      <PageHeader n="04.6" title="Guide Editor" prompt="write steam guides with a live preview">
        <Button
          size="sm"
          onClick={() => {
            const txt = st.sections.map((s, i) => `===== ${i + 1}. ${s.title} =====\n${s.body}`).join("\n\n");
            downloadBlob(new Blob([txt], { type: "text/plain" }), `${st.title.replace(/\W+/g, "-").toLowerCase()}_guide.txt`);
          }}
        >
          ⤓ .txt
        </Button>
      </PageHeader>
      <div className="grid gap-4 xl:grid-cols-[240px_minmax(0,1fr)_minmax(0,1fr)]">
        <Panel n="S" title="sections">
          <div className="space-y-2">
            <TextInput aria-label="guide title" value={st.title} onChange={(e) => set({ ...st, title: e.target.value })} />
            <ul className="space-y-1">
              {st.sections.map((s, i) => (
                <li key={s.id} className={cn("group flex items-center gap-1 rounded border px-2 py-1 text-[12px]", s.id === sec.id ? "border-signal bg-signal-faint" : "border-transparent hover:bg-muted")} onClick={() => set({ ...st, active: s.id })}>
                  <span className="font-hud text-[10px] text-signal">{i + 1}</span>
                  <button type="button" aria-pressed={s.id === sec.id} onClick={(e) => (e.stopPropagation(), set({ ...st, active: s.id }))} className="min-w-0 flex-1 truncate text-left">
                    {s.title}
                  </button>
                  {st.sections.length > 1 && (
                    <button aria-label={`delete section ${s.title}`} className="hidden min-h-6 min-w-6 text-subtle hover:text-destructive group-focus-within:block group-hover:block" onClick={(e) => (e.stopPropagation(), set({ ...st, sections: st.sections.filter((x) => x.id !== s.id), active: st.sections[0].id }))}>
                      ✕
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <Button
              size="xs"
              onClick={() => {
                const id = `s${Date.now().toString(36)}`;
                set({ ...st, sections: [...st.sections, { id, title: `Section ${st.sections.length + 1}`, body: "" }], active: id });
              }}
            >
              + section
            </Button>
            <p className="text-[10px] text-subtle">{plain.toLocaleString()} characters of text</p>
          </div>
        </Panel>
        <Panel n="E" title="edit" right={<CopyButton text={sec.body} size="xs" />}>
          <div className="space-y-2">
            <TextInput aria-label="section title" value={sec.title} onChange={(e) => upd({ title: e.target.value })} />
            <BBToolbar target={ref} onChange={(body) => upd({ body })} />
            <TextArea aria-label="section text (BBCode)" ref={ref} rows={20} value={sec.body} onChange={(e) => upd({ body: e.target.value })} className="font-mono text-[13px]" />
          </div>
        </Panel>
        <Panel n="P" title="preview">
          <SteamBox guide title={sec.title} bbcode={sec.body} width={560} className="p-2" />
        </Panel>
      </div>
    </div>
  );
}
