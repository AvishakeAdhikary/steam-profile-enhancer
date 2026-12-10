import Link from "next/link";
import { TOOL_BY_ID } from "@/lib/tools";
import { relatedTools, TOOL_SEO, toolJsonLd } from "@/lib/seo";
import { ToolDemo } from "@/components/home/demos";

export function JsonLd({ data }: { data: unknown }) {
  // "<" is escaped so the payload can never close the script element
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

/** Plain-language summary + related tools, rendered under every tool (helps people and search engines). */
export function ToolAbout({ id }: { id: string }) {
  const t = TOOL_BY_ID.get(id);
  const s = TOOL_SEO[id];
  if (!t || !s) return null;
  const related = relatedTools(id);
  return (
    <section aria-labelledby="about-tool" className="mt-16 border-t border-border pt-8">
      <JsonLd data={toolJsonLd(id)} />
      <div className="grid gap-8 lg:grid-cols-[1fr_minmax(0,22rem)]">
        <div>
          <p className="font-hud text-[10px] uppercase tracking-widest text-signal">{"// about this tool"}</p>
          <h2 id="about-tool" className="mt-2 text-lg font-bold">{s.title}</h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">{s.about}</p>
          <p className="mt-3 font-hud text-[11px] uppercase tracking-wider text-subtle">
            <span className="text-success">●</span> free · no sign-up · no watermark · your files stay on your device
          </p>
        </div>
        {related.length > 0 && (
          <nav aria-label="Related tools">
            <p className="font-hud text-[10px] uppercase tracking-widest text-subtle">{"// works well with"}</p>
            <ul className="mt-2 grid grid-cols-2 gap-2">
              {related.map((r) => (
                <li key={r.id}>
                  <Link href={r.href} className="group block overflow-hidden rounded-md border border-border bg-card transition-colors hover:border-signal/60">
                    <ToolDemo id={r.id} className="pointer-events-none" />
                    <span className="block truncate px-2 py-1.5 text-xs font-semibold group-hover:text-signal">{r.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </section>
  );
}
