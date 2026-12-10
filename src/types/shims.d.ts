declare module "gifenc" {
  export type Palette = number[][];
  export interface GIFEncoderInstance {
    writeFrame(index: Uint8Array, width: number, height: number, opts?: { palette?: Palette; delay?: number; transparent?: boolean; transparentIndex?: number; dispose?: number; repeat?: number; colorDepth?: number; first?: boolean }): void;
    finish(): void;
    bytes(): Uint8Array;
    bytesView(): Uint8Array;
    reset(): void;
  }
  export function GIFEncoder(opts?: { initialCapacity?: number; auto?: boolean }): GIFEncoderInstance;
  export function quantize(rgba: Uint8Array | Uint8ClampedArray, maxColors: number, opts?: { format?: "rgb565" | "rgb444" | "rgba4444"; oneBitAlpha?: boolean | number; clearAlpha?: boolean; clearAlphaThreshold?: number; clearAlphaColor?: number; useSqrt?: boolean }): Palette;
  export function applyPalette(rgba: Uint8Array | Uint8ClampedArray, palette: Palette, format?: "rgb565" | "rgb444" | "rgba4444"): Uint8Array;
  export function nearestColorIndex(palette: Palette, color: number[]): number;
}
declare module "gifuct-js" {
  export interface ParsedFrame {
    dims: { width: number; height: number; top: number; left: number };
    patch: Uint8ClampedArray;
    delay: number;
    disposalType: number;
    transparentIndex?: number;
  }
  export function parseGIF(buf: ArrayBuffer): { lsd: { width: number; height: number } };
  export function decompressFrames(gif: unknown, buildPatch: boolean): ParsedFrame[];
}
declare module "upng-js" {
  const UPNG: {
    decode(buf: ArrayBuffer): { width: number; height: number; frames: { delay: number }[] };
    toRGBA8(img: unknown): ArrayBuffer[];
    /** cnum 0 = lossless; dels in ms */
    encode(imgs: ArrayBuffer[], w: number, h: number, cnum: number, dels?: number[]): ArrayBuffer;
  };
  export default UPNG;
}
declare module "utif" {
  const UTIF: {
    decode(buf: ArrayBuffer): { width: number; height: number }[];
    decodeImage(buf: ArrayBuffer, ifd: unknown): void;
    toRGBA8(ifd: unknown): Uint8Array;
  };
  export default UTIF;
}
declare module "heic2any" {
  export default function heic2any(opts: { blob: Blob; toType?: string; quality?: number; multiple?: boolean }): Promise<Blob | Blob[]>;
}
