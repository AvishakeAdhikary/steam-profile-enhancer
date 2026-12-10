"use client";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { cn, fmtMs } from "@/lib/cn";

/** Keeps a [start, end] pair inside [min, max] with at least `minGap` between them. `moved` says which end the user changed. */
export function clampRange(start: number, end: number, min: number, max: number, minGap: number, moved: "start" | "end" | "both"): [number, number] {
  const gap = Math.min(Math.max(0, minGap), max - min);
  if (moved === "both") {
    const len = Math.max(gap, Math.min(end - start, max - min));
    const s = Math.min(Math.max(min, start), max - len);
    return [s, s + len];
  }
  let s = Math.min(Math.max(min, start), max);
  let e = Math.min(Math.max(min, end), max);
  if (moved === "start") {
    s = Math.min(s, e - gap);
    if (s < min) {
      s = min;
      e = Math.max(e, min + gap);
    }
  } else {
    e = Math.max(e, s + gap);
    if (e > max) {
      e = max;
      s = Math.min(s, max - gap);
    }
  }
  return [s, e];
}

type Drag = { which: "start" | "end" | "both"; x0: number; a0: number; b0: number };

/**
 * Two-handle range slider. Drag either handle, drag the shaded middle to move both,
 * or click the track to move the nearest handle. Arrow keys nudge (Shift = ×10), Home/End jump.
 */
