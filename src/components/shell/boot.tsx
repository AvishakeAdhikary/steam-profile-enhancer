"use client";
import { useEffect, useState } from "react";
import { useCaps } from "@/store/caps";
import { useSettings } from "@/store/settings";

/** Short, skippable boot log (once per session) that doubles as the capability report. */
export function BootSequence() {
  const caps = useCaps((s) => s.caps);
  const reduce = useSettings((s) => s.reduceMotion);
  const [show, setShow] = useState(false);
  const [n, setN] = useState(0);

  useEffect(() => {
    const seen = sessionStorage.getItem("spe:boot");
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!seen && !reduce && !prefersReduced) setShow(true);
    sessionStorage.setItem("spe:boot", "1");
  }, [reduce]);

  const lines = [
    "spe.run v1 · steam profile enhancer",
    `probing renderer ……… ${caps ? (caps.webgl2 ? "webgl2 ✓" : "webgl2 ✗") : "…"}`,
    `gpu ……… ${caps ? caps.gpuName.slice(0, 44) : "…"}`,
    `engine ……… ${caps ? `${caps.engine.toUpperCase()} (${caps.reason})` : "…"}`,
    `workers ……… ${caps ? caps.workers : "…"} · webcodecs ${caps?.webcodecs ? "✓" : "✗"}`,
    "mounting /showcases /design /profile /text /media",
    "ready. your files stay on this device.",
  ];

  useEffect(() => {
    if (!show) return;
    if (n >= lines.length) {
      const t = setTimeout(() => setShow(false), 450);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setN((x) => x + 1), 110);
    return () => clearTimeout(t);
  }, [show, n, lines.length]);

  useEffect(() => {
    if (!show) return;
    const skip = () => setShow(false);
    window.addEventListener("keydown", skip);
    window.addEventListener("pointerdown", skip);
    return () => {
      window.removeEventListener("keydown", skip);
      window.removeEventListener("pointerdown", skip);
    };
  }, [show]);

  if (!show) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background">
      <div className="w-[min(560px,90vw)] font-mono text-sm">
        {lines.slice(0, n).map((l, i) => (
          <p key={i} className="animate-boot-line py-0.5 text-muted-foreground">
            <span className="text-signal">{i === lines.length - 1 ? ">" : "$"}</span> {l}
          </p>
        ))}
        <p className="mt-4 font-hud text-[10px] uppercase tracking-widest text-subtle">
          press any key to skip<span className="ml-1 inline-block h-3 w-1.5 animate-caret bg-signal align-middle" />
        </p>
      </div>
    </div>
  );
}
