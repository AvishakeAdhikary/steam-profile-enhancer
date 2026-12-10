import type { Adjust, PostFx } from "./types";

export interface Look {
  id: string;
  label: string;
  group: "basic" | "film" | "mood" | "neon" | "retro" | "duotone";
  fx: Partial<Omit<PostFx, "adjust">> & { adjust?: Partial<Adjust> };
}

/** 42 colour looks. Each is a partial post-fx recipe blended in by `lookAmount`. */
export const LOOKS: Look[] = [
  { id: "original", label: "Original", group: "basic", fx: {} },
  { id: "bw", label: "B&W", group: "basic", fx: { adjust: { saturation: 0 } } },
  { id: "brighter", label: "Brighter", group: "basic", fx: { adjust: { brightness: 0.08, gamma: 0.9 } } },
  { id: "contrast", label: "Contrast", group: "basic", fx: { adjust: { contrast: 1.3 } } },
  { id: "soft", label: "Soft", group: "basic", fx: { adjust: { contrast: 0.85, saturation: 0.9, brightness: 0.03 } } },
  { id: "vivid", label: "Vivid", group: "basic", fx: { adjust: { saturation: 1.45, contrast: 1.1 } } },
  { id: "crisp", label: "Crisp", group: "basic", fx: { sharpen: 0.6, adjust: { contrast: 1.08 } } },
  { id: "warm", label: "Warm", group: "basic", fx: { adjust: { temperature: 0.5 } } },
  { id: "cool", label: "Cool", group: "basic", fx: { adjust: { temperature: -0.5 } } },
  { id: "sepia", label: "Sepia", group: "film", fx: { duoA: "#2b1a0e", duoB: "#f1dcb4", duoMix: 0.85 } },
  { id: "vintage", label: "Vintage", group: "film", fx: { adjust: { saturation: 0.7, contrast: 0.9, temperature: 0.35, brightness: 0.03 }, vignette: 0.35, grain: 0.25 } },
  { id: "faded", label: "Faded", group: "film", fx: { adjust: { contrast: 0.75, brightness: 0.08, saturation: 0.8 } } },
  { id: "film", label: "Film", group: "film", fx: { adjust: { contrast: 1.1, saturation: 0.9, temperature: 0.1 }, grain: 0.3, vignette: 0.2 } },
  { id: "polaroid", label: "Polaroid", group: "film", fx: { adjust: { contrast: 0.9, brightness: 0.06, temperature: 0.2, tint: -0.15 }, vignette: 0.15 } },
  { id: "lomo", label: "Lomo", group: "film", fx: { adjust: { saturation: 1.3, contrast: 1.25 }, vignette: 0.6 } },
  { id: "noir", label: "Noir", group: "film", fx: { adjust: { saturation: 0, contrast: 1.5, brightness: -0.05 }, vignette: 0.5, grain: 0.2 } },
  { id: "teal-orange", label: "Teal & Orange", group: "mood", fx: { duoA: "#0b3c49", duoB: "#ffb56b", duoMix: 0.35, adjust: { contrast: 1.1 } } },
  { id: "moody", label: "Moody", group: "mood", fx: { adjust: { saturation: 0.7, contrast: 1.15, brightness: -0.06, temperature: -0.2 }, vignette: 0.4 } },
  { id: "dramatic", label: "Dramatic", group: "mood", fx: { adjust: { contrast: 1.45, saturation: 0.8 }, vignette: 0.45 } },
  { id: "night", label: "Night", group: "mood", fx: { adjust: { brightness: -0.12, temperature: -0.6, saturation: 0.7 }, vignette: 0.3 } },
  { id: "dreamy", label: "Dreamy", group: "mood", fx: { bloom: 0.6, adjust: { contrast: 0.9, brightness: 0.05 } } },
  { id: "sunset", label: "Sunset", group: "mood", fx: { adjust: { temperature: 0.7, tint: 0.2, saturation: 1.2 } } },
  { id: "pastel", label: "Pastel", group: "mood", fx: { adjust: { saturation: 0.6, brightness: 0.1, contrast: 0.85 } } },
  { id: "ice", label: "Ice", group: "mood", fx: { adjust: { temperature: -0.8, saturation: 0.8, brightness: 0.05 } } },
  { id: "gold", label: "Gold", group: "mood", fx: { duoA: "#2a1600", duoB: "#ffd36b", duoMix: 0.55 } },
  { id: "blood", label: "Blood", group: "mood", fx: { duoA: "#0a0000", duoB: "#ff2a2a", duoMix: 0.7, adjust: { contrast: 1.2 } } },
  { id: "cyberpunk", label: "Cyberpunk", group: "neon", fx: { duoA: "#1b0033", duoB: "#00f0ff", duoMix: 0.45, adjust: { saturation: 1.4, contrast: 1.15, tint: 0.3 }, bloom: 0.3 } },
  { id: "vaporwave", label: "Vaporwave", group: "neon", fx: { duoA: "#2d0b5a", duoB: "#ff7ad9", duoMix: 0.5, adjust: { saturation: 1.2 } } },
  { id: "neon", label: "Neon", group: "neon", fx: { adjust: { saturation: 1.7, contrast: 1.2 }, bloom: 0.5 } },
  { id: "matrix", label: "Matrix", group: "neon", fx: { duoA: "#000600", duoB: "#58e666", duoMix: 0.85, scanlines: 0.25 } },
  { id: "signal", label: "Signal red", group: "neon", fx: { duoA: "#080606", duoB: "#fb2c36", duoMix: 0.75, bloom: 0.25 } },
  { id: "phosphor", label: "Phosphor", group: "neon", fx: { duoA: "#040704", duoB: "#7cef83", duoMix: 0.85, scanlines: 0.35, bloom: 0.2 } },
  { id: "vhs", label: "VHS", group: "retro", fx: { rgbSplit: 0.35, scanlines: 0.35, grain: 0.3, adjust: { saturation: 1.15, contrast: 0.95 } } },
  { id: "crt", label: "CRT", group: "retro", fx: { scanlines: 0.6, vignette: 0.45, bloom: 0.25, rgbSplit: 0.15 } },
  { id: "glitch", label: "Glitch", group: "retro", fx: { glitch: 0.5, rgbSplit: 0.4 } },
  { id: "retro", label: "Retro poster", group: "retro", fx: { posterize: 0.6, grain: 0.2, adjust: { saturation: 1.2 } } },
  { id: "8bit", label: "8-bit", group: "retro", fx: { pixelate: 0.35, posterize: 0.7 } },
  { id: "infrared", label: "Infrared", group: "retro", fx: { adjust: { hue: 180, saturation: 1.3 } } },
  { id: "duo-red", label: "Duotone red", group: "duotone", fx: { duoA: "#14000a", duoB: "#ff4d5e", duoMix: 1 } },
  { id: "duo-blue", label: "Duotone blue", group: "duotone", fx: { duoA: "#020a26", duoB: "#5fc8ff", duoMix: 1 } },
  { id: "duo-purple", label: "Duotone purple", group: "duotone", fx: { duoA: "#12002a", duoB: "#d58bff", duoMix: 1 } },
  { id: "duo-green", label: "Duotone green", group: "duotone", fx: { duoA: "#001a0a", duoB: "#a6ff8f", duoMix: 1 } },
];

export const LOOK_BY_ID = new Map(LOOKS.map((l) => [l.id, l]));
