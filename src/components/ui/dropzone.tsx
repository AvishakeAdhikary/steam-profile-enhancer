"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ACCEPT_ALL, SUPPORTED_LABEL } from "@/engine/sniff";
import { cn } from "@/lib/cn";
import { useSettings } from "@/store/settings";
import { toast } from "@/store/toasts";
import { proxiedFetch } from "@/lib/proxy";

/**
 * Drag & drop + click + Ctrl/⌘+V paste + optional URL import.
 * When `global` is set, files dropped anywhere on the window (and pastes) land here.
 */
export function Dropzone({
  onFiles,
  multiple = false,
  accept = ACCEPT_ALL,
  global = true,
  compact,
  children,
  className,
  label,
}: {
  onFiles: (files: File[]) => void;
  multiple?: boolean;
  accept?: string;
  global?: boolean;
  compact?: boolean;
  children?: ReactNode;
  className?: string;
  label?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [url, setUrl] = useState("");
  const proxy = useSettings((s) => s.proxyUrl);
  const take = useCallback(
    (list: FileList | File[] | null | undefined) => {
      const files = Array.from(list ?? []).filter((f) => f.size > 0);
      if (!files.length) return;
      onFiles(multiple ? files : files.slice(0, 1));
    },
    [onFiles, multiple],
  );

  useEffect(() => {
    if (!global) return;
    let depth = 0;
    const enter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes("Files")) return;
      depth++;
      setOver(true);
    };
    const leave = () => {
      depth = Math.max(0, depth - 1);
      if (!depth) setOver(false);
    };
    const overFn = (e: DragEvent) => e.dataTransfer?.types.includes("Files") && e.preventDefault();
    const drop = (e: DragEvent) => {
      if (!e.dataTransfer?.files.length) return;
      e.preventDefault();
      depth = 0;
      setOver(false);
      take(e.dataTransfer.files);
    };
    const paste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length) {
        e.preventDefault();
        take(files);
      }
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", overFn);
    window.addEventListener("drop", drop);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", overFn);
      window.removeEventListener("drop", drop);
      window.removeEventListener("paste", paste);
    };
  }, [global, take]);

  const fromUrl = async () => {
    if (!url.trim()) return;
    try {
      const res = await proxiedFetch(url.trim(), proxy);
      const blob = await res.blob();
      const name = decodeURIComponent(new URL(url).pathname.split("/").pop() || "download");
      take([new File([blob], name, { type: blob.type })]);
      setUrl("");
    } catch (e) {
      toast.error(`Could not fetch URL${proxy ? "" : " (that site blocks other websites; download the file and drop it here instead)"}: ${(e as Error).message}`);
    }
  };

  return (
    <>
      <div
        onClick={() => input.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
        role="button"
        tabIndex={0}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => !global && setOver(false)}
        onDrop={(e) => {
          if (global) return;
          e.preventDefault();
          setOver(false);
          take(e.dataTransfer.files);
        }}
        className={cn(
          "group relative flex cursor-[var(--cur-lock)] flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-center transition-colors",
          compact ? "p-3" : "p-8",
          over ? "border-signal bg-signal-faint" : "border-border-strong hover:border-signal/60 hover:bg-signal-faint/50",
          className,
        )}
      >
        {children ?? (
          <>
            <div className="font-mono text-sm">
              <span className="text-signal">&gt;</span> {label ?? (multiple ? "drop files" : "drop a file")} <span className="text-subtle">· click · paste</span>
            </div>
            {!compact && <p className="max-w-md font-hud text-[10px] leading-relaxed tracking-wide text-subtle">{SUPPORTED_LABEL}</p>}
          </>
        )}
        <input ref={input} type="file" hidden accept={accept} multiple={multiple} onChange={(e) => (take(e.target.files), (e.target.value = ""))} />
      </div>
      {!compact && (
        <div className="mt-2 flex gap-2" onClick={(e) => e.stopPropagation()}>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && fromUrl()}
            placeholder="…or paste a direct media URL"
            className="min-w-0 flex-1 rounded-md border border-input bg-background/60 px-2.5 py-1.5 text-xs outline-none focus:border-signal"
          />
          <button onClick={fromUrl} className="rounded-md border border-border px-3 text-xs text-muted-foreground hover:text-foreground">
            fetch
          </button>
        </div>
      )}
      {global && over && (
        <div className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="rounded-xl border-2 border-dashed border-signal px-10 py-8 font-mono text-lg text-signal-pale glow">&gt; release to import</div>
        </div>
      )}
    </>
  );
}
