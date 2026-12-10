// Copies the ONNX Runtime Web builds used by the on-device AI tools into public/ort, so they are
// served same-origin and only downloaded when an AI tool runs. Two builds are kept:
//   ort.webgpu.min.mjs + asyncify wasm  (WebGPU, falls back to wasm inside)
//   ort.wasm.min.mjs   + plain wasm     (CPU only, smaller download)
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const dist = join(root, "node_modules", "onnxruntime-web", "dist");
const out = join(root, "public", "ort");

if (!existsSync(dist)) {
  console.warn("[copy-ort] onnxruntime-web not installed; skipping");
  process.exit(0);
}
mkdirSync(out, { recursive: true });
const files = [
  "ort.webgpu.min.mjs",
  "ort-wasm-simd-threaded.asyncify.mjs",
  "ort-wasm-simd-threaded.asyncify.wasm",
  "ort.wasm.min.mjs",
  "ort-wasm-simd-threaded.mjs",
  "ort-wasm-simd-threaded.wasm",
];
for (const f of files) cpSync(join(dist, f), join(out, f));
console.log(`[copy-ort] copied ${files.length} ONNX Runtime files to public/ort`);
