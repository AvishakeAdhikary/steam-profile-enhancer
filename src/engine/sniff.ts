/** Detects a media file's real format from its first bytes (never trusts the extension alone). */

export type MediaFormat =
  | "gif" | "png" | "apng" | "jpg" | "webp" | "webp-anim" | "avif" | "bmp" | "ico" | "svg" | "tiff" | "heic" | "psd"
  | "mp4" | "mov" | "m4v" | "3gp" | "webm" | "mkv" | "avi" | "wmv" | "flv" | "mpeg" | "ts" | "ogv"
  | "unknown";

export type MediaClass = "image" | "animation" | "video" | "unknown";

export interface SniffResult {
  format: MediaFormat;
  cls: MediaClass;
  mime: string;
}

const ascii = (b: Uint8Array, off: number, len: number) => String.fromCharCode(...b.subarray(off, off + len));
const startsWith = (b: Uint8Array, sig: number[], off = 0) => sig.every((v, i) => b[off + i] === v);

/** PNG with an acTL chunk before IDAT is an animated PNG. */
function pngIsAnimated(b: Uint8Array): boolean {
  let p = 8;
  while (p + 8 < b.length) {
    const len = (b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3];
    const type = ascii(b, p + 4, 4);
    if (type === "acTL") return true;
    if (type === "IDAT") return false;
    p += 12 + len;
  }
  return false;
}

function webpIsAnimated(b: Uint8Array): boolean {
  // VP8X chunk with animation flag (bit 1 of the flags byte)
  if (ascii(b, 12, 4) === "VP8X") return (b[20] & 0x02) !== 0;
  return false;
}


export function sniffBytes(b: Uint8Array, nameHint = ""): SniffResult {
  const ext = nameHint.toLowerCase().split(".").pop() ?? "";
  const r = (format: MediaFormat, cls: MediaClass, mime: string): SniffResult => ({ format, cls, mime });

  // the header slice may end before frame 2, so every GIF takes the animation path; the decoder reports single-frame GIFs as stills
  if (startsWith(b, [0x47, 0x49, 0x46, 0x38])) return r("gif", "animation", "image/gif");
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47])) return pngIsAnimated(b) ? r("apng", "animation", "image/apng") : r("png", "image", "image/png");
  if (startsWith(b, [0xff, 0xd8, 0xff])) return r("jpg", "image", "image/jpeg");
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return webpIsAnimated(b) ? r("webp-anim", "animation", "image/webp") : r("webp", "image", "image/webp");
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "AVI ") return r("avi", "video", "video/x-msvideo");
  if (startsWith(b, [0x42, 0x4d])) return r("bmp", "image", "image/bmp");
  if (startsWith(b, [0x00, 0x00, 0x01, 0x00])) return r("ico", "image", "image/x-icon");
  if (startsWith(b, [0x49, 0x49, 0x2a, 0x00]) || startsWith(b, [0x4d, 0x4d, 0x00, 0x2a])) return r("tiff", "image", "image/tiff");
  if (ascii(b, 0, 4) === "8BPS") return r("psd", "image", "image/vnd.adobe.photoshop");
  if (startsWith(b, [0x1a, 0x45, 0xdf, 0xa3])) {
    // EBML: webm or matroska — look for the doctype string
    const head = ascii(b, 0, Math.min(64, b.length));
    return head.includes("webm") ? r("webm", "video", "video/webm") : r("mkv", "video", "video/x-matroska");
  }
  if (startsWith(b, [0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11])) return r("wmv", "video", "video/x-ms-wmv");
  if (ascii(b, 0, 3) === "FLV") return r("flv", "video", "video/x-flv");
  if (startsWith(b, [0x00, 0x00, 0x01, 0xba]) || startsWith(b, [0x00, 0x00, 0x01, 0xb3])) return r("mpeg", "video", "video/mpeg");
  if (b[0] === 0x47 && b.length > 188 && b[188] === 0x47) return r("ts", "video", "video/mp2t");
  if (ascii(b, 0, 4) === "OggS") return r("ogv", "video", "video/ogg");
  if (ascii(b, 4, 4) === "ftyp") {
    const brand = ascii(b, 8, 4);
    if (/^(avif|avis)/.test(brand)) return brand === "avis" ? r("avif", "animation", "image/avif") : r("avif", "image", "image/avif");
    if (/^(heic|heix|hevc|hevx|mif1|msf1|heim|heis)/.test(brand)) return r("heic", "image", "image/heic");
    if (brand.startsWith("qt")) return r("mov", "video", "video/quicktime");
    if (brand.startsWith("3g")) return r("3gp", "video", "video/3gpp");
    if (brand.startsWith("M4V")) return r("m4v", "video", "video/mp4");
    return r("mp4", "video", "video/mp4");
  }
  // QuickTime files without ftyp
  if (["moov", "mdat", "wide", "free", "skip"].includes(ascii(b, 4, 4))) return r("mov", "video", "video/quicktime");
  const text = ascii(b, 0, Math.min(256, b.length)).trimStart();
  if (text.startsWith("<svg") || (text.startsWith("<?xml") && text.includes("<svg"))) return r("svg", "image", "image/svg+xml");
  if (ext === "svg") return r("svg", "image", "image/svg+xml");
  return r("unknown", "unknown", "application/octet-stream");
}

export async function sniffFile(file: Blob & { name?: string }): Promise<SniffResult> {
  const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  return sniffBytes(head, file.name ?? "");
}

/** Accept attribute for every format we can ingest. */
export const ACCEPT_ALL =
  "image/*,video/*,.gif,.apng,.png,.jpg,.jpeg,.jfif,.webp,.avif,.bmp,.ico,.svg,.tif,.tiff,.heic,.heif,.psd,.mp4,.m4v,.mov,.webm,.mkv,.avi,.wmv,.flv,.mpg,.mpeg,.ts,.mts,.m2ts,.3gp,.ogv";

export const SUPPORTED_LABEL =
  "MP4 · MOV · WEBM · MKV · AVI · WMV · FLV · MPEG · TS · 3GP · OGV · GIF · APNG · WEBP · AVIF · PNG · JPG · BMP · ICO · SVG · TIFF · HEIC · PSD";
