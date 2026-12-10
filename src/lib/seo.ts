import type { Metadata } from "next";
import { TOOL_BY_ID, TOOLS, type ToolDef } from "./tools";

/** Public address of the deployed site (no trailing slash). */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://avishakeadhikary.github.io/steam-profile-enhancer").replace(/\/$/, "");
export const SITE_NAME = "Steam Profile Enhancer";
export const REPO_URL = "https://github.com/AvishakeAdhikary/steam-profile-enhancer";

interface ToolSeo {
  /** <title> text: what people search for, not our internal name. */
  title: string;
  /** Meta description, ≤ 160 characters. */
  meta: string;
  /** Longer plain-language explanation shown under the tool. */
  about: string;
  related: string[];
}

export const TOOL_SEO: Record<string, ToolSeo> = {
  workshop: {
    title: "Animated Steam Workshop Showcase Maker (Tiers 1–3)",
    meta: "Turn any video, GIF or image into an animated Steam workshop showcase. Tiers 1–3, two showcases, long mode, auto-fit under 5 MB and hex fix. Free.",
    about: "Drop a clip and the studio cuts it into the 5, 10 or 15 parts a workshop showcase needs, with Steam's real gaps so the picture lines up across cells. Pick span, per-row, per-cell, long, squares or manga-strip mode, then download a ZIP with every file named in upload order, already under 5 MB and hex fixed.",
    related: ["preview", "artwork", "optimizer", "uploader"],
  },
  artwork: {
    title: "Steam Artwork Showcase Maker (506 + 100 split)",
    meta: "Split one image or GIF into Steam's 506 px and 100 px artwork showcase pieces. Long artwork mode, auto-fit under 5 MB, hex fix. Free, no watermark.",
    about: "The artwork showcase shows a large 506 px image next to a narrow 100 px one. This tool cuts both from a single source so they read as one picture, supports long (tall) artwork, can shorten the side column and fits each file under Steam's 5 MB limit.",
    related: ["featured", "workshop", "screenshot", "hexfix"],
  },
  featured: {
    title: "Steam Featured Artwork Showcase Maker (630 px)",
    meta: "Make a 630 px wide featured artwork showcase for Steam from any video, GIF or image. Long mode, animated, auto-fit under 5 MB. Free and private.",
    about: "Featured artwork is one wide image across the whole showcase. Export a 630 px GIF or still of any height, including extra-long artwork, with the size meter keeping it under Steam's limit.",
    related: ["artwork", "workshop", "optimizer", "preview"],
  },
  screenshot: {
    title: "Steam Screenshot Showcase Maker",
    meta: "Lay out a Steam screenshot showcase: a 506 + 100 pair cut from one image or GIF, auto-fit and hex fixed. Free, runs in your browser.",
    about: "The screenshot showcase uses the same 506 + 100 split as artwork. This tool cuts the pair and names the files for screenshot uploads, including the tall long-screenshot variant.",
    related: ["artwork", "video-showcase", "uploader", "preview"],
  },
  "video-showcase": {
    title: "Steam Video Showcase GIF Maker",
    meta: "Create the main and side GIFs for Steam's video showcase slot from any clip. Auto-fit under 5 MB, frame-synced, hex fixed. Free.",
    about: "Fill the video showcase with a frame-synced GIF pair cut from one clip, so the two parts play together like one video.",
    related: ["artwork", "convert", "loop", "optimizer"],
  },
  "guide-cover": {
    title: "Steam Favorite Guide Showcase Cover Maker",
    meta: "Design an animated cover for the Favorite Guide showcase, kept under Steam's 2 MB guide limit, plus a styled title and padded description.",
    about: "Guide covers have a tighter 2 MB limit. Pick a square, banner or long-strip template, add a Unicode-styled title and get a description padded to Steam's width so the layout stays tidy.",
    related: ["guide-editor", "center", "optimizer", "preview"],
  },
  designer: {
    title: "Steam Profile Designer: layers, effects and animated text",
    meta: "Design animated Steam showcases with layers, chroma key, masks, particles, animated text and 42 colour looks, then export to every showcase. Free.",
    about: "A layered editor for building showcase art from scratch: put a character on a background, key out green screens, paint masks, add falling snow or sakura petals, neon or glitch text and frames, then export straight to workshop, artwork, featured or guide layouts.",
    related: ["character", "background", "remove-bg", "gallery"],
  },
  character: {
    title: "Put a Character on a Background (green screen) for Steam",
    meta: "Key out a green, blue or solid backdrop and place an animated character over any background for your Steam showcase. Free and in-browser.",
    about: "Drop a character clip on a green or solid backdrop, remove it with soft edges and place the character over any background, ready to export to a showcase.",
    related: ["designer", "remove-bg", "background", "workshop"],
  },
  background: {
    title: "Steam Background Cutter: seamless showcase pieces",
    meta: "Cut a Steam profile background into showcase pieces that line up with the real profile. Static PNG or animated GIF, up to 6 showcases. Free.",
    about: "Make your showcases look like windows into your profile background. Stack up to six showcases in profile order, drag their heights, and the cutter exports pieces aligned to the 1920 px profile, animated if the background is.",
    related: ["backgrounds", "preview", "workshop", "avatar"],
  },
  "remove-bg": {
    title: "Remove Background from Image, GIF or Video (AI, free)",
    meta: "Remove the background from photos, GIFs and videos with on-device AI. Transparent, colour or blurred background, batch. Nothing is uploaded.",
    about: "An AI model runs on your own GPU (or CPU) to cut people and objects out of stills, animated GIFs and short videos. Choose a transparent, solid or blurred background and process files in batches. The model downloads once and your files never leave the device.",
    related: ["designer", "character", "depth", "upscale"],
  },
  depth: {
    title: "3D Parallax Photo Maker (AI depth map)",
    meta: "Turn one picture into an animated 3D parallax GIF using an on-device AI depth model. Export the depth map and a point cloud too. Free.",
    about: "Estimate depth from a single image and move a virtual camera through it for a 2.5D effect. Export the animation for a showcase, the depth map as an image, or a PLY point cloud.",
    related: ["remove-bg", "designer", "upscale", "featured"],
  },
  preview: {
    title: "Steam Profile Preview & Mock-up (every showcase)",
    meta: "See your Steam profile before uploading: every showcase type, two workshop showcases with tiers, avatar frame, badges. Export PNG or video.",
    about: "A full Steam profile mock-up built from Steam's real layout, so you can check how showcases line up before you upload anything. Reorder showcases, add your avatar and frame, and record a PNG or a short video to share.",
    related: ["workshop", "planner", "background", "kit"],
  },
  planner: {
    title: "Steam Level, XP and Showcase Slot Calculator",
    meta: "Work out how many Steam showcase slots your level unlocks, the XP to your next level and the Points Shop cost of your profile layout.",
    about: "See which level you need for each extra showcase, how much XP and how many badges that takes, and what your profile layout costs in Steam Points, with a checklist that scores the profile.",
    related: ["preview", "kit", "guide", "backgrounds"],
  },
  avatar: {
    title: "Steam Avatar Cropper (184, 64, 32 px) with frame preview",
    meta: "Crop a static or animated avatar for Steam with live 184, 64 and 32 px previews and avatar-frame preview, plus Discord and other sizes. Free.",
    about: "Position and zoom your avatar while watching the three sizes Steam shows, with an avatar frame on top. Export animated crops from GIFs or videos and extra sizes for other sites.",
    related: ["preview", "background", "remove-bg", "convert"],
  },
  "info-box": {
    title: "Steam Custom Info Box Templates & BBCode Editor",
    meta: "120 Custom Info Box templates for Steam with a live BBCode preview on your background and a character counter. Copy and paste, free.",
    about: "Pick one of 12 layouts in 10 colour themes, edit it with a live Steam-style BBCode preview and copy the text straight into your Custom Info Box.",
    related: ["about", "center", "name", "text-art"],
  },
  center: {
    title: "Center Text in Steam Showcases (invisible padding)",
    meta: "Center lines of text inside Steam showcase boxes with invisible Unicode padding, and make invisible showcase titles. Free copy-paste tool.",
    about: "Steam has no centre tag in most showcases. This tool measures each line with Steam's font widths and pads it with invisible characters so it sits in the middle, and gives you a blank title.",
    related: ["info-box", "name", "about", "guide-cover"],
  },
  name: {
    title: "Steam Nickname Fonts & Fancy Name Generator",
    meta: "40+ fancy Unicode fonts and 30+ decorative frames for your Steam name, with a 32-character counter and an invisible name option.",
    about: "Type your name and copy it in bold script, double-struck, small caps and dozens of other Unicode styles, wrapped in decorative frames, with a counter so it fits Steam's 32-character limit.",
    related: ["center", "info-box", "about", "text-art"],
  },
  about: {
    title: "Steam About Me / Summary Templates",
    meta: "Copy-paste Steam profile summary templates with dividers, symbols and BBCode. Free, with a live preview.",
    about: "Ready-made About Me layouts with dividers and symbols that you can edit and preview in Steam's style before pasting into your profile summary.",
    related: ["info-box", "name", "center", "text-art"],
  },
  "text-art": {
    title: "Image to Text Art for Steam (braille, ASCII, blocks)",
    meta: "Convert any picture into braille, ASCII or block text art sized to Steam's comment and showcase width. Free, copy and paste.",
    about: "Turn an image into text art made of braille dots, ASCII characters or blocks, sized so it doesn't wrap in Steam's info box, comments or guides.",
    related: ["info-box", "about", "name", "center"],
  },
  "guide-editor": {
    title: "Steam Guide BBCode Editor with Live Preview",
    meta: "Write Steam guides in BBCode with a live Steam-style preview, headings, lists, tables and spoilers. Free and offline.",
    about: "A comfortable editor for Steam guides: toolbar buttons for every BBCode tag and a preview that looks like the guide page.",
    related: ["guide-cover", "info-box", "center", "about"],
  },
  "achievement-word": {
    title: "Steam Achievement Showcase Word Planner",
    meta: "Spell a 7-letter word in your Steam achievement showcase by finding achievements whose icons look like letters.",
    about: "Plan a word across the seven achievement slots by searching for games with letter-shaped achievement icons.",
    related: ["planner", "preview", "name", "info-box"],
  },
  convert: {
    title: "Video to GIF Converter (MP4, WebM, MOV → GIF, PNG, WebP)",
    meta: "Convert MP4, MOV, WebM, MKV and 30+ formats to GIF, MP4, WebM, PNG, JPG, WebP or APNG. Trim, crop, rotate, speed and reverse. Free, private.",
    about: "Convert between video and image formats entirely in the browser: trim, crop, rotate, change speed, reverse, extract frames or build a sprite sheet. Width presets match Steam's showcase sizes.",
    related: ["optimizer", "loop", "upscale", "hexfix"],
  },
  optimizer: {
    title: "GIF Compressor: fit any GIF under 5 MB for Steam",
    meta: "Compress GIFs to fit under Steam's 5 MB limit or any size you choose. Batch, before/after compare, and never larger than the original. Free.",
    about: "Set a target size and the optimizer searches colours, frame rate, dithering and scale to hit it with the best quality. Compare before and after, batch many files, and keep the original if it can't do better.",
    related: ["hexfix", "convert", "loop", "workshop"],
  },
  loop: {
    title: "Seamless GIF Loop Maker",
    meta: "Make videos and GIFs loop seamlessly: find the best loop point automatically, then crossfade or ping-pong. Free and in-browser.",
    about: "Finds the frames where a clip matches itself best and cuts there, with an optional crossfade or ping-pong so showcase animations don't jump when they restart.",
    related: ["convert", "optimizer", "workshop", "video-showcase"],
  },
  hexfix: {
    title: "Steam GIF Hex Fix (stop GIFs freezing) — unlimited batch",
    meta: "Fix GIFs that freeze or show as one frame after uploading to Steam. Batch hex fix with no file limit and a validation report. Free.",
    about: "Steam can flatten animated artwork into a single frame. Changing the file's last byte to 0x21 keeps it animated. This tool does that for as many files as you like and checks each one.",
    related: ["optimizer", "artwork", "workshop", "guide"],
  },
  upscale: {
    title: "AI Image & GIF Upscaler (anime and photo models)",
    meta: "Upscale images, GIFs and videos 2× or 4× with on-device AI models for anime and photos, or classic smooth and pixel-art scaling. Free.",
    about: "Make small art sharp enough for showcases. AI super-resolution runs on your GPU with separate anime and photo models, and classic Lanczos and pixel-art scalers handle every frame of a GIF or video.",
    related: ["remove-bg", "convert", "optimizer", "depth"],
  },
  library: {
    title: "Project Library",
    meta: "Your saved Steam Profile Enhancer projects, presets and recent files, stored in your browser. Import and export .spe files.",
    about: "Everything you make is saved in your browser. Open, duplicate or delete projects and move them between devices as .spe files.",
    related: ["gallery", "kit", "settings", "designer"],
  },
  kit: {
    title: "Whole Steam Profile Kit (all showcases in one ZIP)",
    meta: "Assign files to every Steam showcase, apply one style to all and export the whole profile as one ZIP in upload order. Free.",
    about: "Plan the whole profile at once: assign up to 30 files to showcases, share a style across them and download one ZIP with folders and files numbered in upload order.",
    related: ["preview", "workshop", "uploader", "planner"],
  },
  backgrounds: {
    title: "Steam Points Shop Background Browser",
    meta: "Browse Steam Points Shop profile backgrounds, filter animated or static, and cut them into showcases or open them in the designer.",
    about: "Search Points Shop backgrounds through your own proxy, filter by type and colour and send one straight to the background cutter.",
    related: ["background", "designer", "preview", "planner"],
  },
  guide: {
    title: "How to Upload Steam Showcases (workshop, artwork, guides)",
    meta: "Step-by-step guides for uploading workshop, artwork, featured and guide showcases to Steam, plus fixes for frozen GIFs and size errors.",
    about: "Clear instructions for each showcase type, the level and slot rules, and troubleshooting for files over 5 MB, frozen GIFs, 'no valid items' and recent Steam changes.",
    related: ["uploader", "hexfix", "optimizer", "planner"],
  },
  gallery: {
    title: "Community Gallery of Steam Showcase Designs",
    meta: "Free Steam showcase designs shared by the community. Open one in the editor, swap in your own picture or name, and export.",
    about: "Designs made with Steam Profile Enhancer and shared under free licences. Open any of them in the tool that made it, remix it and export, or share your own.",
    related: ["designer", "library", "workshop", "preview"],
  },
  uploader: {
    title: "Steam Showcase Uploader Extension (Chrome, Firefox)",
    meta: "A free browser extension that uploads your showcase files to Steam in the right order. Drop a kit zip to queue it. Chrome, Edge, Firefox.",
    about: "Send an export to the extension, or drop a kit zip or loose GIFs on this page, and it fills Steam's upload form for each file in turn and moves on once Steam confirms. You still tick Steam's agreement yourself. It also lets SPE read public profiles and the Points Shop, so profile import needs no proxy.",
    related: ["kit", "connect", "guide", "artwork"],
  },
  connect: {
    title: "Import Your Steam Profile: Connect SPE to Steam",
    meta: "Three ways to let Steam Profile Enhancer read your public Steam profile and the Points Shop: the free extension, pasting your page, or your own free Cloudflare proxy.",
    about: "Steam doesn't let other websites read its pages, so profile import and the Backgrounds browser need a helper. The easiest is the SPE extension. With no install, you can paste your profile page's source. For full control, you can run your own free Cloudflare Worker with the step-by-step guide on this page, no command line needed.",
    related: ["preview", "backgrounds", "uploader", "settings"],
  },
  settings: {
    title: "Settings",
    meta: "Choose GPU or CPU rendering, theme, default size budget and proxy, and manage storage for Steam Profile Enhancer.",
    about: "Switch the render engine, theme and size budget, set an optional proxy and see or clear what the app stores.",
    related: ["library", "guide", "workshop", "preview"],
  },
};

