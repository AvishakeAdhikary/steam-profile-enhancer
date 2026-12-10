import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/cn";

/*
 * Small animated previews of what each tool does. Pure HTML + CSS (keyframes live in globals.css under
 * "home previews"), so they render on the server, cost no JavaScript and stop under reduced motion.
 * Sizes use container units (cqw) so a preview looks the same in a small card and in the hero.
 */

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const art = (n: string) => `url(${BASE}/home/${n}.webp)`;
const SYNTH = art("synth");
const d = (s: number): CSSProperties => ({ animationDelay: `${s}s` });

function Frame({ children, className, tone = "#0e1219" }: { children: ReactNode; className?: string; tone?: string }) {
  return (
    <div className={cn("demo relative aspect-video w-full overflow-hidden", className)} style={{ background: tone }} aria-hidden="true">
      {children}
    </div>
  );
}

function Chip({ children, className, style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <span className={cn("absolute z-10 whitespace-nowrap rounded-[0.8cqw] border border-white/15 bg-black/70 px-[1.6cqw] py-[0.5cqw] text-[3cqw] leading-none text-[#e5e5e5] backdrop-blur-sm", className)} style={style}>
      {children}
    </span>
  );
}

const Ok = () => <span className="text-[#56d57b]">✓</span>;

function Person({ className, fill = "#141018", rim }: { className?: string; fill?: string; rim?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} preserveAspectRatio="xMidYMax meet">
      <circle cx="50" cy="36" r="16" fill={fill} stroke={rim} strokeWidth={rim ? 1.5 : 0} />
      <path d="M16 100 C16 70 32 57 50 57 C68 57 84 70 84 100 Z" fill={fill} stroke={rim} strokeWidth={rim ? 1.5 : 0} />
    </svg>
  );
}

/** One picture shown through several cells as if cut from it (positions in % of a cols×rows grid). */
function Cells({ cols, rows, image = SYNTH, flash = true, className }: { cols: number; rows: number; image?: string; flash?: boolean; className?: string }) {
  return (
    <div className={cn("grid d-gap", className)} style={{ gridTemplateColumns: `repeat(${cols},1fr)`, gridTemplateRows: `repeat(${rows},1fr)` }}>
      {Array.from({ length: cols * rows }, (_, i) => {
        const c = i % cols, r = Math.floor(i / cols);
        return (
          <div
            key={i}
            className={cn("bg-no-repeat", flash && "d-flash")}
            style={{ backgroundImage: image, backgroundSize: `${cols * 100}% ${rows * 100}%`, backgroundPosition: `${cols > 1 ? (c / (cols - 1)) * 100 : 0}% ${rows > 1 ? (r / (rows - 1)) * 100 : 0}%`, ...d(1 + i * 0.18) }}
          />
        );
      })}
    </div>
  );
}

/** 506 + 100 pair cut from one picture. */
function Pair({ image = SYNTH, className, slide = true }: { image?: string; className?: string; slide?: boolean }) {
  return (
    <div className={cn("flex gap-[1.4cqw]", className)}>
      <div className="h-full bg-no-repeat" style={{ flex: 506, backgroundImage: image, backgroundSize: "119.8% auto", backgroundPosition: "0% 55%" }} />
      <div className={cn("h-full bg-no-repeat", slide && "d-slidein")} style={{ flex: 100, backgroundImage: image, backgroundSize: "606% auto", backgroundPosition: "100% 55%" }} />
    </div>
  );
}

function SteamBar({ children }: { children: ReactNode }) {
  return <div className="bg-[linear-gradient(90deg,#2b3b4fcc,#0000)] px-[1.6cqw] py-[0.8cqw] text-[2.6cqw] text-[#e5e5e5]">{children}</div>;
}

/* ───────────────────────── showcase makers ───────────────────────── */

const Workshop = () => (
  <Frame>
    <Cells cols={5} rows={3} className="absolute inset-x-[7%] top-[7%] bottom-[16%]" />
    <Chip className="bottom-[3%] left-[7%]">tier 3 · 15 parts</Chip>
    <Chip className="bottom-[3%] right-[7%]">4.8 MB <Ok /></Chip>
  </Frame>
);

const Artwork = () => (
  <Frame>
    <Pair className="absolute inset-x-[7%] top-[8%] bottom-[18%]" />
    <Chip className="bottom-[4%] left-[7%]">506 px</Chip>
    <Chip className="bottom-[4%] right-[7%] d-pop" style={d(1.2)}>+ 100 px</Chip>
  </Frame>
);

const Featured = () => (
  <Frame>
    <div className="absolute inset-y-[7%] left-1/2 w-[46%] -translate-x-1/2 overflow-hidden rounded-[0.6cqw] ring-1 ring-white/10">
      <div className="d-panv absolute inset-x-0 top-0 h-[260%] bg-no-repeat" style={{ backgroundImage: art("tall"), backgroundSize: "100% 100%" }} />
    </div>
    <Chip className="left-[4%] top-[8%]">630 px</Chip>
    <Chip className="bottom-[8%] right-[4%]">long mode ↕</Chip>
  </Frame>
);

const Screenshot = () => (
  <Frame>
    <div className="absolute inset-x-[8%] top-[6%] bottom-[6%] flex flex-col bg-black/30">
      <SteamBar>Screenshot Showcase</SteamBar>
      <Pair image={art("snowfall-chrome")} className="mx-[1.6cqw] mt-[1.4cqw] flex-1" />
      <div className="mx-[1.6cqw] my-[1.4cqw] grid h-[18%] grid-cols-4 gap-[1cqw]">
        {["sakura-petals", "retro-crt", "cyberpunk-glitch", "neon-night-workshop"].map((n, i) => (
          <div key={n} className="d-pop bg-cover bg-center" style={{ backgroundImage: art(n), ...d(0.6 + i * 0.25) }} />
        ))}
      </div>
    </div>
  </Frame>
);

