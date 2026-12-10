import type { FrameSource } from "../decode";
import { chromaRgb, type FxProcessor } from "../gl/fx";
import type { ShowcaseLayout } from "@/lib/steam/layout";
import { adjustMatrix, fxIsIdentity, isNeutral, postToFx } from "./color";
import { drawFrame } from "./frames";
import { LOOK_BY_ID } from "./looks";
import { drawParticles } from "./particles";
import { drawText, fontString } from "./text";
import type { Layer, MediaLayer, Scene, ShapeLayer, StillAnim, TextLayer } from "./types";
import { blendFrames, estimateFlow, interpPosition, motionInterp, needsInterp, type Flow, type InterpMode } from "./interp";

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;
type Ctx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

export interface RenderContext {
  sources: Map<string, FrameSource>;
  masks?: Map<string, CanvasImageSource>;
  fx: FxProcessor;
  /** exact = await precise frames (export); false = realtime preview frames */
  exact: boolean;
  layout?: ShowcaseLayout | null;
  /** draw borders (frames) into the composite */
  drawFrames?: boolean;
  /** render resolution multiplier (preview quality); 1 for export */
  scale?: number;
}

const TAU = Math.PI * 2;

function makeCanvas(w: number, h: number): AnyCanvas {
  if (typeof OffscreenCanvas === "function") return new OffscreenCanvas(Math.max(1, w), Math.max(1, h));
  const c = document.createElement("canvas");
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  return c;
}

export interface AnimTransform {
  dx: number;
  dy: number;
  sx: number;
  sy: number;
  rot: number;
  /** pivot y offset (fraction of height from centre) for scale/rotate */
  pivotY: number;
  wave: number;
}

/** Transform of a still-animation at loop phase p (0..1). Integer cycles per loop keep it seamless. */
export function animTransform(a: StillAnim, p: number, durationMs: number, h: number): AnimTransform {
  const t: AnimTransform = { dx: 0, dy: 0, sx: 1, sy: 1, rot: 0, pivotY: 0, wave: 0 };
  if (a.kind === "none" || a.strength <= 0) return t;
  const cycles = Math.max(1, Math.round(durationMs / 1000 / Math.max(0.2, a.period)));
  const ph = p * TAU * cycles;
  const s = a.strength;
  switch (a.kind) {
    case "breathing":
      t.sy = 1 + 0.035 * s * Math.sin(ph);
      t.sx = 1 - 0.012 * s * Math.sin(ph);
      t.pivotY = 0.5;
      break;
    case "float":
      t.dy = -h * 0.04 * s * Math.sin(ph);
      break;
    case "sway":
      t.rot = 4 * s * Math.sin(ph);
      t.pivotY = 0.5;
      break;
    case "swing":
      t.rot = 9 * s * Math.sin(ph);
      t.pivotY = -0.5;
      break;
    case "bounce":
      t.dy = -h * 0.08 * s * Math.abs(Math.sin(ph / 2));
      break;
    case "pulse":
      t.sx = t.sy = 1 + 0.06 * s * Math.sin(ph);
      break;
    case "zoom-pulse":
      t.sx = t.sy = 1 + 0.12 * s * (0.5 - 0.5 * Math.cos(ph));
      break;
    case "kenburns": {
      const k = 0.5 - 0.5 * Math.cos(ph);
      t.sx = t.sy = 1 + 0.18 * s * k;
      t.dx = h * 0.05 * s * k;
      break;
    }
    case "shake": {
      const q = Math.floor(p * cycles * 24);
      t.dx = (Math.sin(q * 12.9898) * 43758.5453 % 1) * 6 * s;
      t.dy = (Math.sin(q * 78.233) * 12345.678 % 1) * 6 * s;
      break;
    }
    case "spin":
      t.rot = 360 * p * cycles;
      break;
    case "wave":
      t.wave = ph;
      break;
  }
  return t;
}

function wrapTime(t: number, span: number) {
  return span > 0 ? ((t % span) + span) % span : 0;
}

export class SceneRenderer {
  readonly canvas: AnyCanvas;
  private ctx: Ctx;
  private scratch = makeCanvas(4, 4);
  private tint = makeCanvas(4, 4);

  constructor(canvas?: AnyCanvas) {
    this.canvas = canvas ?? makeCanvas(4, 4);
    this.ctx = this.canvas.getContext("2d", { willReadFrequently: true }) as Ctx;
  }

