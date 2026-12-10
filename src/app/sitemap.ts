import type { MetadataRoute } from "next";
import { TOOLS } from "@/lib/tools";
import { SITE_URL } from "@/lib/seo";

export const dynamic = "force-static";

const PRIORITY: Record<string, number> = { workshop: 0.9, artwork: 0.9, featured: 0.8, designer: 0.8, background: 0.8, preview: 0.8, hexfix: 0.8, optimizer: 0.8, "remove-bg": 0.8 };

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    { url: `${SITE_URL}/`, lastModified, changeFrequency: "weekly", priority: 1, images: [`${SITE_URL}/og/home.jpg`] },
    ...TOOLS.map((t) => ({
      url: `${SITE_URL}${t.href}`,
      lastModified,
      changeFrequency: t.id === "gallery" ? ("weekly" as const) : ("monthly" as const),
      priority: PRIORITY[t.id] ?? (t.id === "settings" || t.id === "library" ? 0.3 : 0.6),
      images: [`${SITE_URL}/og/${t.id}.jpg`],
    })),
  ];
}
