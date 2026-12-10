"use client";
import { createContext, forwardRef, isValidElement, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn, fmtBytes } from "@/lib/cn";

/* ───────────────────────── Button ───────────────────────── */
type BtnVariant = "primary" | "secondary" | "ghost" | "danger";
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: "xs" | "sm" | "md"; active?: boolean }>(
  function Button({ variant = "secondary", size = "md", active, className, ...p }, ref) {
    return (
      <button
        ref={ref}
        {...p}
        className={cn(
          "inline-flex items-center justify-center gap-2 rounded-md border font-mono font-semibold transition-[background,border-color,box-shadow,color] duration-150 disabled:opacity-40 disabled:pointer-events-none select-none whitespace-nowrap",
          size === "xs" && "h-7 px-2 text-[11px]",
          size === "sm" && "h-8 px-3 text-xs",
          size === "md" && "h-10 px-4 text-sm",
          variant === "primary" && "border-signal-solid bg-signal-solid text-on-signal hover:brightness-110 glow",
          variant === "secondary" && "border-border bg-elevated text-foreground hover:border-border-strong hover:bg-muted",
          variant === "ghost" && "border-transparent bg-transparent text-muted-foreground hover:text-foreground hover:bg-muted",
          variant === "danger" && "border-destructive/50 bg-transparent text-destructive hover:bg-destructive/10",
          active && "border-signal bg-signal-faint text-signal-pale",
          className,
        )}
      />
    );
  },
);

/* ───────────────────────── Panel ───────────────────────── */
export function Panel({ n, title, children, className, right, collapsible, defaultOpen = true }: { n?: string; title: string; children: ReactNode; className?: string; right?: ReactNode; collapsible?: boolean; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={cn("rounded-lg border border-border bg-card backdrop-blur-sm", className)}>
      <header className={cn("flex items-center gap-2 border-b border-border px-3 py-2", !open && "border-b-0")}>
        {n && (
          <span className="font-hud text-[10px] text-signal" aria-hidden>
            {n}
          </span>
        )}
        <h2 className="font-hud text-[11px] uppercase tracking-widest text-muted-foreground">
          {collapsible ? (
            <button type="button" className="uppercase tracking-widest" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
              <span className="text-subtle" aria-hidden>
                {"// "}
              </span>
              {title}
            </button>
          ) : (
            <>
              <span className="text-subtle" aria-hidden>
                {"// "}
              </span>
              {title}
            </>
          )}
        </h2>
        <div className="ml-auto flex items-center gap-1">{right}</div>
        {collapsible && (
          <span className="text-subtle text-xs" aria-hidden>
            {open ? "−" : "+"}
          </span>
        )}
      </header>
      {open && <div className="p-3">{children}</div>}
    </section>
  );
}

/* ───────────────────────── Field / inputs ───────────────────────── */
/** A single form control can be wrapped in <label>; anything else (button groups, rows of
 * controls) becomes a labelled group, so buttons inside keep their own accessible names. */
function isSingleControl(children: ReactNode): boolean {
  if (!isValidElement(children)) return false;
  const t = children.type;
  return t === "input" || t === "textarea" || t === "select" || t === TextInput || t === TextArea || t === NumberInput || t === Select || t === ColorInput;
}

/** id of the enclosing grouped Field's label, so inputs inside it get an accessible name */
const FieldLabel = createContext<string | undefined>(undefined);

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  const id = useId();
  const head = (
    <span className="flex items-center justify-between font-hud text-[10px] uppercase tracking-wider text-subtle">
      <span id={id}>{label}</span>
      {hint && <span className="normal-case tracking-normal text-muted-foreground">{hint}</span>}
    </span>
  );
  if (isSingleControl(children))
    return (
      <label className={cn("block space-y-1", className)}>
        {head}
        {children}
      </label>
    );
  return (
    <div role="group" aria-labelledby={id} className={cn("block space-y-1", className)}>
      {head}
      <FieldLabel.Provider value={id}>{children}</FieldLabel.Provider>
    </div>
  );
}

const inputCls = "w-full rounded-md border border-input bg-background/60 px-2.5 py-1.5 text-sm text-foreground placeholder:text-subtle outline-none focus:border-signal focus:ring-1 focus:ring-ring";

/** aria-labelledby from a grouped Field, unless the control already has its own name */
function useFieldLabel(own?: string) {
  const ctx = useContext(FieldLabel);
  return own ? undefined : ctx;
}

export function TextInput(p: React.InputHTMLAttributes<HTMLInputElement> & { ref?: React.Ref<HTMLInputElement> }) {
  const lb = useFieldLabel(p["aria-label"]);
  return <input aria-labelledby={lb} {...p} className={cn(inputCls, p.className)} />;
}