  resize(w: number, h: number) {
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  /** Renders the scene at time t (ms). Returns the composite canvas. */
  async render(scene: Scene, tMs: number, rc: RenderContext, frameIndex = 0): Promise<AnyCanvas> {
    const k = rc.scale ?? 1;
    this.resize(Math.max(1, Math.round(scene.width * k)), Math.max(1, Math.round(scene.height * k)));
    const ctx = this.ctx;
    const dur = Math.max(1, scene.durationMs);
    const p = wrapTime(tMs, dur) / dur;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, scene.width, scene.height);
    if (scene.background) {
      ctx.fillStyle = scene.background;
      ctx.fillRect(0, 0, scene.width, scene.height);
    }

    for (const layer of scene.layers) {
      if (!layer.visible || layer.opacity <= 0) continue;
      ctx.save();
      this.applyClip(layer, rc.layout);
      ctx.globalAlpha = layer.opacity;
      ctx.globalCompositeOperation = layer.blend;
      try {
        if (layer.type === "media") await this.drawMedia(layer, tMs, p, scene, rc);
        else if (layer.type === "text") this.drawTextLayer(layer, p, scene);
        else if (layer.type === "particles") drawParticles(ctx, layer, scene.width, scene.height, p);
        else if (layer.type === "shape") this.drawShape(layer, p, scene);
      } finally {
        ctx.restore();
      }
    }

    const look = LOOK_BY_ID.get(scene.post.look);
    const fxp = postToFx(scene.post, look?.fx ?? {});
    if (!fxIsIdentity(fxp)) rc.fx.post(this.canvas, fxp, p, frameIndex);

    if (rc.drawFrames !== false && scene.frame.kind !== "none") {
      const layout = rc.layout;
      if (layout && scene.frame.scope === "each") for (const s of layout.slices) drawFrame(ctx, scene.frame, s.x, s.y, s.w, s.h, p);
      else if (layout) {
        const x0 = Math.min(...layout.slices.map((s) => s.x)), y0 = Math.min(...layout.slices.map((s) => s.y));
        const x1 = Math.max(...layout.slices.map((s) => s.x + s.w)), y1 = Math.max(...layout.slices.map((s) => s.y + s.h));
        drawFrame(ctx, scene.frame, x0, y0, x1 - x0, y1 - y0, p);
      } else drawFrame(ctx, scene.frame, 0, 0, scene.width, scene.height, p);
    }
    return this.canvas;
  }

  /* frame generation: two neighbouring source frames, cropped and scaled once, then mixed */
  private interpCache = new Map<string, ImageData>();
  private flowCache = new Map<string, Flow>();
  private interpOut: AnyCanvas | null = null;

  private async grab(src: FrameSource, t: number, crop: { sx: number; sy: number; sw: number; sh: number }, w: number, h: number): Promise<ImageData> {
    const key = `${src.id}|${Math.round(t * 1000)}|${w}x${h}|${crop.sx},${crop.sy},${crop.sw},${crop.sh}`;
    const hit = this.interpCache.get(key);
    if (hit) return hit;
    const c = makeCanvas(w, h);
    const x = c.getContext("2d", { willReadFrequently: true }) as Ctx;
    x.drawImage(await src.getFrame(t), crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, w, h);
    const img = x.getImageData(0, 0, w, h);
    this.interpCache.set(key, img);
    while (this.interpCache.size > 6) this.interpCache.delete(this.interpCache.keys().next().value!);
    return img;
  }

  private async interpFrame(src: FrameSource, l: MediaLayer, lt: number, mode: InterpMode, crop: { sx: number; sy: number; sw: number; sh: number }, destSide: number, cap: number): Promise<AnyCanvas | null> {
    const fd = 1000 / src.fps;
    const lo = l.trimStart, hi = l.trimEnd || src.durationMs;
    const { j, alpha } = interpPosition(lt, src.fps);
    // keep both frames inside the trimmed clip; at the loop seam the next frame is the clip's first
    const ta = Math.min(Math.max(lo, (j + 0.5) * fd), hi - 1);
    let tb = (j + 1.5) * fd;
    if (tb >= hi) tb = lo + Math.min(fd / 2, hi - lo - 1);
    if (tb < lo) tb = lo;
    // work at the size the layer is drawn at (never above the source, never above the cap)
    const k = Math.min(1, Math.min(destSide, cap) / Math.max(crop.sw, crop.sh));
    const w = Math.max(1, Math.round(crop.sw * k)), h = Math.max(1, Math.round(crop.sh * k));
    if (alpha < 0.02 || alpha > 0.98 || Math.abs(ta - tb) < 1) return null;
    const A = await this.grab(src, ta, crop, w, h);
    const B = await this.grab(src, tb, crop, w, h);
    let mixed: ImageData;
    if (mode === "motion") {
      const fk = `${src.id}|${Math.round(ta)}|${Math.round(tb)}|${w}x${h}`;
      let flow = this.flowCache.get(fk);
      if (!flow) {
        flow = estimateFlow(A, B);
        this.flowCache.set(fk, flow);
        while (this.flowCache.size > 4) this.flowCache.delete(this.flowCache.keys().next().value!);
      }
      mixed = motionInterp(A, B, alpha, flow);
    } else mixed = blendFrames(A, B, alpha);
    const out = this.interpOut && this.interpOut.width === w && this.interpOut.height === h ? this.interpOut : (this.interpOut = makeCanvas(w, h));
    (out.getContext("2d") as Ctx).putImageData(mixed, 0, 0);
    return out;
  }