const VideoShowcase = () => (
  <Frame>
    <div className="absolute inset-x-[7%] top-[8%] bottom-[18%] flex gap-[1.4cqw]">
      {[506, 100].map((f, i) => (
        <div key={f} className="relative h-full overflow-hidden" style={{ flex: f }}>
          {["sakura-petals", "neon-night-workshop", "cyberpunk-glitch"].map((n, k) => (
            <div key={n} className="d-frames absolute inset-0 bg-no-repeat" style={{ backgroundImage: art(n), backgroundSize: i ? "606% auto" : "119.8% auto", backgroundPosition: i ? "100% 50%" : "0% 50%", ...d(k * 1.6) }} />
          ))}
        </div>
      ))}
    </div>
    <div className="d-pulse absolute left-[38%] top-[38%] grid size-[11cqw] place-items-center rounded-full bg-black/55 text-[5cqw] text-white">▶</div>
    <Chip className="bottom-[4%] left-[7%]">frame-synced pair</Chip>
  </Frame>
);

const GuideCover = () => (
  <Frame tone="#151a22">
    <div className="absolute inset-[8%] flex gap-[3cqw] bg-black/30 p-[2.4cqw]">
      <div className="relative aspect-square h-full overflow-hidden bg-cover bg-center" style={{ backgroundImage: art("neon-night-workshop") }}>
        <span className="d-neon absolute inset-x-0 bottom-[10%] text-center text-[4cqw] font-extrabold tracking-wider text-white">GUIDE</span>
      </div>
      <div className="flex flex-1 flex-col gap-[1.6cqw] pt-[1cqw]">
        <span className="text-[3.6cqw] font-bold text-[#e5e5e5]">★ Ultimate Guide ★</span>
        <span className="text-[3.4cqw] tracking-[0.3em] text-[#fabb41]">
          {[0, 1, 2, 3, 4].map((i) => <span key={i} className="d-pop inline-block" style={d(0.5 + i * 0.3)}>★</span>)}
        </span>
        {[90, 75, 82, 55].map((w, i) => <span key={i} className="h-[1.6cqw] rounded-full bg-white/15" style={{ width: `${w}%` }} />)}
      </div>
    </div>
    <Chip className="bottom-[3%] right-[8%]">1.9 MB / 2 MB <Ok /></Chip>
  </Frame>
);

/* ───────────────────────── design ───────────────────────── */

function Particles({ n = 10, color = "#ffd6f5" }: { n?: number; color?: string }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="d-fall absolute top-0 size-[0.9cqw] rounded-full" style={{ left: `${(i * 37) % 100}%`, background: color, boxShadow: `0 0 1.2cqw ${color}`, ...d(-(i * 0.7) % 5), animationDuration: `${4 + (i % 4)}s` }} />
      ))}
    </>
  );
}

const Designer = () => (
  <Frame>
    <div className="absolute inset-y-[8%] left-[4%] flex w-[30%] flex-col gap-[1cqw]">
      {["T  neon text", "✦  fireflies", "◐  character", "▦  background"].map((l, i) => (
        <div key={l} className="d-layer truncate rounded-[0.6cqw] border border-white/10 bg-white/5 px-[1.4cqw] py-[1cqw] text-[2.6cqw] text-[#cfd6de]" style={d(i * 1.5)}>{l}</div>
      ))}
    </div>
    <div className="absolute inset-y-[8%] left-[37%] right-[4%] overflow-hidden rounded-[0.6cqw] bg-cover bg-center" style={{ backgroundImage: SYNTH }}>
      <Particles />
      <Person className="absolute bottom-0 left-[8%] h-[70%]" fill="#120a1e" rim="#ff7ad9" />
      <span className="d-neon absolute right-[6%] top-[14%] text-[7cqw] font-extrabold tracking-wider text-white">NEON</span>
    </div>
  </Frame>
);

/** "before → after" wipe: `after` is revealed over `before` from left to right. */
function Wipe({ before, after, label }: { before: ReactNode; after: ReactNode; label?: ReactNode }) {
  return (
    <>
      <div className="absolute inset-0">{before}</div>
      <div className="d-wipe absolute inset-0">{after}</div>
      <div className="d-wipebar absolute inset-y-0 w-[0.5cqw] bg-white shadow-[0_0_2cqw_white]" />
      {label}
    </>
  );
}

const CHECKER = { backgroundImage: "repeating-conic-gradient(#3a3a3a 0 25%, #262626 0 50%)", backgroundSize: "4cqw 4cqw" };

const Character = () => (
  <Frame>
    <Wipe
      before={<div className="absolute inset-0 bg-[#16c247]"><Person className="absolute bottom-0 left-1/2 h-[78%] -translate-x-1/2" fill="#2a1d14" /></div>}
      after={<div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: SYNTH }}><Person className="absolute bottom-0 left-1/2 h-[78%] -translate-x-1/2" fill="#2a1d14" rim="#ffb36b" /></div>}
      label={<Chip className="left-[4%] top-[6%]">green screen → any background</Chip>}
    />
  </Frame>
);

