/**
 * On-device AI models. Nothing is bundled: each model is downloaded from the model host
 * (Hugging Face by default) the first time it is used, after the user presses a button that
 * shows its size, then kept in Cache Storage for offline use.
 */

export type AiTask = "matte" | "depth" | "upscale";
export type AiBackend = "webgpu" | "wasm";

export interface ModelSpec {
  id: string;
  task: AiTask;
  label: string;
  /** one line for pickers */
  blurb: string;
  repo: string;
  /** file under onnx/ per backend; missing = not available on that backend */
  files: Partial<Record<AiBackend, { file: string; mb: number }>>;
  license: string;
  /** link shown next to the license */
  card: string;
  /* pre/post-processing */
  mean?: [number, number, number];
  std?: [number, number, number];
  /** matte: model wants a fixed square input */
  fixedSize?: number;
  /** matte: apply a sigmoid to the output (logits) */
  sigmoid?: boolean;
  /** matte: min-max normalise the output (ISNet) */
  stretch?: boolean;
  /** upscale: output scale and input padding multiple */
  scale?: number;
  pad?: number;
  /** upscale: tile edge in input pixels (smaller = less memory) */
  tile?: Partial<Record<AiBackend, number>>;
}

export const MODELS: ModelSpec[] = [
  {
    id: "modnet",
    task: "matte",
    label: "MODNet",
    blurb: "fast · people and characters",
    repo: "Xenova/modnet",
    files: { webgpu: { file: "model_fp16.onnx", mb: 13 }, wasm: { file: "model_quantized.onnx", mb: 6.6 } },
    license: "Apache-2.0",
    card: "https://huggingface.co/Xenova/modnet",
    mean: [0.5, 0.5, 0.5],
    std: [0.5, 0.5, 0.5],
  },
  {
    id: "isnet",
    task: "matte",
    label: "ISNet",
    blurb: "any subject · objects, pets, art",
    repo: "imgly/isnet-general-onnx",
    files: { webgpu: { file: "model_fp16.onnx", mb: 88.2 }, wasm: { file: "model_fp16.onnx", mb: 88.2 } },
    license: "MIT",
    card: "https://huggingface.co/imgly/isnet-general-onnx",
    mean: [128 / 255, 128 / 255, 128 / 255],
    std: [256 / 255, 256 / 255, 256 / 255],
    fixedSize: 1024,
    stretch: true,
  },
  {
    id: "isnet-anime",
    task: "matte",
    label: "ISNet anime",
    blurb: "anime and game characters",
    repo: "BritishWerewolf/IS-Net-Anime",
    files: { webgpu: { file: "model.onnx", mb: 176.1 }, wasm: { file: "model.onnx", mb: 176.1 } },
    license: "Apache-2.0",
    card: "https://huggingface.co/BritishWerewolf/IS-Net-Anime",
    mean: [0.485, 0.456, 0.406],
    std: [1, 1, 1],
    fixedSize: 1024,
    stretch: true,
  },
  {
    id: "depth-anything-v2-small",
    task: "depth",
    label: "Depth Anything V2 small",
    blurb: "relative depth for any photo or drawing",
    repo: "onnx-community/depth-anything-v2-small",
    files: { webgpu: { file: "model_fp16.onnx", mb: 49.6 }, wasm: { file: "model_quantized.onnx", mb: 27.3 } },
    license: "Apache-2.0",
    card: "https://huggingface.co/onnx-community/depth-anything-v2-small",
    mean: [0.485, 0.456, 0.406],
    std: [0.229, 0.224, 0.225],
  },
  {
    id: "apisr-2x",
    task: "upscale",
    label: "APISR 2× (anime)",
    blurb: "anime, art and screenshots · fast",
    repo: "Xenova/2x_APISR_RRDB_GAN_generator-onnx",
    files: { webgpu: { file: "model_fp16.onnx", mb: 9 }, wasm: { file: "model_quantized.onnx", mb: 4.7 } },
    license: "GPL-3.0 (weights)",
    card: "https://huggingface.co/Xenova/2x_APISR_RRDB_GAN_generator-onnx",
    scale: 2,
    pad: 4,
    tile: { webgpu: 256, wasm: 128 },
  },
  {
    id: "apisr-4x",
    task: "upscale",
    label: "APISR 4× (anime)",
    blurb: "anime and art · 4× in one pass",
    repo: "Xenova/4x_APISR_GRL_GAN_generator-onnx",
    files: { webgpu: { file: "model_fp16.onnx", mb: 5.2 }, wasm: { file: "model_quantized.onnx", mb: 4.7 } },
    license: "GPL-3.0 (weights)",
    card: "https://huggingface.co/Xenova/4x_APISR_GRL_GAN_generator-onnx",
    scale: 4,
    pad: 4,
    tile: { webgpu: 128, wasm: 64 },
  },
  {
    id: "swin2sr-2x",
    task: "upscale",
    label: "Swin2SR 2× (photo)",
    blurb: "photos · sharp and clean · slow on CPU",
    repo: "Xenova/swin2SR-classical-sr-x2-64",
    files: { webgpu: { file: "model_fp16.onnx", mb: 32.4 }, wasm: { file: "model_quantized.onnx", mb: 21.5 } },
    license: "Apache-2.0",
    card: "https://huggingface.co/Xenova/swin2SR-classical-sr-x2-64",
    scale: 2,
    pad: 8,
    tile: { webgpu: 192, wasm: 96 },
  },
  {
    id: "swin2sr-4x",
    task: "upscale",
    label: "Swin2SR 4× (photo)",
    blurb: "real-world photos, removes noise · slow on CPU",
    repo: "Xenova/swin2SR-realworld-sr-x4-64-bsrgan-psnr",
    files: { webgpu: { file: "model_fp16.onnx", mb: 32.4 }, wasm: { file: "model_quantized.onnx", mb: 21.4 } },
    license: "Apache-2.0",
    card: "https://huggingface.co/Xenova/swin2SR-realworld-sr-x4-64-bsrgan-psnr",
    scale: 4,
    pad: 8,
    tile: { webgpu: 128, wasm: 64 },
  },
];

export const MODEL_BY_ID = new Map(MODELS.map((m) => [m.id, m]));

export const DEFAULT_MODEL_HOST = "https://huggingface.co";

export function modelsFor(task: AiTask): ModelSpec[] {
  return MODELS.filter((m) => m.task === task);
}

export function modelFile(m: ModelSpec, backend: AiBackend) {
  return m.files[backend] ?? null;
}

export function modelUrl(host: string, m: ModelSpec, backend: AiBackend): string | null {
  const f = modelFile(m, backend);
  if (!f) return null;
  return `${host.replace(/\/+$/, "")}/${m.repo}/resolve/main/onnx/${f.file}`;
}