const ogImage = (id: string) => ({ url: `og/${id}.jpg`, width: 1200, height: 630, alt: id === "home" ? SITE_NAME : `${TOOL_BY_ID.get(id)?.title} · ${SITE_NAME}` });

/** Page metadata for a tool route: title, description, canonical URL and social cards. */
export function toolMetadata(id: string): Metadata {
  const t = TOOL_BY_ID.get(id);
  const s = TOOL_SEO[id];
  if (!t || !s) throw new Error(`no SEO entry for tool ${id}`);
  const path = t.href.replace(/^\//, "");
  return {
    title: s.title,
    description: s.meta,
    keywords: [...new Set(["steam", "steam profile", ...t.keywords.split(" ").filter((k) => k.length > 2)])],
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: SITE_NAME, url: path, title: `${s.title} · ${SITE_NAME}`, description: s.meta, images: [ogImage(id)] },
    twitter: { card: "summary_large_image", title: s.title, description: s.meta, images: [ogImage(id).url] },
  };
}

export const homeOg = ogImage("home");

export function relatedTools(id: string): ToolDef[] {
  return (TOOL_SEO[id]?.related ?? []).map((r) => TOOL_BY_ID.get(r)).filter((t): t is ToolDef => !!t);
}

export const toolUrl = (t: ToolDef) => `${SITE_URL}${t.href}`;

/** schema.org description of one tool page. */
export function toolJsonLd(id: string) {
  const t = TOOL_BY_ID.get(id)!;
  const s = TOOL_SEO[id];
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: t.title,
      url: toolUrl(t),
      description: s.meta,
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Any (runs in a web browser)",
      browserRequirements: "Requires a modern browser with JavaScript",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      image: `${SITE_URL}/og/${id}.jpg`,
      isPartOf: { "@type": "WebSite", name: SITE_NAME, url: `${SITE_URL}/` },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: SITE_NAME, item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: t.title, item: toolUrl(t) },
      ],
    },
  ];
}

export const ALL_TOOL_IDS = TOOLS.map((t) => t.id);