const RemoveBg = () => (
  <Frame>
    <Wipe
      before={<div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: art("snowfall-chrome") }}><Person className="absolute bottom-0 left-1/2 h-[80%] -translate-x-1/2" fill="#d98b6a" /></div>}
      after={<div className="absolute inset-0" style={CHECKER}><Person className="absolute bottom-0 left-1/2 h-[80%] -translate-x-1/2" fill="#d98b6a" rim="#fff" /></div>}
      label={<Chip className="left-[4%] top-[6%]">AI · on your device</Chip>}
    />
  </Frame>
);

const Background = () => (
  <Frame>
    <div className="absolute inset-0 bg-cover bg-center opacity-90" style={{ backgroundImage: SYNTH }} />
    <div className="absolute inset-y-0 left-[22%] w-[56%] bg-black/55" />
    {[[6, 30], [40, 26], [70, 28]].map(([y, h], i) => (
      <div key={i} className="d-flash absolute left-[27%] w-[46%] bg-cover outline-dashed outline-[0.3cqw] outline-offset-[0.6cqw] outline-white/70" style={{ top: `${y}%`, height: `${h * 0.88}%`, backgroundImage: SYNTH, backgroundSize: `${100 / 0.46}% ${100 / ((h * 0.88) / 100)}%`, backgroundPosition: `50% ${(y / (100 - h * 0.88)) * 100}%`, ...d(i * 0.8) }} />
    ))}
    <Chip className="bottom-[4%] right-[3%]">✂ lined up with the profile</Chip>
  </Frame>
);

const Depth = () => (
  <Frame>
    <div className="absolute inset-0 [perspective:60cqw]">
      <div className="d-tilt absolute inset-[6%] [transform-style:preserve-3d]">
        <div className="absolute inset-[-6%] bg-cover bg-center [transform:translateZ(-6cqw)_scale(1.1)]" style={{ backgroundImage: art("tall"), backgroundPosition: "50% 30%" }} />
        <svg className="absolute inset-x-[-6%] bottom-0 h-[55%] w-[112%] [transform:translateZ(2cqw)]" viewBox="0 0 100 50" preserveAspectRatio="none"><path d="M0 50 L0 30 L18 12 L30 26 L46 8 L62 28 L78 14 L100 32 L100 50Z" fill="#1d1844" /></svg>
        <Person className="absolute bottom-0 left-[30%] h-[70%] [transform:translateZ(8cqw)]" fill="#0b0a14" rim="#9ad8ff" />
      </div>
    </div>
    <div className="absolute bottom-[5%] right-[4%] h-[30%] w-[22%] overflow-hidden rounded-[0.6cqw] ring-1 ring-white/20" style={{ background: "linear-gradient(#111,#555)" }}>
      <Person className="absolute bottom-0 left-[25%] h-[75%]" fill="#eee" />
    </div>
    <Chip className="left-[4%] top-[6%]">depth → 3D</Chip>
  </Frame>
);

/* ───────────────────────── profile ───────────────────────── */

const Preview = () => (
  <Frame tone="#0b0d12">
    <div className="absolute inset-0 bg-cover bg-center opacity-40 blur-[0.4cqw]" style={{ backgroundImage: art("tall"), backgroundPosition: "50% 40%" }} />
    <div className="absolute inset-y-0 left-[12%] right-[12%] overflow-hidden bg-black/45">
      <div className="d-scroll absolute inset-x-0 top-0 flex flex-col gap-[1.6cqw] p-[2cqw]">
        <div className="flex items-center gap-[2cqw]">
          <div className="size-[9cqw] bg-cover ring-[0.3cqw] ring-[#7ac0ff]" style={{ backgroundImage: art("neon-night-workshop"), backgroundPosition: "50% 50%" }} />
          <div className="flex-1">
            <div className="text-[3.6cqw] text-white">your_name</div>
            <div className="text-[2.4cqw] text-[#8f98a0]">Online · Earth</div>
          </div>
          <div className="grid size-[6cqw] place-items-center rounded-full border-[0.35cqw] border-[#d95b5b] text-[2.6cqw] text-white">42</div>
        </div>
        <div className="bg-black/30"><SteamBar>Workshop Showcase</SteamBar><Cells cols={5} rows={2} flash={false} className="m-[1.4cqw] h-[18cqw]" /></div>
        <div className="bg-black/30"><SteamBar>Artwork Showcase</SteamBar><Pair image={art("sakura-petals")} slide={false} className="m-[1.4cqw] h-[16cqw]" /></div>
        <div className="bg-black/30"><SteamBar>Featured Artwork</SteamBar><div className="m-[1.4cqw] h-[16cqw] bg-cover bg-center" style={{ backgroundImage: art("cyberpunk-glitch") }} /></div>
      </div>
    </div>
  </Frame>
);

const Planner = () => (
  <Frame tone="#12151c">
    <div className="absolute left-[8%] top-1/2 grid size-[26cqw] -translate-y-1/2 place-items-center rounded-full border-[1cqw] border-[#c9a24a] shadow-[0_0_4cqw_#c9a24a55]">
      <span className="d-count text-[9cqw] font-extrabold text-white" />
    </div>
    <div className="absolute left-[42%] right-[6%] top-[18%] space-y-[2.2cqw] text-[2.8cqw] text-[#cfd6de]">
      <div>showcase slots</div>
      <div className="flex gap-[1cqw]">
        {Array.from({ length: 6 }, (_, i) => <span key={i} className="d-slot h-[5cqw] flex-1 rounded-[0.5cqw] border border-white/20" style={d(0.6 + i * 0.6)} />)}
      </div>
      <div className="flex justify-between"><span>xp to 60</span><span className="text-white">3,100</span></div>
      <div className="h-[1.6cqw] overflow-hidden rounded-full bg-white/10"><div className="d-grow h-full rounded-full bg-[#56d57b]" /></div>
      <div className="flex justify-between"><span>layout cost</span><span className="text-[#fabb41]">24,000 pts</span></div>
    </div>
  </Frame>
);

