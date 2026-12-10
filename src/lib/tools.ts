export type ToolGroup = "showcase" | "design" | "profile" | "text" | "media" | "library";

export interface ToolDef {
  id: string;
  href: string;
  title: string;
  short: string;
  group: ToolGroup;
  desc: string;
  keywords: string;
  badge?: string;
}

export const GROUPS: { id: ToolGroup; label: string; n: string }[] = [
  { id: "showcase", label: "Showcase makers", n: "01" },
  { id: "design", label: "Design", n: "02" },
  { id: "profile", label: "Profile", n: "03" },
  { id: "text", label: "Text", n: "04" },
  { id: "media", label: "Media utilities", n: "05" },
  { id: "library", label: "Library & help", n: "06" },
];

export const TOOLS: ToolDef[] = [
  { id: "workshop", href: "/workshop/", title: "Workshop Showcase Studio", short: "Workshop", group: "showcase", desc: "Two workshop showcases × tiers 1–3. Span, per-row, per-cell, long, squares and manga-strip modes with gap-aware slicing.", keywords: "workshop long rows tier squares manga strip split 5 parts", badge: "flagship" },
  { id: "artwork", href: "/artwork/", title: "Artwork Showcase", short: "Artwork", group: "showcase", desc: "506 + 100 split from one source, long mode, shortened side column.", keywords: "artwork 506 100 split side" },
  { id: "featured", href: "/featured/", title: "Featured Artwork", short: "Featured", group: "showcase", desc: "One 630px-wide image or GIF of any height.", keywords: "featured artwork 630 long" },
  { id: "screenshot", href: "/screenshot/", title: "Screenshot Showcase", short: "Screenshot", group: "showcase", desc: "506 + 100 pair laid out for the screenshot showcase.", keywords: "screenshot showcase" },
  { id: "video-showcase", href: "/video-showcase/", title: "Video Showcase", short: "Video", group: "showcase", desc: "GIF pair for the video showcase slot (main + side).", keywords: "video showcase youtube gif" },
  { id: "guide-cover", href: "/guide-cover/", title: "Favorite Guide Cover", short: "Guide cover", group: "showcase", desc: "Animated guide preview image (≤ 2 MB) + styled title and padded description.", keywords: "guide favorite cover template" },
  { id: "designer", href: "/designer/", title: "Profile Designer", short: "Designer", group: "design", desc: "Layered editor: characters, chroma key, masks, animated text, particles, frames, 42 looks — export to any showcase.", keywords: "designer layers effects text particles weather animate", badge: "new" },
  { id: "character", href: "/character/", title: "Character on Background", short: "Character", group: "design", desc: "Key out a green/solid backdrop and place a character over any background.", keywords: "chroma key green screen character background remove" },
  { id: "background", href: "/background/", title: "Background Cutter", short: "Bg cutter", group: "design", desc: "Cut a profile background into seamless showcase pieces aligned to the real profile.", keywords: "background cutter crop points shop seamless steam.design" },
  { id: "remove-bg", href: "/remove-bg/", title: "Remove Background (AI)", short: "Remove bg", group: "design", desc: "On-device AI cut-outs for images, GIFs and video. Transparent, colour or blurred background, batch.", keywords: "remove background ai cutout matte transparent segment", badge: "ai" },
  { id: "depth", href: "/depth/", title: "3D Parallax (AI depth)", short: "3D parallax", group: "design", desc: "Estimate depth from one picture and animate it in 3D. Depth map and point-cloud export.", keywords: "depth 3d parallax ai 2.5d point cloud ply animate still", badge: "ai" },
  { id: "preview", href: "/preview/", title: "Profile Preview", short: "Preview", group: "profile", desc: "Full Steam profile mock-up with every showcase type, two workshop showcases and tiers. PNG / video export.", keywords: "preview mockup profile mock video record", badge: "live" },
  { id: "planner", href: "/planner/", title: "Level & Points Planner", short: "Planner", group: "profile", desc: "Showcase slots by level, Steam Points cost of your layout, XP to next level, profile score.", keywords: "level xp points cost slots planner calculator" },
  { id: "avatar", href: "/avatar/", title: "Avatar Studio", short: "Avatar", group: "profile", desc: "Crop avatars (184/64/32) with frame preview, multi-site sizes and animated crops.", keywords: "avatar crop frame discord" },
  { id: "info-box", href: "/text/info-box/", title: "Custom Info Box", short: "Info box", group: "text", desc: "120 templates (12 layouts × 10 themes), BBCode live preview, counter.", keywords: "info box bbcode template custom text" },
  { id: "center", href: "/text/center/", title: "Text Centering", short: "Center", group: "text", desc: "Center lines inside showcase boxes with Unicode padding; invisible titles.", keywords: "center text invisible title space" },
  { id: "name", href: "/text/name/", title: "Nickname Fonts", short: "Name fonts", group: "text", desc: "40+ Unicode styles, decorative frames, 32-char counter, invisible name.", keywords: "nickname name font unicode fancy" },
  { id: "about", href: "/text/about/", title: "About Me Templates", short: "About me", group: "text", desc: "Summary templates with dividers, symbols and BBCode.", keywords: "about me summary template" },
  { id: "text-art", href: "/text/art/", title: "Text Art", short: "Text art", group: "text", desc: "Image → braille / ASCII / block art fitted to Steam's width.", keywords: "ascii braille dot art text art" },
  { id: "guide-editor", href: "/text/guide/", title: "Guide Editor", short: "Guide editor", group: "text", desc: "Write Steam guides in BBCode with a Steam-style preview.", keywords: "guide bbcode editor write" },
  { id: "achievement-word", href: "/text/achievement-word/", title: "Achievement Word", short: "Ach. word", group: "text", desc: "Plan a 7-letter word with letter-shaped achievement icons.", keywords: "achievement word letters spell" },
  { id: "convert", href: "/convert/", title: "Converter", short: "Convert", group: "media", desc: "Any input → GIF / MP4 / WebM / PNG / JPG / WebP / APNG. Trim, crop, rotate, speed, reverse, frames.", keywords: "convert video gif mp4 webm png jpg webp apng frames sprite" },
  { id: "optimizer", href: "/optimizer/", title: "GIF Optimizer", short: "Optimizer", group: "media", desc: "Fit under 5 MB or any size. Batch, before/after compare, never bigger.", keywords: "optimize compress gif 5mb size" },
  { id: "loop", href: "/loop/", title: "Seamless Loop", short: "Loop", group: "media", desc: "Find the best loop point, crossfade or ping-pong.", keywords: "loop seamless boomerang crossfade" },
  { id: "hexfix", href: "/hexfix/", title: "Hex Fix", short: "Hex fix", group: "media", desc: "Unlimited batch 0x21 fix so Steam keeps GIFs animated.", keywords: "hex fix 21 byte gif frozen" },
  { id: "upscale", href: "/upscale/", title: "Upscale", short: "Upscale", group: "media", desc: "Upscale stills, GIFs and video: on-device AI (anime and photo models) or classic smooth / pixel-art.", keywords: "upscale enlarge pixel art sharpen ai super resolution", badge: "ai" },
  { id: "library", href: "/library/", title: "Library", short: "Library", group: "library", desc: "Saved projects, presets and recent files. Import/export .spe.", keywords: "library projects saved presets spe" },
  { id: "kit", href: "/kit/", title: "Whole-profile Kit", short: "Kit", group: "library", desc: "Assign files to every showcase and export one ZIP for the whole profile.", keywords: "kit whole profile batch zip all" },
  { id: "backgrounds", href: "/backgrounds/", title: "Backgrounds", short: "Backgrounds", group: "library", desc: "Browse Points Shop backgrounds (via the SPE extension or your proxy) and cut them.", keywords: "backgrounds points shop browse catalogue" },
  { id: "guide", href: "/guide/", title: "Upload Guide", short: "Guide", group: "library", desc: "Step-by-step upload guides, troubleshooting and Steam changes.", keywords: "guide help upload console troubleshooting" },
  { id: "gallery", href: "/gallery/", title: "Community Gallery", short: "Gallery", group: "library", desc: "Designs shared by other people: open one in its tool, remix it, or share your own.", keywords: "gallery community share templates remix submit", badge: "new" },
  { id: "uploader", href: "/uploader/", title: "Uploader Extension", short: "Uploader", group: "library", desc: "Browser extension that uploads your files to Steam in order. Drop a kit zip to queue it. Also powers profile import.", keywords: "extension upload automatic workshop artwork queue chrome firefox zip", badge: "new" },
  { id: "connect", href: "/connect/", title: "Connect to Steam", short: "Connect", group: "library", desc: "Import your profile and browse the Points Shop: three ways to connect, from one click to your own free proxy.", keywords: "connect import profile proxy cloudflare worker extension steam login", badge: "new" },
  { id: "settings", href: "/settings/", title: "Settings", short: "Settings", group: "library", desc: "Engine (GPU/CPU), theme, budget, proxy, storage.", keywords: "settings engine gpu cpu theme proxy storage" },
];

export const TOOL_BY_ID = new Map(TOOLS.map((t) => [t.id, t]));