export function TextArea(p: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: React.Ref<HTMLTextAreaElement> }) {
  const lb = useFieldLabel(p["aria-label"]);
  return <textarea aria-labelledby={lb} {...p} className={cn(inputCls, "min-h-24 font-mono leading-relaxed", p.className)} />;
}

export function NumberInput({ value, onChange, min, max, step = 1, className, suffix, label }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; className?: string; suffix?: string; label?: string }) {
  const lb = useFieldLabel(label);
  return (
    <div className={cn("relative", className)}>
      <input
        type="number"
        aria-label={label}
        aria-labelledby={lb}
        value={Number.isFinite(value) ? value : 0}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const v = parseFloat(e.target.value);
          if (!Number.isNaN(v)) onChange(v);
        }}
        className={cn(inputCls, suffix && "pr-8")}
      />
      {suffix && <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-subtle">{suffix}</span>}
    </div>
  );
}

export function Select<T extends string>({ value, onChange, options, className, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] | readonly { value: T; label: string }[]; className?: string; label?: string }) {
  const lb = useFieldLabel(label);
  return (
    <select aria-label={label} aria-labelledby={lb} value={value} onChange={(e) => onChange(e.target.value as T)} className={cn(inputCls, "appearance-none bg-[length:10px] pr-7", className)}>
      {options.map((o) => (
        <option key={o.value} value={o.value} className="bg-popover">
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Slider({ label, value, onChange, min = 0, max = 1, step = 0.01, format, className }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; format?: (v: number) => string; className?: string }) {
  const id = useId();
  return (
    <div className={cn("space-y-1", className)}>
      <div className="flex items-center justify-between font-hud text-[10px] uppercase tracking-wider text-subtle">
        <label htmlFor={id}>{label}</label>
        <button type="button" className="tabular-nums text-muted-foreground hover:text-foreground normal-case" title="double-click slider to reset" onClick={() => {}}>
          {format ? format(value) : Math.abs(step) >= 1 ? Math.round(value) : value.toFixed(2)}
        </button>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} className="w-full" />
    </div>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <div className="flex cursor-pointer select-none items-center justify-between gap-3 py-0.5 text-sm" title={hint} onClick={() => onChange(!checked)}>
      <span className="text-muted-foreground">{label}</span>
      <span
        role="switch"
        aria-checked={checked}
        aria-label={label}
        tabIndex={0}
        onKeyDown={(e) => (e.key === " " || e.key === "Enter") && (e.preventDefault(), onChange(!checked))}
        className={cn("relative h-5 w-9 shrink-0 rounded-full border transition-colors", checked ? "border-signal bg-signal-deep" : "border-border-strong bg-muted")}
      >
        <span className={cn("absolute top-0.5 h-3.5 w-3.5 rounded-full transition-all", checked ? "left-[18px] bg-signal-pale" : "left-0.5 bg-subtle")} />
      </span>
    </div>
  );
}

export function Segmented<T extends string | number>({ value, onChange, options, className, size = "sm", label }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; title?: string }[]; className?: string; size?: "xs" | "sm"; label?: string }) {
  return (
    <div role="group" aria-label={label} className={cn("inline-flex flex-wrap rounded-md border border-border bg-background/50 p-0.5", className)}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          title={o.title}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "min-h-6 min-w-6 rounded-[6px] font-mono transition-colors",
            size === "xs" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs",
            value === o.value ? "bg-signal-solid text-on-signal" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ColorInput({ value, onChange, label }: { value: string; onChange: (v: string) => void; label?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="relative h-7 w-7 overflow-hidden rounded-md border border-border-strong focus-within:ring-2 focus-within:ring-ring" style={{ background: value }}>
        <input type="color" aria-label={label ?? "colour"} value={value.length === 7 ? value : "#ffffff"} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </span>
      {label && (
        <span className="text-muted-foreground" aria-hidden>
          {label}
        </span>
      )}
      <input aria-label={`${label ?? "colour"} (hex)`} value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} className="w-20 rounded bg-transparent font-mono text-xs text-subtle outline-none focus:ring-1 focus:ring-ring" />
    </div>
  );
}

/* ───────────────────────── misc ───────────────────────── */
export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-border-strong bg-muted px-1.5 py-0.5 font-hud text-[10px] text-muted-foreground">{children}</kbd>;
}

export function Dot({ color = "var(--signal)", pulse }: { color?: string; pulse?: boolean }) {
  return <span className={cn("inline-block h-2 w-2 shrink-0 rounded-full", pulse && "animate-pulse-ring")} style={{ background: color }} />;
}

export function Prompt({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("font-mono text-sm text-signal", className)}>
      <span className="text-signal-soft">&gt;</span> {children}
    </p>
  );
}

