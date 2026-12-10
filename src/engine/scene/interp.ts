/**
 * Frame generation: makes in-between frames when the output frame rate is higher than the source's
 * (a 24 fps clip exported at 50 fps, or slow motion).
 *
 * - "blend": cross-fades the two neighbouring frames. Cheap and never warps, but fast motion ghosts.
 * - "motion": estimates motion between the two frames (block matching on a small grayscale copy),
 *   then moves both frames part of the way along it before mixing them. Smoother for pans and
 *   moving subjects; cuts, flashes and occlusions fall back towards a blend.
 */
export type InterpMode = "off" | "blend" | "motion";

export const INTERP_LABEL: Record<InterpMode, string> = { off: "repeat frames", blend: "blend", motion: "motion" };

export interface Flow {
  /** motion per cell in full-resolution pixels, from frame A to frame B */
  fx: Float32Array;
  fy: Float32Array;
  cols: number;
  rows: number;
  /** cell size in full-resolution pixels */
  cell: number;
}

/** Where the output time falls between two source frames: frame indices (j, j+1) and mix amount. */
export function interpPosition(timeMs: number, srcFps: number): { j: number; alpha: number } {
  const c = (timeMs * srcFps) / 1000 - 0.5; // frame centres sit at (i + 0.5) / fps
  const j = Math.floor(c);
  return { j, alpha: c - j };
}

/** true when the source can't supply a fresh frame for every output frame */
export function needsInterp(srcFps: number, outFps: number, speed: number): boolean {
  return srcFps > 0 && outFps > srcFps * Math.max(0.01, speed) * 1.05;
}

export function blendFrames(a: ImageData, b: ImageData, alpha: number, out?: ImageData): ImageData {
  const o = out ?? new ImageData(a.width, a.height);
  const A = a.data, B = b.data, O = o.data;
  const t = Math.round(Math.min(1, Math.max(0, alpha)) * 256);
  const s = 256 - t;
  for (let i = 0; i < O.length; i++) O[i] = (A[i] * s + B[i] * t) >> 8;
  return o;
}

function luma(img: ImageData, scale: number): { g: Float32Array; w: number; h: number } {
  const w = Math.max(1, Math.round(img.width * scale)), h = Math.max(1, Math.round(img.height * scale));
  const g = new Float32Array(w * h);
  const d = img.data, iw = img.width, ih = img.height;
  // box-average each low-res pixel's footprint
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor((y * ih) / h), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * ih) / h));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x * iw) / w), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * iw) / w));
      let sum = 0, n = 0;
      for (let yy = y0; yy < y1; yy += 2)
        for (let xx = x0; xx < x1; xx += 2) {
          const k = (yy * iw + xx) * 4;
          sum += d[k] * 0.299 + d[k + 1] * 0.587 + d[k + 2] * 0.114;
          n++;
        }
      g[y * w + x] = sum / Math.max(1, n);
    }
  }
  return { g, w, h };
}

/** Block-matching motion estimate from A to B. */
export function estimateFlow(a: ImageData, b: ImageData, opts: { maxSide?: number; block?: number; radius?: number } = {}): Flow {
  const maxSide = opts.maxSide ?? 200;
  const block = opts.block ?? 8;
  const R = opts.radius ?? 7;
  const scale = Math.min(1, maxSide / Math.max(a.width, a.height));
  const A = luma(a, scale), B = luma(b, scale);
  const w = A.w, h = A.h;
  const cols = Math.max(1, Math.floor(w / block)), rows = Math.max(1, Math.floor(h / block));
  const sad = (bx: number, by: number, dx: number, dy: number, limit: number) => {
    let s = 0;
    for (let y = 0; y < block; y++) {
      const ya = by + y, yb = ya + dy;
      if (yb < 0 || yb >= h) return Infinity;
      const ra = ya * w, rb = yb * w;
      for (let x = 0; x < block; x++) {
        const xa = bx + x, xb = xa + dx;
        if (xb < 0 || xb >= w) return Infinity;
        s += Math.abs(A.g[ra + xa] - B.g[rb + xb]);
      }
      if (s >= limit) return s;
    }
    return s;
  };
  const vx = new Int16Array(cols * rows), vy = new Int16Array(cols * rows);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const bx = c * block, by = r * block;
      const still = sad(bx, by, 0, 0, Infinity);
      let best = still, bdx = 0, bdy = 0;
      // flat or unchanged blocks stay put: only accept motion that clearly beats standing still
      if (still > block * block * 1.5) {
        for (let dy = -R; dy <= R; dy++)
          for (let dx = -R; dx <= R; dx++) {
            if (!dx && !dy) continue;
            const penalty = (Math.abs(dx) + Math.abs(dy)) * 0.5;
            const s = sad(bx, by, dx, dy, best - penalty) + penalty;
            if (s < best) {
              best = s;
              bdx = dx;
              bdy = dy;
            }
          }
      }
      vx[r * cols + c] = bdx;
      vy[r * cols + c] = bdy;
    }
  // Consistency passes: inside flat areas many moves match equally well (the aperture problem).
  // Try the neighbours' vectors too and prefer whichever agrees with the neighbourhood, so the
  // motion found at an object's edges spreads across its plain middle and stray vectors drop out.
  for (let pass = 0; pass < 3; pass++) {
    const nx = new Int16Array(vx), ny = new Int16Array(vy);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c, bx = c * block, by = r * block;
        const cx: number[] = [], cy: number[] = [];
        for (let k = -1; k <= 1; k++)
          for (let l = -1; l <= 1; l++) {
            const rr = r + k, cc = c + l;
            if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
            cx.push(vx[rr * cols + cc]);
            cy.push(vy[rr * cols + cc]);
          }
        const mx = [...cx].sort((p, q) => p - q)[cx.length >> 1], my = [...cy].sort((p, q) => p - q)[cy.length >> 1];
        let best = Infinity;
        const tried = new Set<number>();
        for (let n = 0; n < cx.length; n++) {
          const key = (cx[n] + 64) * 256 + (cy[n] + 64);
          if (tried.has(key)) continue;
          tried.add(key);
          const s = sad(bx, by, cx[n], cy[n], Infinity) + (Math.abs(cx[n] - mx) + Math.abs(cy[n] - my)) * 2;
          if (s < best) {
            best = s;
            nx[i] = cx[n];
            ny[i] = cy[n];
          }
        }
      }
    vx.set(nx);
    vy.set(ny);
  }
  const sx = new Float32Array(cols * rows), sy = new Float32Array(cols * rows);
  for (let i = 0; i < sx.length; i++) {
    sx[i] = vx[i] / scale;
    sy[i] = vy[i] / scale;
  }
  return { fx: sx, fy: sy, cols, rows, cell: block / scale };
}