const Avatar = () => (
  <Frame>
    <div className="absolute left-[5%] top-1/2 aspect-video w-[55%] -translate-y-1/2 bg-[length:100%_100%]" style={{ backgroundImage: SYNTH }}>
      <div className="d-crop absolute aspect-square w-[30%] shadow-[0_0_0_100cqw_rgba(0,0,0,.55)] ring-[0.4cqw] ring-white" />
    </div>
    <div className="absolute right-[5%] top-1/2 flex -translate-y-1/2 items-end gap-[2cqw]">
      {[[24, "184"], [9, "64"], [5, "32"]].map(([w, l]) => (
        <div key={l} className="flex flex-col items-center gap-[0.8cqw]">
          <div className="d-cropbg" style={{ width: `${w}cqw`, height: `${w}cqw`, backgroundImage: SYNTH, backgroundSize: "333.3% 187.5%" }} />
          <span className="text-[2.2cqw] text-[#8f98a0]">{l}</span>
        </div>
      ))}
    </div>
  </Frame>
);

/* ───────────────────────── text ───────────────────────── */

const InfoBox = () => (
  <Frame tone="#10131a">
    <div className="absolute inset-y-[10%] left-[4%] w-[44%] space-y-[1.4cqw] font-mono text-[2.5cqw] text-[#9fb0c0]">
      {["[h1]WELCOME[/h1]", "[b]main:[/b] cs2", "[hr][/hr]", "[i]add me![/i]"].map((l, i) => (
        <div key={l} className="d-type overflow-hidden whitespace-nowrap" style={{ ...d(i * 0.9), ["--chars" as string]: l.length }}>{l}</div>
      ))}
    </div>
    <div className="absolute inset-y-[8%] right-[4%] w-[44%] bg-[#0b0e13] p-[2cqw] text-[2.8cqw] text-[#c4c4c4] ring-1 ring-white/10" style={{ fontFamily: "Arial, sans-serif" }}>
      <div className="d-pop text-[4.4cqw] text-[#5aa9d6]" style={d(0.6)}>WELCOME</div>
      <div className="d-pop mt-[1cqw]" style={d(1.5)}><b className="text-white">main:</b> cs2</div>
      <div className="d-pop my-[1.4cqw] h-px bg-white/30" style={d(2.4)} />
      <div className="d-pop italic" style={d(3.3)}>add me!</div>
    </div>
  </Frame>
);

const Center = () => (
  <Frame tone="#10131a">
    <div className="absolute inset-x-[10%] inset-y-[14%] flex flex-col justify-center gap-[2.6cqw] bg-black/35 px-[2cqw] text-[3.6cqw] text-[#e5e5e5] ring-1 ring-white/10">
      {[["GG  WP", 34], ["⋆ welcome ⋆", 25], ["no lowballs", 26]].map(([t, w], i) => (
        <div key={i} className="flex items-center whitespace-nowrap">
          <span className="d-pad overflow-hidden text-[#ff6568]" style={{ ["--w" as string]: `${w}%`, ...d(i * 0.4) }}>{"·".repeat(40)}</span>
          <span>{t}</span>
        </div>
      ))}
    </div>
    <span className="absolute inset-y-[14%] left-1/2 w-px border-l border-dashed border-white/25" />
  </Frame>
);

const NAMES = ["𝔂𝓸𝓾𝓻 𝓷𝓪𝓶𝓮", "꧁ʏᴏᴜʀ ɴᴀᴍᴇ꧂", "𝕪𝕠𝕦𝕣 𝕟𝕒𝕞𝕖", "【ｙｏｕｒ ｎａｍｅ】", "★彡 𝐲𝐨𝐮𝐫 𝐧𝐚𝐦𝐞 彡★"];
const Name = () => (
  <Frame tone="#10131a">
    <div className="absolute inset-x-[8%] top-[22%] h-[30%] border-b border-white/15">
      {NAMES.map((n, i) => (
        <span key={n} className={cn("d-cycle absolute inset-x-0 text-center text-[6.4cqw] text-white", i > 0 && "opacity-0")} style={d(i * 2)}>{n}</span>
      ))}
    </div>
    <div className="absolute inset-x-[8%] bottom-[16%] flex flex-wrap justify-center gap-[1.4cqw] text-[2.6cqw] text-[#9fb0c0]">
      {["script", "frame", "double", "wide", "bold"].map((s) => <span key={s} className="rounded-[0.6cqw] border border-white/15 px-[1.4cqw] py-[0.6cqw]">{s}</span>)}
    </div>
    <Chip className="right-[4%] top-[5%]">11 / 32</Chip>
  </Frame>
);

const About = () => (
  <Frame tone="#10131a">
    <div className="absolute inset-[8%] space-y-[1.6cqw] whitespace-nowrap text-[3cqw] text-[#cfd6de]">
      {["━━━ ✦ ABOUT ME ✦ ━━━", "▸ main ⟶ cs2 · elden ring", "▸ from ⟶ somewhere cosy", "▸ trade ⟶ open, no lowballs", "━━━━━━━━━━━━━━━━━━━"].map((l, i) => (
        <div key={i} className={cn("d-pop", (i === 0 || i === 4) && "text-[#fb2c36]")} style={d(i * 0.5)}>{l}</div>
      ))}
    </div>
  </Frame>
);