export function RangeSlider({
  start,
  end,
  min = 0,
  max,
  step = 10,
  minGap = 100,
  onChange,
  format = fmtMs,
  playhead,
  labels = ["start", "end"],
  className,
}: {
  start: number;
  end: number;
  min?: number;
  max: number;
  step?: number;
  minGap?: number;
  onChange: (start: number, end: number) => void;
  format?: (v: number) => string;
  /** optional marker, e.g. the current preview time */
  playhead?: number | null;
  labels?: [string, string];
  className?: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const span = Math.max(1e-9, max - min);
  const pct = (v: number) => ((Math.min(max, Math.max(min, v)) - min) / span) * 100;
  const snap = (v: number) => Math.round(v / step) * step;
  const valueAt = (clientX: number) => {
    const r = track.current!.getBoundingClientRect();
    return min + (Math.min(Math.max(0, clientX - r.left), r.width) / Math.max(1, r.width)) * span;
  };
  const commit = (s: number, e: number, moved: Drag["which"]) => {
    const [a, b] = clampRange(snap(s), snap(e), min, max, minGap, moved);
    if (a !== start || b !== end) onChange(a, b);
  };

  const down = (which: Drag["which"]) => (ev: PointerEvent<HTMLElement>) => {
    ev.preventDefault();
    ev.stopPropagation();
    (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
    (ev.currentTarget as HTMLElement).focus();
    drag.current = { which, x0: ev.clientX, a0: start, b0: end };
  };
  const move = (ev: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    if (d.which === "both") {
      const r = track.current!.getBoundingClientRect();
      const dv = ((ev.clientX - d.x0) / Math.max(1, r.width)) * span;
      commit(d.a0 + dv, d.b0 + dv, "both");
    } else if (d.which === "start") commit(valueAt(ev.clientX), end, "start");
    else commit(start, valueAt(ev.clientX), "end");
  };
  const up = () => {
    drag.current = null;
  };
  const trackDown = (ev: PointerEvent<HTMLDivElement>) => {
    const v = valueAt(ev.clientX);
    const which = Math.abs(v - start) <= Math.abs(v - end) ? "start" : "end";
    if (which === "start") commit(v, end, "start");
    else commit(start, v, "end");
    const handle = track.current?.querySelector<HTMLElement>(`[data-handle="${which}"]`);
    handle?.setPointerCapture(ev.pointerId);
    handle?.focus();
    drag.current = { which, x0: ev.clientX, a0: start, b0: end };
  };
  const key = (which: "start" | "end") => (ev: KeyboardEvent<HTMLElement>) => {
    const big = ev.shiftKey ? step * 10 : step;
    const cur = which === "start" ? start : end;
    let v: number | null = null;
    if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") v = cur - big;
    else if (ev.key === "ArrowRight" || ev.key === "ArrowUp") v = cur + big;
    else if (ev.key === "PageDown") v = cur - step * 50;
    else if (ev.key === "PageUp") v = cur + step * 50;
    else if (ev.key === "Home") v = which === "start" ? min : start + minGap;
    else if (ev.key === "End") v = which === "start" ? end - minGap : max;
    if (v === null) return;
    ev.preventDefault();
    if (which === "start") commit(v, end, "start");
    else commit(start, v, "end");
  };

  const handle = (which: "start" | "end") => {
    const v = which === "start" ? start : end;
    return (
      <span
        data-handle={which}
        role="slider"
        tabIndex={0}
        aria-label={which === "start" ? labels[0] : labels[1]}
        aria-valuemin={which === "start" ? min : start + minGap}
        aria-valuemax={which === "start" ? end - minGap : max}
        aria-valuenow={Math.round(v)}
        aria-valuetext={format(v)}
        onPointerDown={down(which)}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key(which)}
        className="group absolute top-1/2 z-10 flex h-7 w-4 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize touch-none items-center justify-center rounded-sm border border-signal bg-signal-deep shadow outline-none focus-visible:ring-2 focus-visible:ring-signal-soft"
        style={{ left: `${pct(v)}%` }}
      >
        <span aria-hidden className="h-3 w-px bg-signal-pale" />
        <span aria-hidden className={cn("pointer-events-none absolute -top-5 whitespace-nowrap rounded bg-popover px-1 font-hud text-[9px] tabular-nums text-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100", which === "start" ? "left-0" : "right-0")}>
          {format(v)}
        </span>
      </span>
    );
  };

  return (
    <div className={cn("select-none px-2 pt-4", className)}>
      <div ref={track} className="relative h-7 cursor-pointer touch-none rounded bg-muted" onPointerDown={trackDown} onPointerMove={move} onPointerUp={up}>
        <div
          aria-hidden
          title="drag to move the whole selection"
          className="absolute inset-y-0 cursor-grab rounded-sm bg-signal-faint ring-1 ring-signal active:cursor-grabbing"
          style={{ left: `${pct(start)}%`, right: `${100 - pct(end)}%` }}
          onPointerDown={down("both")}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        />
        {playhead !== null && playhead !== undefined && <div aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-foreground/70" style={{ left: `${pct(playhead)}%` }} />}
        {handle("start")}
        {handle("end")}
      </div>
      <div className="mt-1 flex justify-between font-hud text-[9px] tabular-nums text-subtle" aria-hidden>
        <span>{format(min)}</span>
        <span>{format(max)}</span>
      </div>
    </div>
  );
}

/** Seconds field that only commits on blur or Enter, so typing "12.5" doesn't get clamped halfway through. */
export function SecondsInput({ label, valueMs, onCommit, validate }: { label: string; valueMs: number; onCommit: (ms: number) => void; validate: (ms: number) => string | null }) {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (valueMs / 1000).toFixed(2);
  const parsed = Number(shown.replace(",", "."));
  const err = text === null ? null : !Number.isFinite(parsed) || shown.trim() === "" ? "enter a number of seconds" : validate(Math.round(parsed * 1000));
  const done = () => {
    if (text !== null && !err) onCommit(Math.round(parsed * 1000));
    setText(null);
  };
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="font-hud text-[10px] uppercase tracking-wider text-subtle">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          inputMode="decimal"
          value={shown}
          aria-invalid={!!err}
          aria-describedby={err ? `${id}-err` : undefined}
          onChange={(e) => setText(e.target.value)}
          onBlur={done}
          onKeyDown={(e) => {
            if (e.key === "Enter") done();
            if (e.key === "Escape") setText(null);
          }}
          className={cn("h-8 w-full rounded-md border bg-background px-2 pr-6 text-sm tabular-nums outline-none focus:border-signal", err ? "border-destructive" : "border-border")}
        />
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-subtle">s</span>
      </div>
      {err && (
        <p id={`${id}-err`} role="alert" className="text-[11px] text-destructive">
          {err}
        </p>
      )}
    </div>
  );
}

/** Start/end trim for a clip: two-handle slider plus exact seconds fields, all validated the same way. */
export function TrimControl({
  start,
  end,
  duration,
  onChange,
  minGap = 100,
  playhead,
  speed = 1,
}: {
  start: number;
  end: number;
  duration: number;
  onChange: (start: number, end: number) => void;
  minGap?: number;
  playhead?: number | null;
  speed?: number;
}) {
  const gap = Math.min(minGap, duration);
  // keep stored values valid if the source changed under us
  const [s, e] = clampRange(start, end || duration, 0, duration, gap, "end");
  const fixed = useRef(false);
  useEffect(() => {
    if (fixed.current) return;
    if (s !== start || (end && e !== end)) {
      fixed.current = true;
      onChange(s, e);
    }
  }, [s, e, start, end, onChange]);
  const secs = (ms: number) => `${(ms / 1000).toFixed(2)} s`;
  return (
    <div className="space-y-2">
      <RangeSlider start={s} end={e} max={duration} minGap={gap} step={10} onChange={onChange} playhead={playhead} labels={["trim start", "trim end"]} />
      <div className="grid grid-cols-2 gap-2">
        <SecondsInput
          label="start"
          valueMs={s}
          validate={(v) => (v < 0 ? "can't start before 0" : v > e - gap ? `must be at least ${secs(gap)} before the end (${secs(e)})` : null)}
          onCommit={(v) => onChange(v, e)}
        />
        <SecondsInput
          label="end"
          valueMs={e}
          validate={(v) => (v > duration ? `the clip is only ${secs(duration)} long` : v < s + gap ? `must be at least ${secs(gap)} after the start (${secs(s)})` : null)}
          onCommit={(v) => onChange(s, v)}
        />
      </div>
      <p className="text-[11px] text-subtle">
        selection: {fmtMs(e - s)}
        {speed !== 1 ? ` → plays as ${fmtMs((e - s) / speed)} at ${speed.toFixed(2)}×` : ""} · of {fmtMs(duration)}
      </p>
    </div>
  );
}
