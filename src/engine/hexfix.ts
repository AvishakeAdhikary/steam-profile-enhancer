/**
 * Steam "hex 21" fix.
 *
 * Steam only keeps an uploaded GIF animated on showcases when its final byte is 0x21 instead of
 * the normal GIF trailer 0x3B. For GIFs we replace the trailer; for PNG/JPG (used as a stand-in
 * for the same trick on still uploads) we append a single 0x21 byte. Idempotent.
 */

export type HexFixStatus = "fixed" | "already" | "appended" | "invalid";

export interface HexFixResult {
  bytes: Uint8Array;
  status: HexFixStatus;
  format: "gif" | "png" | "jpg" | "unknown";
}

const isGif = (b: Uint8Array) => b.length > 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46;
const isPng = (b: Uint8Array) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
const isJpg = (b: Uint8Array) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

export function hexFix(input: Uint8Array): HexFixResult {
  if (isGif(input)) {
    const last = input[input.length - 1];
    if (last === 0x21) return { bytes: input, status: "already", format: "gif" };
    if (last === 0x3b) {
      const out = input.slice();
      out[out.length - 1] = 0x21;
      return { bytes: out, status: "fixed", format: "gif" };
    }
    // malformed / truncated trailer: append rather than corrupt the last data byte
    const out = new Uint8Array(input.length + 1);
    out.set(input);
    out[input.length] = 0x21;
    return { bytes: out, status: "appended", format: "gif" };
  }
  if (isPng(input) || isJpg(input)) {
    const format = isPng(input) ? "png" : "jpg";
    if (input[input.length - 1] === 0x21) return { bytes: input, status: "already", format };
    const out = new Uint8Array(input.length + 1);
    out.set(input);
    out[input.length] = 0x21;
    return { bytes: out, status: "appended", format };
  }
  return { bytes: input, status: "invalid", format: "unknown" };
}

export function isHexFixed(bytes: Uint8Array): boolean {
  return bytes.length > 0 && bytes[bytes.length - 1] === 0x21;
}
