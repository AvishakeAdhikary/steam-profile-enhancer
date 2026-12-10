import { GROUPS, TOOLS } from "@/lib/tools";
import { REPO_URL, SITE_URL, TOOL_SEO } from "@/lib/seo";

export const dynamic = "force-static";

/** Plain-text site summary for AI assistants and search tools (https://llmstxt.org). */
export function GET() {
  const lines = [
    "# Steam Profile Enhancer",
    "",
    "> Free, open-source suite of tools for decorating Steam profiles: animated workshop, artwork, featured, screenshot, video and guide showcases, background cutting, a layered designer, on-device AI (background removal, upscaling, depth), a full profile preview, and text and media utilities. Everything runs in the browser; files are not uploaded. No sign-up, no watermark, no limits.",
    "",
    `Source code: ${REPO_URL}`,
    "",
  ];
  for (const g of GROUPS) {
    lines.push(`## ${g.label}`, "");
    for (const t of TOOLS.filter((x) => x.group === g.id)) lines.push(`- [${t.title}](${SITE_URL}${t.href}): ${TOOL_SEO[t.id]?.meta ?? t.desc}`);
    lines.push("");
  }
  return new Response(lines.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8" } });
}
