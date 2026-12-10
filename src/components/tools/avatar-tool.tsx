"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FrameSource } from "@/engine/decode";
import { convertScene, defaultEdit, sceneForEdit, type SourceEdit } from "@/engine/media-ops";
import { Button, PageHeader, Panel, Progress, Segmented, Toggle } from "@/components/ui";
import { Dropzone } from "@/components/ui/dropzone";
import { useImport } from "@/components/studio/hooks";
import { CropEditor, EditControls, ResultCard, SourceInfo, type MediaResult } from "@/components/media/source-editor";
import { MEDIA } from "@/store/media";
import { useSettings } from "@/store/settings";
import { useProfile } from "@/store/profile";
import { toast } from "@/store/toasts";
import { downloadBlob, zipFiles } from "@/engine/zip";
import { putBlob } from "@/lib/idb";
import { isoDate, slugify } from "@/lib/steam/naming";
import { AVATAR, PROFILE, MB } from "@/lib/steam/specs";

const SITES: { id: string; label: string; size: number }[] = [
  { id: "steam", label: "Steam", size: 184 },
  { id: "steam-hd", label: "Steam (upload)", size: 512 },
  { id: "discord", label: "Discord", size: 512 },
  { id: "x", label: "X / Twitter", size: 400 },
  { id: "youtube", label: "YouTube", size: 800 },
  { id: "twitch", label: "Twitch", size: 256 },
  { id: "reddit", label: "Reddit", size: 256 },
  { id: "github", label: "GitHub", size: 460 },
  { id: "instagram", label: "Instagram", size: 320 },
];

function squareCrop(src: FrameSource): SourceEdit["crop"] {
  const s = Math.min(src.width, src.height);
  return { x: (src.width - s) / 2 / src.width, y: (src.height - s) / 2 / src.height, w: s / src.width, h: s / src.height };
}

/** live avatar thumbnails at Steam sizes with optional frame overlay */
function AvatarPreview({ src, crop, frame }: { src: FrameSource; crop: NonNullable<SourceEdit["crop"]>; frame: FrameSource | null }) {
  const refs = useRef<(HTMLCanvasElement | null)[]>([]);
  const sizes = [AVATAR.full, AVATAR.medium, AVATAR.small];
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const t = now - t0;
      const f = src.previewFrame(src.durationMs ? t % src.durationMs : 0);
      if (!f) return;
      const fr = frame?.previewFrame(frame.durationMs ? t % frame.durationMs : 0) ?? null;
      sizes.forEach((sz, i) => {
        const c = refs.current[i];
        if (!c) return;
        const pad = frame ? Math.round((sz * (PROFILE.avatar.frameScale - 1)) / 2) : 0;
        const W = sz + pad * 2;
        if (c.width !== W) c.width = c.height = W;
        const ctx = c.getContext("2d")!;
        ctx.clearRect(0, 0, W, W);
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(f, crop.x * src.width, crop.y * src.height, crop.w * src.width, crop.h * src.height, pad, pad, sz, sz);
        if (fr) ctx.drawImage(fr, 0, 0, W, W);
      });
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [src, crop, frame]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex flex-wrap items-end gap-6 rounded-lg p-4" style={{ background: "radial-gradient(circle at 30% 0%, #2a475e, #171a21)" }}>
      {sizes.map((s, i) => (
        <div key={s} className="flex flex-col items-center gap-1">
          <canvas ref={(el) => void (refs.current[i] = el)} style={{ width: frame ? s * PROFILE.avatar.frameScale : s, height: frame ? s * PROFILE.avatar.frameScale : s }} />
          <span className="font-hud text-[10px] text-[#8f98a0]">{s}px</span>
        </div>
      ))}
      <div className="ml-auto self-center text-[12px] text-[#c4c4c4]" style={{ fontFamily: "Arial" }}>
        <div className="text-[#57cbde]">● your_name</div>
        <div className="text-[#8f98a0]">Online</div>
      </div>
    </div>
  );
}

