import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

export const dynamic = "force-static";

/*
 * Note: crawlers only read robots.txt at the root of a host. On a GitHub project page this file lives under
 * the repository path, so it mainly documents the sitemap; submit the sitemap in Search Console as well.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: "/" }], sitemap: `${SITE_URL}/sitemap.xml` };
}
