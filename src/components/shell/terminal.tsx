"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { TOOLS } from "@/lib/tools";
import { useSettings } from "@/store/settings";
import { useCaps } from "@/store/caps";
import { MEDIA } from "@/store/media";
import { fmtBytes } from "@/lib/cn";

type Line = { k: "in" | "out" | "err"; t: string };

/** `~` mini terminal: quick power commands without hunting through panels. */
export function Terminal({ onClose }: { onClose: () => void }) {
  const [lines, setLines] = useState<Line[]>([{ k: "out", t: "spe terminal — type `help`" }]);
  const [v, setV] = useState("");
  const [hist, setHist] = useState<string[]>([]);
  const [hi, setHi] = useState(-1);
  const router = useRouter();
  const set = useSettings((s) => s.set);
  const settings = useSettings();
  const caps = useCaps((s) => s.caps);
  const box = useRef<HTMLDivElement>(null);
  const inp = useRef<HTMLInputElement>(null);
  // block bodies on purpose: newer browsers return a Promise from scrollTo/focus, and React
  // treats whatever an effect returns as its cleanup function
  useEffect(() => {
    inp.current?.focus();
  }, []);
  useEffect(() => {
    const b = box.current;
    if (b) b.scrollTop = b.scrollHeight;
  }, [lines]);

  const out = (t: string, k: Line["k"] = "out") => setLines((l) => [...l, { k, t }]);
  const run = (raw: string) => {
    const [cmd, ...args] = raw.trim().split(/\s+/);
    setLines((l) => [...l, { k: "in", t: raw }]);
    switch ((cmd || "").toLowerCase()) {
      case "":
        return;
      case "help":
        out("commands: tools · open <tool> · engine <auto|gpu|cpu> · theme <signal|phosphor> · budget <mb> · dither <none|bayer|fs> · hexfix <on|off> · gaps <on|off> · media · caps · clear · sudo enhance · exit");
        return;
      case "tools":
        out(TOOLS.map((t) => t.id).join("  "));
        return;
      case "open": {
        const t = TOOLS.find((x) => x.id === args[0] || x.short.toLowerCase() === args.join(" ").toLowerCase());
        if (!t) return out(`no tool '${args[0] ?? ""}'`, "err");
        router.push(t.href);
        onClose();
        return;
      }
      case "engine":
        if (!["auto", "gpu", "cpu"].includes(args[0])) return out("usage: engine auto|gpu|cpu", "err");
        set({ engine: args[0] as "auto" | "gpu" | "cpu" });
        return out(`engine → ${args[0]}`);
      case "theme":
        if (!["signal", "phosphor"].includes(args[0])) return out("usage: theme signal|phosphor", "err");
        set({ theme: args[0] as "signal" | "phosphor" });
        return out(`theme → ${args[0]}`);
      case "budget":
      case "fit": {
        const mb = parseFloat(args[0]);
        if (!(mb > 0.1 && mb <= 50)) return out("usage: budget 4.95", "err");
        set({ budgetMB: mb });
        return out(`default budget → ${mb} MB`);
      }
      case "dither":
        if (!["none", "bayer", "fs"].includes(args[0])) return out("usage: dither none|bayer|fs", "err");
        set({ dither: args[0] as "none" | "bayer" | "fs" });
        return out(`dither → ${args[0]}`);
      case "hexfix":
        set({ hexFix: args[0] !== "off" });
        return out(`hex fix → ${args[0] !== "off" ? "on" : "off"}`);
      case "gaps":
        set({ gapAware: args[0] !== "off" });
        return out(`gap-aware slicing → ${args[0] !== "off" ? "on" : "off"}`);
      case "media":
        if (!MEDIA.size) return out("no media loaded");
        MEDIA.forEach((m) => out(`${m.id}  ${m.name}  ${m.width}×${m.height}  ${m.kind}  ${fmtBytes(m.bytes)}`));
        return;
      case "caps":
        return out(JSON.stringify(caps, null, 0));
      case "settings":
        return out(JSON.stringify({ ...settings, set: undefined }));
      case "clear":
        setLines([]);
        return;
      case "sudo":
        return out(args.join(" ") === "enhance" ? "▓▓▓▓▓▓▓▓▓▓ 100% — profile enhanced. (you still have to upload it though)" : "permission denied: nice try");
      case "exit":
      case "quit":
        onClose();
        return;
      default:
        out(`command not found: ${cmd}`, "err");
    }
  };

  return (
    <div className="fixed inset-x-0 bottom-8 z-50 mx-auto w-[min(900px,calc(100vw-1rem))] rounded-t-lg border border-border-strong bg-popover/95 shadow-2xl backdrop-blur [animation:toast-in_.15s_ease-out]">
      <header className="flex items-center gap-2 border-b border-border px-3 py-1.5 font-hud text-[10px] uppercase tracking-widest text-subtle">
        guest@spe:~
        <button className="ml-auto hover:text-foreground" onClick={onClose}>
          close ✕
        </button>
      </header>
      <div ref={box} className="h-56 overflow-auto px-3 py-2 font-mono text-xs leading-relaxed" onClick={() => inp.current?.focus()}>
        {lines.map((l, i) => (
          <p key={i} className={l.k === "err" ? "text-destructive" : l.k === "in" ? "text-foreground" : "text-muted-foreground"}>
            {l.k === "in" && <span className="text-signal">$ </span>}
            {l.t}
          </p>
        ))}
        <div className="flex items-center">
          <span className="text-signal">$&nbsp;</span>
          <input
            ref={inp}
            value={v}
            onChange={(e) => setV(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                run(v);
                if (v.trim()) setHist((h) => [v, ...h].slice(0, 50));
                setHi(-1);
                setV("");
              } else if (e.key === "ArrowUp") {
                const n = Math.min(hist.length - 1, hi + 1);
                setHi(n);
                setV(hist[n] ?? "");
              } else if (e.key === "ArrowDown") {
                const n = Math.max(-1, hi - 1);
                setHi(n);
                setV(n < 0 ? "" : hist[n]);
              } else if (e.key === "Escape") onClose();
              e.stopPropagation();
            }}
            className="flex-1 bg-transparent outline-none"
            spellCheck={false}
            aria-label="terminal input"
          />
        </div>
      </div>
    </div>
  );
}