/** Braille-dot heart, computed once at build. */
const BRAILLE = (() => {
  const W = 30, H = 8; // braille cells
  const on = (px: number, py: number) => {
    const x = (px / (W * 2)) * 2.8 - 1.4, y = 1.3 - (py / (H * 4)) * 2.6;
    return Math.pow(x * x + y * y - 1, 3) - x * x * y * y * y <= 0;
  };
  const bits = [[0, 0, 0x1], [0, 1, 0x2], [0, 2, 0x4], [1, 0, 0x8], [1, 1, 0x10], [1, 2, 0x20], [0, 3, 0x40], [1, 3, 0x80]];
  const rows: string[] = [];
  for (let r = 0; r < H; r++) {
    let s = "";
    for (let c = 0; c < W; c++) s += String.fromCharCode(0x2800 + bits.reduce((m, [dx, dy, b]) => (on(c * 2 + dx, r * 4 + dy) ? m | b : m), 0));
    rows.push(s);
  }
  return rows.join("\n");
})();

const TextArt = () => (
  <Frame tone="#10131a">
    <pre className="d-shimmer absolute inset-0 m-0 grid place-items-center text-[3.6cqw] leading-[1.05]">{BRAILLE}</pre>
  </Frame>
);

const GuideEditor = () => (
  <Frame tone="#10131a">
    <div className="absolute inset-x-[4%] top-[6%] flex gap-[1cqw] text-[2.4cqw] text-[#cfd6de]">
      {["B", "I", "H1", "• list", "table", "spoiler"].map((b) => <span key={b} className="rounded-[0.5cqw] bg-white/10 px-[1.2cqw] py-[0.5cqw]">{b}</span>)}
    </div>
    <div className="absolute bottom-[8%] left-[4%] top-[22%] w-[44%] space-y-[1.2cqw] font-mono text-[2.4cqw] text-[#9fb0c0]">
      <div>[h1]Getting started[/h1]</div>
      <div>[list]</div>
      <div>[*] install the game</div>
      <div>[*] read this guide<span className="animate-caret text-white">▍</span></div>
      <div>[/list]</div>
    </div>
    <div className="absolute bottom-[8%] right-[4%] top-[22%] w-[44%] bg-[#0b0e13] p-[2cqw] text-[2.6cqw] text-[#c4c4c4] ring-1 ring-white/10" style={{ fontFamily: "Arial, sans-serif" }}>
      <div className="text-[4cqw] text-[#5aa9d6]">Getting started</div>
      <ul className="mt-[1cqw] list-disc pl-[3cqw]"><li>install the game</li><li>read this guide</li></ul>
    </div>
  </Frame>
);

const AchievementWord = () => (
  <Frame tone="#10131a">
    <div className="absolute inset-x-[5%] top-1/2 flex -translate-y-1/2 gap-[1.4cqw] [perspective:40cqw]">
      {"VICTORY".split("").map((ch, i) => (
        <div key={i} className="d-flip grid aspect-square flex-1 place-items-center rounded-[0.6cqw] text-[6cqw] font-black text-white ring-1 ring-white/15" style={{ background: `linear-gradient(135deg, hsl(${200 + i * 22} 60% 32%), hsl(${230 + i * 22} 55% 16%))`, ...d(i * 0.25) }}>
          {ch}
        </div>
      ))}
    </div>
    <Chip className="bottom-[8%] left-1/2 -translate-x-1/2">7 achievement slots</Chip>
  </Frame>
);

/* ───────────────────────── media ───────────────────────── */

const Convert = () => (
  <Frame>
    <div className="absolute left-[5%] top-1/2 w-[34%] -translate-y-1/2">
      <div className="aspect-video bg-cover bg-center ring-1 ring-white/20" style={{ backgroundImage: SYNTH }} />
      <div className="mt-[1cqw] text-center text-[2.6cqw] text-[#cfd6de]">clip.mov</div>
    </div>
    <div className="absolute left-[42%] top-1/2 -translate-y-1/2 text-[6cqw] text-white/40">→</div>
    <div className="absolute right-[5%] top-1/2 grid w-[40%] -translate-y-1/2 grid-cols-2 gap-[1.6cqw]">
      {["GIF", "MP4", "WEBP", "PNG", "WEBM", "APNG"].map((f, i) => (
        <span key={f} className="d-light rounded-[0.6cqw] border border-white/15 py-[1.4cqw] text-center text-[3cqw] font-bold text-[#cfd6de]" style={d(i * 0.5)}>{f}</span>
      ))}
    </div>
  </Frame>
);

const Optimizer = () => (
  <Frame tone="#12151c">
    <div className="absolute left-[6%] top-[14%] aspect-video w-[34%] bg-cover bg-center ring-1 ring-white/15" style={{ backgroundImage: SYNTH }} />
    <div className="absolute left-[46%] right-[6%] top-[16%] space-y-[2cqw] text-[2.8cqw] text-[#cfd6de]">
      <div className="relative h-[4cqw]">
        <span className="d-swapA absolute text-[4cqw] font-bold text-[#e62b34]">12.4 MB</span>
        <span className="d-swapB absolute text-[4cqw] font-bold text-[#56d57b] opacity-0">4.8 MB ✓</span>
      </div>
      <div className="h-[1.8cqw] overflow-hidden rounded-full bg-white/10"><div className="d-shrink h-full rounded-full" /></div>
      <div className="text-[2.4cqw] text-[#8f98a0]">budget 5 MB</div>
    </div>
    <div className="absolute inset-x-[6%] bottom-[10%] flex gap-[1.4cqw] text-[2.4cqw] text-[#9fb0c0]">
      {["colours 256→160", "fps 30→24", "dither ✓", "never bigger ✓"].map((t, i) => <span key={t} className="d-pop rounded-[0.5cqw] bg-white/5 px-[1.2cqw] py-[0.6cqw]" style={d(1 + i * 0.4)}>{t}</span>)}
    </div>
  </Frame>
);