/** Motion-compensated in-between frame at `alpha` (0 = A, 1 = B). */
export function motionInterp(a: ImageData, b: ImageData, alpha: number, flow: Flow, out?: ImageData): ImageData {
  const W = a.width, H = a.height;
  const o = out ?? new ImageData(W, H);
  const A = a.data, B = b.data, O = o.data;
  const { fx, fy, cols, rows, cell } = flow;
  const al = Math.min(1, Math.max(0, alpha)), be = 1 - al;
  const sample = (D: Uint8ClampedArray, x: number, y: number, ch: number) => {
    x = Math.min(W - 1.001, Math.max(0, x));
    y = Math.min(H - 1.001, Math.max(0, y));
    const x0 = x | 0, y0 = y | 0, tx = x - x0, ty = y - y0;
    const i = (y0 * W + x0) * 4 + ch;
    const top = D[i] + (D[i + 4] - D[i]) * tx;
    const bot = D[i + W * 4] + (D[i + W * 4 + 4] - D[i + W * 4]) * tx;
    return top + (bot - top) * ty;
  };
  for (let y = 0; y < H; y++) {
    // bilinear flow lookup between cell centres
    const gy = Math.min(rows - 1, Math.max(0, y / cell - 0.5));
    const r0 = gy | 0, r1 = Math.min(rows - 1, r0 + 1), ty = gy - r0;
    for (let x = 0; x < W; x++) {
      const gx = Math.min(cols - 1, Math.max(0, x / cell - 0.5));
      const c0 = gx | 0, c1 = Math.min(cols - 1, c0 + 1), tx = gx - c0;
      const i00 = r0 * cols + c0, i01 = r0 * cols + c1, i10 = r1 * cols + c0, i11 = r1 * cols + c1;
      const vx = (fx[i00] * (1 - tx) + fx[i01] * tx) * (1 - ty) + (fx[i10] * (1 - tx) + fx[i11] * tx) * ty;
      const vy = (fy[i00] * (1 - tx) + fy[i01] * tx) * (1 - ty) + (fy[i10] * (1 - tx) + fy[i11] * tx) * ty;
      const k = (y * W + x) * 4;
      if (vx === 0 && vy === 0) {
        for (let ch = 0; ch < 4; ch++) O[k + ch] = A[k + ch] * be + B[k + ch] * al;
        continue;
      }
      const ax = x - al * vx, ay = y - al * vy;
      const bx = x + be * vx, by = y + be * vy;
      for (let ch = 0; ch < 4; ch++) O[k + ch] = sample(A, ax, ay, ch) * be + sample(B, bx, by, ch) * al;
    }
  }
  return o;
}

/** Rounds a measured frame duration to the nearest common video frame rate. */
export function snapFps(fps: number): number {
  const common = [8, 10, 12, 12.5, 15, 23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60, 90, 100, 120, 144, 240];
  let best = fps, err = Infinity;
  for (const c of common) {
    const e = Math.abs(c - fps) / c;
    if (e < err) {
      err = e;
      best = c;
    }
  }
  return err < 0.06 ? best : Math.round(fps);
}