export function PageHeader({ n, title, prompt, children }: { n: string; title: string; prompt: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div>
        <Prompt>{prompt}</Prompt>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight md:text-3xl">
          <span className="mr-3 font-hud text-sm align-middle text-signal">{n}</span>
          {title}
        </h1>
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export function SizeMeter({ bytes, budget, label }: { bytes: number; budget: number; label?: string }) {
  const r = bytes / budget;
  const color = r > 1 ? "var(--destructive)" : r > 0.9 ? "var(--warning)" : "var(--success)";
  return (
    <div className="space-y-1">
      <div className="flex justify-between font-hud text-[10px] uppercase tracking-wider text-subtle">
        <span>{label ?? "size"}</span>
        <span style={{ color }}>
          {fmtBytes(bytes)} / {fmtBytes(budget)}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full transition-[width]" style={{ width: `${Math.min(100, r * 100)}%`, background: color }} />
      </div>
    </div>
  );
}

export function Progress({ value, label, className }: { value: number; label?: string; className?: string }) {
  return (
    <div className={cn("space-y-1", className)}>
      {label && <div className="flex justify-between font-hud text-[10px] uppercase tracking-wider text-subtle"><span>{label}</span><span>{Math.round(value * 100)}%</span></div>}
      <div className="h-1 overflow-hidden rounded-full bg-muted">
        <div className="h-full bg-signal transition-[width]" style={{ width: `${Math.round(value * 100)}%` }} />
      </div>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border p-8 text-center">
      <p className="font-hud text-xs uppercase tracking-widest text-subtle">{"// "}{title}</p>
      {children && <div className="text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: ReactNode }[] }) {
  return (
    <div className="flex gap-1 border-b border-border" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn("-mb-px border-b-2 px-3 py-2 font-mono text-xs transition-colors", value === t.value ? "border-signal text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Dialog behaviour: moves focus inside on open, keeps Tab inside, closes on Escape and gives
 * focus back to whatever opened it.
 */
export function useDialog(ref: React.RefObject<HTMLElement | null>, open: boolean, onClose: () => void) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const first = el?.querySelector<HTMLElement>("[autofocus], input, textarea, select") ?? el?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? el)?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close.current();
      } else if (e.key === "Tab" && el) {
        const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null);
        if (!items.length) return;
        const a = items[0], b = items[items.length - 1];
        if (e.shiftKey && document.activeElement === a) (e.preventDefault(), b.focus());
        else if (!e.shiftKey && document.activeElement === b) (e.preventDefault(), a.focus());
      }
    };
    window.addEventListener("keydown", k, true);
    return () => {
      window.removeEventListener("keydown", k, true);
      prev?.focus?.();
    };
  }, [open, ref]);
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  useDialog(box, open, onClose);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 p-4 pt-[10vh] backdrop-blur-sm" onMouseDown={onClose}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        onMouseDown={(e) => e.stopPropagation()}
        className={cn("w-full rounded-lg border border-border-strong bg-popover shadow-2xl outline-none [animation:modal-in_.18s_ease-out]", wide ? "max-w-4xl" : "max-w-lg")}
      >
        <header className="flex items-center border-b border-border px-4 py-3">
          <h2 id={id} className="font-hud text-xs uppercase tracking-widest text-muted-foreground">
            <span aria-hidden>{"// "}</span>
            {title}
          </h2>
          <button onClick={onClose} className="ml-auto text-subtle hover:text-foreground" aria-label="close">
            ✕
          </button>
        </header>
        <div className="max-h-[70vh] overflow-auto p-4">{children}</div>
      </div>
    </div>
  );
}

export function CopyButton({ text, label = "copy", size = "sm" }: { text: string | (() => string); label?: string; size?: "xs" | "sm" | "md" }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      size={size}
      variant="secondary"
      onClick={async () => {
        await navigator.clipboard.writeText(typeof text === "function" ? text() : text);
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
    >
      {done ? "✓ copied" : label}
    </Button>
  );
}

/** Before/after comparison with a draggable divider. */
export function BeforeAfter({ before, after, className }: { before: string; after: string; className?: string }) {
  const [x, setX] = useState(0.5);
  const ref = useRef<HTMLDivElement>(null);
  const drag = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    setX(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
  };
  return (
    <div
      ref={ref}
      className={cn("checker relative select-none overflow-hidden rounded-md border border-border [cursor:var(--cur-slide)]", className)}
      onPointerDown={(e) => {
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        drag(e);
      }}
      onPointerMove={(e) => e.buttons && drag(e)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={after} alt="after" className="block w-full" draggable={false} />
      <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${(1 - x) * 100}% 0 0)` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={before} alt="before" className="block w-full" draggable={false} />
      </div>
      <div className="absolute inset-y-0 w-0.5 bg-signal" style={{ left: `${x * 100}%` }} />
      <span className="absolute left-2 top-2 rounded bg-black/70 px-1.5 font-hud text-[10px] text-muted-foreground">before</span>
      <span className="absolute right-2 top-2 rounded bg-black/70 px-1.5 font-hud text-[10px] text-muted-foreground">after</span>
    </div>
  );
}