const Loop = () => (
  <Frame>
    <div className="absolute inset-x-[5%] bottom-[16%] flex h-[34%] gap-[0.8cqw]">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex-1 bg-cover" style={{ backgroundImage: SYNTH, backgroundPosition: `${i * 20}% 50%`, filter: `hue-rotate(${i * 8}deg)` }} />
      ))}
      <span className="d-playhead absolute -top-[6%] bottom-[-6%] w-[0.5cqw] bg-white shadow-[0_0_1.5cqw_white]" />
    </div>
    <svg className="absolute inset-x-[5%] top-[10%] h-[34%] w-[90%]" viewBox="0 0 100 30" preserveAspectRatio="none">
      <path d="M95 28 C 95 2, 5 2, 5 28" fill="none" stroke="#fb2c36" strokeWidth="0.8" strokeDasharray="3 2" className="d-ants" vectorEffect="non-scaling-stroke" />
    </svg>
    <Chip className="left-1/2 top-[8%] -translate-x-1/2">loop match 98.6%</Chip>
  </Frame>
);

const HEX = ["47 49 46 38 39 61 7a 02", "5e 01 f7 00 00 21 ff 0b", "…  2c 00 00 00 00 7a 02", "5e 01 00 08 fe 00 00"];
const HexFix = () => (
  <Frame tone="#0c0f14">
    <div className="absolute inset-x-[8%] top-[12%] space-y-[1.2cqw] font-mono text-[3.4cqw] text-[#9fb0c0]">
      {HEX.map((row, i) => (
        <div key={i} className="flex gap-[2cqw]">
          <span className="text-[#8a97a5]">{(i * 8).toString(16).padStart(4, "0")}</span>
          <span>
            {row}
            {i === HEX.length - 1 && (
              <span className="relative ml-[1.2cqw] inline-block w-[4.6cqw]">
                <span className="d-swapA absolute left-0 rounded-[0.4cqw] bg-[#e62b34]/30 px-[0.4cqw] text-[#ff8a8f]">3B</span>
                <span className="d-swapB absolute left-0 rounded-[0.4cqw] bg-[#56d57b]/25 px-[0.4cqw] text-[#56d57b] opacity-0">21</span>
                &nbsp;
              </span>
            )}
          </span>
        </div>
      ))}
    </div>
    <Chip className="bottom-[8%] left-[8%]">GIF stays animated on Steam <Ok /></Chip>
  </Frame>
);

const Upscale = () => (
  <Frame>
    <div className="absolute inset-0 bg-[length:100%_100%]" style={{ backgroundImage: SYNTH }} />
    <div className="d-unwipe absolute inset-0 bg-[length:100%_100%] [image-rendering:pixelated]" style={{ backgroundImage: art("synth-tiny") }} />
    <div className="d-wipebar2 absolute inset-y-0 w-[0.5cqw] bg-white shadow-[0_0_2cqw_white]" />
    <Chip className="left-[4%] top-[6%]">160 px</Chip>
    <Chip className="right-[4%] top-[6%]">AI 4× · 640 px</Chip>
  </Frame>
);

/* ───────────────────────── library & help ───────────────────────── */

const Library = () => (
  <Frame tone="#12151c">
    {["sakura-petals", "neon-night-workshop", "snowfall-chrome"].map((n, i) => (
      <div key={n} className="d-fan absolute left-1/2 top-[14%] w-[38%] origin-bottom overflow-hidden rounded-[1cqw] bg-[#1b2029] ring-1 ring-white/15" style={{ ["--r" as string]: `${(i - 1) * 14}deg`, ["--x" as string]: `${(i - 1) * 34}%`, zIndex: i === 1 ? 2 : 1 }}>
        <div className="aspect-video bg-cover bg-center" style={{ backgroundImage: art(n) }} />
        <div className="px-[1.4cqw] py-[1cqw] text-[2.4cqw] text-[#cfd6de]">{["sakura.spe", "neon.spe", "winter.spe"][i]}</div>
      </div>
    ))}
  </Frame>
);

const KIT_FILES = ["01_workshop-A_row1_part1.gif", "02_workshop-A_row1_part2.gif", "03_workshop-A_row1_part3.gif", "04_workshop-A_row1_part4.gif", "05_workshop-A_row1_part5.gif", "01_artwork_main-506.gif", "02_artwork_side-100.gif", "01_featured_630.gif", "avatar_184.png", "info-box.txt"];
const Kit = () => (
  <Frame tone="#10131a">
    <div className="absolute inset-y-[8%] left-[5%] w-[58%] overflow-hidden [mask-image:linear-gradient(transparent,black_20%,black_80%,transparent)]">
      <div className="d-marquee space-y-[1.2cqw] font-mono text-[2.5cqw] text-[#9fb0c0]">
        {[...KIT_FILES, ...KIT_FILES].map((f, i) => <div key={i} className="truncate">{f}</div>)}
      </div>
    </div>
    <div className="d-pulse absolute right-[8%] top-1/2 grid w-[24%] -translate-y-1/2 place-items-center gap-[1cqw] rounded-[1cqw] border border-[#fb2c36]/60 bg-[#fb2c36]/10 py-[3cqw]">
      <span className="rounded-[0.6cqw] border-[0.4cqw] border-[#fb2c36] px-[1.6cqw] text-[5cqw] font-black leading-tight text-white">ZIP</span>
      <span className="text-[2.6cqw] text-[#e5e5e5]">steam-kit.zip</span>
    </div>
  </Frame>
);