  private applyClip(layer: Layer, layout?: ShowcaseLayout | null) {
    if (!layout) return;
    let rects = null as null | { x: number; y: number; w: number; h: number }[];
    if (layer.clipSlice) rects = layout.slices.filter((s) => s.id === layer.clipSlice);
    else if (layer.clipRow) rects = layout.slices.filter((s) => s.row === layer.clipRow);
    if (!rects || !rects.length) return;
    const x0 = Math.min(...rects.map((r) => r.x)), y0 = Math.min(...rects.map((r) => r.y));
    const x1 = Math.max(...rects.map((r) => r.x + r.w)), y1 = Math.max(...rects.map((r) => r.y + r.h));
    this.ctx.beginPath();
    this.ctx.rect(x0, y0, x1 - x0, y1 - y0);
    this.ctx.clip();
  }

  private async drawMedia(l: MediaLayer, tMs: number, p: number, scene: Scene, rc: RenderContext) {
    const src = rc.sources.get(l.sourceId);
    if (!src) return;
    const span = Math.max(0, (l.trimEnd || src.durationMs) - l.trimStart);
    let local = wrapTime(tMs * l.speed, span || 1);
    if (l.pingpong && span) {
      const u = wrapTime(tMs * l.speed, span * 2);
      local = u < span ? u : span * 2 - u;
    }
    let lt = l.trimStart + local;
    if (l.reverse && span) lt = l.trimStart + span - local;
    const c = l.crop;
    let sx = c ? c.x * src.width : 0, sy = c ? c.y * src.height : 0;
    let sw = c ? c.w * src.width : src.width, sh = c ? c.h * src.height : src.height;
    const dw = sw * l.baseScale * l.scale, dh = sh * l.baseScale * l.scale;
    if (dw < 0.5 || dh < 0.5) return;

    let frame: CanvasImageSource | null = null;
    const mode = l.interp ?? "off";
    if (rc.exact && mode !== "off" && src.durationMs > 0 && needsInterp(src.fps, scene.fps, l.speed)) {
      const made = await this.interpFrame(src, l, lt, mode, { sx, sy, sw, sh }, Math.max(dw, dh) * (rc.scale ?? 1), Math.max(scene.width, scene.height) * 1.5);
      if (made) {
        frame = made;
        sx = 0;
        sy = 0;
        sw = made.width;
        sh = made.height;
      }
    }
    if (!frame) frame = rc.exact ? await src.getFrame(lt) : src.previewFrame(lt);
    if (!frame) return;

    const needPixels = l.chroma.enabled || !isNeutral(l.adjust) || !!l.maskId || l.effect === "light" || l.effect === "outline" || l.effect === "sticker" || l.effect === "aura";
    let img: CanvasImageSource = frame;
    let iw = sw, ih = sh, ix = sx, iy = sy;
    if (needPixels) {
      // process at destination resolution (capped) — cheap on CPU, exact on GPU
      const cap = Math.max(scene.width, scene.height) * 1.5;
      const k = Math.min(1, cap / Math.max(dw, dh));
      const pw = Math.max(1, Math.round(dw * k)), ph = Math.max(1, Math.round(dh * k));
      const sc = this.scratch;
      if (sc.width !== pw || sc.height !== ph) {
        sc.width = pw;
        sc.height = ph;
      }
      const sctx = sc.getContext("2d", { willReadFrequently: true }) as Ctx;
      sctx.globalCompositeOperation = "copy";
      sctx.drawImage(frame, sx, sy, sw, sh, 0, 0, pw, ph);
      sctx.globalCompositeOperation = "source-over";
      if (l.chroma.enabled || !isNeutral(l.adjust)) {
        rc.fx.layer(sc, {
          matrix: adjustMatrix(l.adjust),
          gamma: l.adjust.gamma,
          adjust: !isNeutral(l.adjust),
          chroma: l.chroma.enabled ? { ...l.chroma, rgb: chromaRgb(l.chroma, sc) } : null,
        });
      }
      const mask = l.maskId ? rc.masks?.get(l.maskId) : null;
      if (mask) {
        sctx.globalCompositeOperation = "destination-in";
        sctx.drawImage(mask, 0, 0, pw, ph);
        sctx.globalCompositeOperation = "source-over";
      }
      if (l.effect === "light") {
        const x = (p * 2 - 0.5) * pw;
        const g = sctx.createLinearGradient(x - pw * 0.25, 0, x + pw * 0.25, ph);
        g.addColorStop(0, "rgba(255,255,255,0)");
        g.addColorStop(0.5, `rgba(255,255,255,${0.55 * l.effectStrength})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        sctx.globalCompositeOperation = "source-atop";
        sctx.fillStyle = g;
        sctx.fillRect(0, 0, pw, ph);
        sctx.globalCompositeOperation = "source-over";
      }
      img = sc;
      ix = 0;
      iy = 0;
      iw = pw;
      ih = ph;
    }

    const at = animTransform(l.anim, p, scene.durationMs, dh);
    const ctx = this.ctx;
    const place = (tr: AnimTransform, alpha = 1) => {
      ctx.save();
      ctx.globalAlpha *= alpha;
      ctx.translate(l.x + tr.dx, l.y + tr.dy);
      ctx.rotate((l.rotation * Math.PI) / 180);
      const py = tr.pivotY * dh;
      ctx.translate(0, py);
      ctx.rotate((tr.rot * Math.PI) / 180);
      ctx.scale((l.flipX ? -1 : 1) * tr.sx, (l.flipY ? -1 : 1) * tr.sy);
      ctx.translate(0, -py);
    };
    const blit = (tr: AnimTransform) => {
      if (tr.wave) {
        const strips = Math.min(160, Math.ceil(dh / 3));
        const shh = ih / strips, dhh = dh / strips;
        for (let i = 0; i < strips; i++) {
          const off = Math.sin(tr.wave + (i / strips) * TAU * 1.5) * dw * 0.02 * l.anim.strength;
          ctx.drawImage(img, ix, iy + i * shh, iw, shh + 0.5, -dw / 2 + off, -dh / 2 + i * dhh, dw, dhh + 0.5);
        }
      } else ctx.drawImage(img, ix, iy, iw, ih, -dw / 2, -dh / 2, dw, dh);
    };

    // effects behind the layer
    if (l.effect === "echo") {
      for (let k = 3; k >= 1; k--) {
        const tr = animTransform(l.anim, p - k * 0.025, scene.durationMs, dh);
        place({ ...tr, dx: tr.dx - k * 6 * l.effectStrength, dy: tr.dy }, 0.18 * k * l.effectStrength);
        blit(tr);
        ctx.restore();
      }
    }
    if (l.effect === "outline" || l.effect === "sticker" || l.effect === "aura") {
      const tint = this.tint;
      if (tint.width !== iw || tint.height !== ih) {
        tint.width = iw;
        tint.height = ih;
      }
      const tctx = tint.getContext("2d") as Ctx;
      tctx.globalCompositeOperation = "copy";
      tctx.drawImage(img, ix, iy, iw, ih, 0, 0, iw, ih);
      tctx.globalCompositeOperation = "source-in";
      tctx.fillStyle = l.effect === "sticker" ? "#ffffff" : l.effectColor;
      tctx.fillRect(0, 0, iw, ih);
      tctx.globalCompositeOperation = "source-over";
      place(at);
      if (l.effect === "aura") {
        const pulse = 0.6 + 0.4 * Math.sin(p * TAU * 2);
        ctx.shadowColor = l.effectColor;
        ctx.shadowBlur = 30 * l.effectStrength * pulse;
        ctx.globalAlpha *= 0.7 * pulse;
        const g = 1 + 0.06 * l.effectStrength * pulse;
        ctx.drawImage(tint, -dw * g / 2, -dh * g / 2, dw * g, dh * g);
      } else {
        const r = 1.5 + 7 * l.effectStrength;
        if (l.effect === "sticker") {
          ctx.shadowColor = "rgba(0,0,0,.5)";
          ctx.shadowBlur = 8;
          ctx.shadowOffsetY = 3;
        }
        for (let a = 0; a < 16; a++) {
          const ang = (a / 16) * TAU;
          ctx.drawImage(tint, -dw / 2 + Math.cos(ang) * r, -dh / 2 + Math.sin(ang) * r, dw, dh);
        }
      }
      ctx.restore();
    }

    place(at);
    if (l.effect === "glow") {
      ctx.shadowColor = l.effectColor;
      ctx.shadowBlur = 40 * l.effectStrength;
    } else if (l.effect === "shadow") {
      ctx.shadowColor = "rgba(0,0,0,.65)";
      ctx.shadowBlur = 18 * l.effectStrength;
      ctx.shadowOffsetX = 10 * l.effectStrength;
      ctx.shadowOffsetY = 12 * l.effectStrength;
    }
    blit(at);
    if (l.effect === "glow") {
      ctx.shadowBlur = 0;
      blit(at);
    }
    ctx.restore();
  }

  private drawTextLayer(l: TextLayer, p: number, scene: Scene) {
    const ctx = this.ctx;
    const at = animTransform(l.anim, p, scene.durationMs, l.fontSize);
    ctx.translate(l.x + at.dx, l.y + at.dy);
    ctx.rotate(((l.rotation + at.rot) * Math.PI) / 180);
    ctx.scale((l.flipX ? -1 : 1) * l.scale * at.sx, (l.flipY ? -1 : 1) * l.scale * at.sy);
    const layer = l.vertical ? { ...l, text: [...l.text.replace(/\n/g, " ")].join("\n"), lineHeight: Math.max(0.9, l.lineHeight * 0.9) } : l;
    if (l.effect === "glow" || l.effect === "aura") {
      ctx.shadowColor = l.effectColor;
      ctx.shadowBlur = 30 * l.effectStrength;
    } else if (l.effect === "shadow") {
      ctx.shadowColor = "rgba(0,0,0,.7)";
      ctx.shadowBlur = 10 * l.effectStrength;
      ctx.shadowOffsetY = 6 * l.effectStrength;
    }
    drawText(ctx, layer, p);
  }

  private drawShape(l: ShapeLayer, p: number, scene: Scene) {
    const ctx = this.ctx;
    const at = animTransform(l.anim, p, scene.durationMs, l.h);
    ctx.translate(l.x + at.dx, l.y + at.dy);
    ctx.rotate(((l.rotation + at.rot) * Math.PI) / 180);
    ctx.scale(l.scale * at.sx, l.scale * at.sy);
    const w = l.w, h = l.h;
    let fill: string | CanvasGradient = l.fill;
    if (l.shape === "linear") {
      const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      g.addColorStop(0, l.fill);
      g.addColorStop(1, l.fill2);
      fill = g;
    } else if (l.shape === "radial") {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(w, h) / 2);
      g.addColorStop(0, l.fill);
      g.addColorStop(1, l.fill2);
      fill = g;
    }
    ctx.fillStyle = fill;
    ctx.beginPath();
    if (l.shape === "ellipse") ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, TAU);
    else if (l.radius > 0 && "roundRect" in ctx) (ctx as CanvasRenderingContext2D).roundRect(-w / 2, -h / 2, w, h, l.radius);
    else ctx.rect(-w / 2, -h / 2, w, h);
    ctx.fill();
  }
}

/** Visual bounds of a layer in canvas px (axis-aligned, ignoring rotation) — used for hit-testing and handles. */
export function layerBounds(l: Layer, sources: Map<string, FrameSource>, ctx?: Ctx): { x: number; y: number; w: number; h: number } | null {
  if (l.type === "media") {
    const s = sources.get(l.sourceId);
    if (!s) return null;
    const sw = (l.crop ? l.crop.w : 1) * s.width, sh = (l.crop ? l.crop.h : 1) * s.height;
    const w = sw * l.baseScale * l.scale, h = sh * l.baseScale * l.scale;
    return { x: l.x - w / 2, y: l.y - h / 2, w, h };
  }
  if (l.type === "text") {
    const approxW = (ctx ? ((ctx.font = fontString(l)), ctx.measureText(l.text.split("\n")[0]).width) : l.text.length * l.fontSize * 0.6) * l.scale;
    const h = l.fontSize * l.lineHeight * l.text.split("\n").length * l.scale;
    return { x: l.x - approxW / 2, y: l.y - h / 2, w: approxW, h };
  }
  if (l.type === "shape") return { x: l.x - (l.w * l.scale) / 2, y: l.y - (l.h * l.scale) / 2, w: l.w * l.scale, h: l.h * l.scale };
  return null;
}