export function AvatarTool() {
  const settings = useSettings();
  const { importFiles, importing } = useImport();
  const [src, setSrc] = useState<FrameSource | null>(null);
  const [frame, setFrame] = useState<FrameSource | null>(null);
  const [edit, setEdit] = useState<SourceEdit | null>(null);
  const [animated, setAnimated] = useState(false);
  const [format, setFormat] = useState<"gif" | "apng" | "mp4">("gif");
  const [prog, setProg] = useState<{ s: string; p: number } | null>(null);
  const [res, setRes] = useState<MediaResult | null>(null);
  const frameInput = useRef<HTMLInputElement>(null);
  const crop = useMemo(() => (src && edit ? edit.crop ?? squareCrop(src)! : null), [src, edit]);

  const onFiles = async (files: File[]) => {
    const [s] = await importFiles(files.slice(0, 1));
    if (!s) return;
    setSrc(s);
    setEdit({ ...defaultEdit(s), crop: squareCrop(s), width: 184 });
    setAnimated(s.durationMs > 0);
    setRes(null);
  };

  const render = async (size: number, fmt: "png" | "jpg" | "gif" | "apng" | "mp4") => {
    if (!src || !edit) throw new Error("no source");
    const e = { ...edit, crop, width: size, height: size, background: fmt === "jpg" || fmt === "mp4" ? "#000000" : edit.background };
    const r = await convertScene(sceneForEdit(src, e), { sources: MEDIA, format: fmt, budgetBytes: fmt === "gif" ? Math.floor(settings.budgetMB * MB) : undefined, quality: "max", dither: settings.dither, hexFix: false, onProgress: (s, p) => setProg({ s, p }) });
    return r;
  };

  const pack = async () => {
    try {
      const files: { name: string; data: Uint8Array }[] = [];
      const base = slugify(src!.name.replace(/\.[^.]+$/, ""));
      for (const s of SITES) {
        const r = await render(s.size, "png");
        files.push({ name: `avatar_${s.id}_${s.size}.png`, data: new Uint8Array(await r.blob.arrayBuffer()) });
      }
      for (const sz of [64, 32]) {
        const r = await render(sz, "png");
        files.push({ name: `avatar_steam_${sz}.png`, data: new Uint8Array(await r.blob.arrayBuffer()) });
      }
      const z = await zipFiles(files, `${base}_avatar-pack_${isoDate()}.zip`);
      downloadBlob(z.blob, z.name);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setProg(null);
    }
  };

  const one = async () => {
    try {
      const size = animated ? 184 : 184;
      const r = await render(animated ? 184 : 184, animated ? format : "png");
      setRes({ blob: r.blob, name: `${slugify(src!.name.replace(/\.[^.]+$/, ""))}_avatar_${size}.${r.ext}`, frames: r.frames, note: r.note, w: size, h: size });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setProg(null);
    }
  };

  const toProfile = async () => {
    if (!res) return;
    useProfile.getState().set({ avatar: await putBlob(res.blob) });
    if (frame) {
      const blob = await fetch(frame.url).then((r) => r.blob());
      useProfile.getState().set({ frame: await putBlob(blob) });
    }
    toast.success("Avatar sent to Profile Preview");
  };

  return (
    <div>
      <PageHeader n="03.3" title="Avatar Studio" prompt="crop once, every size" />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-3">
          <Dropzone onFiles={onFiles} compact={!!src} label="drop an image, gif or video" />
          {importing && <Progress value={0.5} label="decoding…" />}
          {src && edit && crop && (
            <>
              <SourceInfo src={src} />
              <CropEditor
                src={src}
                crop={crop}
                onChange={(c) => {
                  if (!c) return setEdit({ ...edit, crop: squareCrop(src) });
                  // keep it square in pixels
                  const side = Math.min(c.w * src.width, c.h * src.height);
                  setEdit({ ...edit, crop: { x: c.x, y: c.y, w: side / src.width, h: side / src.height } });
                }}
              />
              <AvatarPreview src={src} crop={crop} frame={frame} />
            </>
          )}
          {res && <ResultCard r={res} />}
        </div>
        <div className="space-y-4">
          <Panel n="F" title="avatar frame (preview)">
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={() => frameInput.current?.click()}>
                {frame ? "change frame" : "load a frame (apng/gif)"}
              </Button>
              {frame && (
                <Button size="sm" variant="ghost" onClick={() => setFrame(null)}>
                  remove
                </Button>
              )}
              <input
                ref={frameInput}
                type="file"
                hidden
                accept="image/png,image/apng,image/gif,image/webp"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  const [s] = await importFiles([f]);
                  if (s) setFrame(s);
                }}
              />
            </div>
            <p className="mt-2 text-[11px] text-subtle">Avatar frames are Points Shop items. Load the frame&apos;s image to see how it sits around your avatar.</p>
          </Panel>
          {src && edit && (
            <Panel n="E" title="export">
              <div className="space-y-3">
                {src.durationMs > 0 && (
                  <>
                    <Toggle label="animated" checked={animated} onChange={setAnimated} />
                    {animated && <Segmented size="xs" value={format} onChange={setFormat} options={[{ value: "gif", label: "gif" }, { value: "apng", label: "apng" }, { value: "mp4", label: "mp4" }]} />}
                    {animated && <EditControls src={src} edit={edit} set={(p) => setEdit({ ...edit, ...p })} widthPresets={[]} showLoop />}
                  </>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" onClick={one} disabled={!!prog}>
                    {animated ? `animated ${format}` : "steam 184 png"}
                  </Button>
                  <Button onClick={pack} disabled={!!prog}>
                    ⤓ all sizes (zip)
                  </Button>
                  {res && (
                    <Button variant="ghost" onClick={toProfile}>
                      → profile preview
                    </Button>
                  )}
                </div>
                {prog && <Progress value={prog.p} label={prog.s} />}
                <p className="text-[11px] leading-relaxed text-subtle">
                  Steam shows avatars at 184, 64 and 32px. Uploaded GIFs become still images on Steam; animated avatars come from the Points Shop. The animated export is for other sites and the preview. Pack: {SITES.map((s) => `${s.label} ${s.size}`).join(" · ")}.
                </p>
              </div>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