const Backgrounds = () => (
  <Frame tone="#12151c">
    <div className="absolute inset-[6%] grid grid-cols-4 grid-rows-2 gap-[1.4cqw]">
      {["synth", "tall", "sakura-petals", "snowfall-chrome", "retro-crt", "cyberpunk-glitch", "neon-night-workshop", "synth"].map((n, i) => (
        <div key={i} className="d-flash bg-cover bg-center" style={{ backgroundImage: art(n), filter: i === 7 ? "hue-rotate(140deg)" : undefined, ...d(i * 0.7) }} />
      ))}
    </div>
  </Frame>
);

const Guide = () => (
  <Frame tone="#10131a">
    <ol className="absolute inset-[10%] space-y-[2.4cqw] text-[3cqw] text-[#cfd6de]">
      {["choose the workshop showcase", "upload 01 → 15 in order", "files under 5 MB, hex fixed", "refresh your profile"].map((s, i) => (
        <li key={s} className="flex items-center gap-[2cqw]">
          <span className="relative grid size-[4.4cqw] shrink-0 place-items-center rounded-[0.6cqw] border border-white/25 text-[2.4cqw] text-[#8f98a0]">
            {i + 1}
            <span className="d-check absolute inset-0 grid place-items-center rounded-[0.6cqw] bg-[#56d57b] text-[3cqw] font-bold text-black opacity-0" style={d(0.6 + i * 0.9)}>✓</span>
          </span>
          {s}
        </li>
      ))}
    </ol>
  </Frame>
);

const Gallery = () => (
  <Frame tone="#12151c">
    <div className="absolute inset-[5%] grid grid-cols-2 grid-rows-2 gap-[1.4cqw]">
      {["neon-night-workshop", "sakura-petals", "cyberpunk-glitch", "snowfall-chrome"].map((n, i) => (
        <div key={n} className="overflow-hidden">
          <div className="d-kenburns size-full bg-cover bg-center" style={{ backgroundImage: art(n), ...d(-i * 2) }} />
        </div>
      ))}
    </div>
  </Frame>
);

const Uploader = () => (
  <Frame tone="#10131a">
    <div className="absolute inset-x-[5%] top-[6%] flex items-center gap-[1.4cqw] rounded-[0.8cqw] bg-white/10 px-[1.6cqw] py-[1cqw] text-[2.4cqw] text-[#9fb0c0]">
      <span className="text-[#56d57b]">🔒</span> steamcommunity.com/sharedfiles/edititem
    </div>
    <div className="absolute inset-x-[5%] bottom-[6%] top-[24%] space-y-[1.4cqw]">
      {["01_row1_part1.gif", "02_row1_part2.gif", "03_row1_part3.gif", "04_row1_part4.gif", "05_row1_part5.gif"].map((f, i) => (
        <div key={f} className="flex items-center gap-[1.6cqw] text-[2.5cqw] text-[#cfd6de]">
          <span className="w-[34%] truncate font-mono">{f}</span>
          <span className="h-[1.4cqw] flex-1 overflow-hidden rounded-full bg-white/10"><span className="d-fill block h-full rounded-full bg-[#5aa9d6]" style={d(i * 1.1)} /></span>
          <span className="d-check w-[3cqw] text-[#56d57b] opacity-0" style={d(i * 1.1 + 1)}>✓</span>
        </div>
      ))}
    </div>
  </Frame>
);

const Connect = () => (
  <Frame tone="#10131a">
    <div className="absolute inset-x-[8%] top-[10%] flex items-center gap-[1.4cqw] rounded-[0.8cqw] border border-white/15 bg-black/40 px-[1.6cqw] py-[1.2cqw] font-mono text-[2.6cqw] text-[#cfd6de]">
      <span className="text-[#8a97a5]">steamcommunity.com/id/</span>
      <span className="d-type inline-block overflow-hidden whitespace-nowrap align-bottom" style={{ "--chars": 8 } as CSSProperties}>
        yourname
      </span>
      <span className="ml-auto rounded-[0.6cqw] bg-[#9f0712] px-[1.4cqw] py-[0.4cqw] text-[2.2cqw] text-white">import</span>
    </div>
    <div className="d-pop absolute inset-x-[8%] bottom-[10%] top-[34%] flex items-center gap-[3cqw] rounded-[1cqw] bg-gradient-to-r from-[#2a1d3f] to-[#13202e] p-[3cqw]" style={d(1.2)}>
      <span className="relative h-[16cqw] w-[16cqw] shrink-0 rounded-[0.6cqw] bg-gradient-to-br from-[#5aa9d6] to-[#2b3d55] ring-[0.5cqw] ring-[#e0b04c]" />
      <span className="space-y-[1.4cqw]">
        <span className="block text-[4cqw] font-semibold text-white">yourname</span>
        <span className="flex items-center gap-[1.2cqw] text-[2.6cqw] text-[#cfd6de]">
          Level <span className="grid h-[5cqw] w-[5cqw] place-items-center rounded-full border-[0.4cqw] border-[#e0b04c] text-[2.4cqw]">42</span>
        </span>
        <span className="block text-[2.4cqw] text-[#56d57b]">✓ avatar · frame · background</span>
      </span>
    </div>
  </Frame>
);

const Settings = () => (
  <Frame tone="#12151c">
    <div className="absolute inset-x-[10%] top-1/2 -translate-y-1/2 space-y-[3cqw] text-[3.2cqw] text-[#cfd6de]">
      {[["engine", "GPU", "CPU"], ["theme", "signal", "phosphor"]].map(([l, a, b], i) => (
        <div key={l} className="flex items-center justify-between">
          <span>{l}</span>
          <span className="relative flex w-[40%] rounded-full bg-white/10 p-[0.6cqw] text-center text-[2.6cqw]">
            <span className="d-toggle absolute inset-y-[0.6cqw] left-[0.6cqw] w-[calc(50%-0.6cqw)] rounded-full bg-[#9f0712]" style={d(i * 1.5)} />
            <span className="relative flex-1 text-white">{a}</span>
            <span className="relative flex-1 text-white">{b}</span>
          </span>
        </div>
      ))}
    </div>
  </Frame>
);

const DEMOS: Record<string, () => ReactNode> = {
  workshop: Workshop,
  artwork: Artwork,
  featured: Featured,
  screenshot: Screenshot,
  "video-showcase": VideoShowcase,
  "guide-cover": GuideCover,
  designer: Designer,
  character: Character,
  background: Background,
  "remove-bg": RemoveBg,
  depth: Depth,
  preview: Preview,
  planner: Planner,
  avatar: Avatar,
  "info-box": InfoBox,
  center: Center,
  name: Name,
  about: About,
  "text-art": TextArt,
  "guide-editor": GuideEditor,
  "achievement-word": AchievementWord,
  convert: Convert,
  optimizer: Optimizer,
  loop: Loop,
  hexfix: HexFix,
  upscale: Upscale,
  library: Library,
  kit: Kit,
  backgrounds: Backgrounds,
  guide: Guide,
  gallery: Gallery,
  uploader: Uploader,
  connect: Connect,
  settings: Settings,
};

export function ToolDemo({ id, className }: { id: string; className?: string }) {
  const Demo = DEMOS[id];
  if (!Demo) return null;
  return <div className={className}><Demo /></div>;
}

export const DEMO_IDS = Object.keys(DEMOS);

/* ───────────────────────── hero ───────────────────────── */

/** Large hero visual: a profile with a workshop showcase being cut, fitted and fixed. */
export function HeroDemo() {
  return (
    <div className="demo relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-border-strong bg-[#0b0d12] shadow-[0_0_80px_-20px_var(--signal-glow)]" aria-hidden="true">
      <div className="absolute inset-0 bg-cover bg-center opacity-50 blur-[0.3cqw]" style={{ backgroundImage: art("tall"), backgroundPosition: "50% 35%" }} />
      <div className="absolute inset-y-0 left-[7%] right-[7%] bg-black/50" />
      <div className="absolute inset-x-[10%] top-[5%] flex items-center gap-[2cqw]">
        <div className="size-[10cqw] bg-cover ring-[0.35cqw] ring-[#7ac0ff]" style={{ backgroundImage: art("neon-night-workshop") }} />
        <div className="flex-1">
          <div className="text-[3.8cqw] text-white">your_name</div>
          <div className="text-[2.4cqw] text-[#8f98a0]">Currently Online</div>
        </div>
        <div className="grid size-[7cqw] place-items-center rounded-full border-[0.4cqw] border-[#d95b5b] text-[3cqw] text-white">42</div>
      </div>
      <div className="absolute inset-x-[10%] top-[22%] bg-black/35">
        <SteamBar>Workshop Showcase</SteamBar>
        <Cells cols={5} rows={2} className="m-[1.6cqw] h-[30cqw]" />
      </div>
      <div className="absolute inset-x-[10%] top-[64%] bg-black/35">
        <SteamBar>Artwork Showcase</SteamBar>
        <Pair image={art("sakura-petals")} className="m-[1.6cqw] h-[16cqw]" />
      </div>
      <Chip className="d-float left-[3%] top-[30%] text-[2.6cqw]" style={d(0)}>10 parts · 4.8 MB <Ok /></Chip>
      <Chip className="d-float right-[3%] top-[50%] text-[2.6cqw]" style={d(1.3)}>hex fixed 0x21 <Ok /></Chip>
      <Chip className="d-float bottom-[3%] left-[30%] text-[2.6cqw]" style={d(2.6)}>⤓ steam-kit.zip · upload order</Chip>
    </div>
  );
}

/** Tiny looping strip used by the 3-step explainer. */
export function StepDemo({ step }: { step: 1 | 2 | 3 }) {
  if (step === 1)
    return (
      <Frame tone="#12151c">
        <div className="absolute inset-[10%] grid place-items-center rounded-[1.4cqw] border-[0.4cqw] border-dashed border-white/25">
          <div className="d-drop aspect-video w-[44%] bg-cover bg-center shadow-[0_2cqw_4cqw_#000a]" style={{ backgroundImage: SYNTH }} />
        </div>
        <Chip className="bottom-[4%] left-1/2 -translate-x-1/2">MP4 · GIF · PNG · MOV · WEBM · 30+</Chip>
      </Frame>
    );
  if (step === 2) return <Workshop />;
  return <Uploader />;
}
