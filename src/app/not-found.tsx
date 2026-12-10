import type { Metadata } from "next";
import Link from "next/link";
import { TOOL_BY_ID } from "@/lib/tools";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  const picks = ["workshop", "artwork", "designer", "background", "preview", "hexfix"].map((id) => TOOL_BY_ID.get(id)!);
  return (
    <div className="mx-auto max-w-2xl py-16">
      <p className="font-mono text-sm text-signal">&gt; 404: nothing here</p>
      <h1 className="mt-3 text-3xl font-extrabold tracking-tight">This page doesn&apos;t exist.</h1>
      <p className="mt-3 text-muted-foreground">The link may be old or mistyped. Here are the tools people open most:</p>
      <ul className="mt-6 grid gap-2 sm:grid-cols-2">
        {picks.map((t) => (
          <li key={t.id}>
            <Link href={t.href} className="block rounded-md border border-border bg-card px-4 py-3 font-semibold hover:border-signal/60 hover:text-signal">{t.title} →</Link>
          </li>
        ))}
      </ul>
      <Link href="/" className="mt-6 inline-block text-sm text-signal underline-offset-4 hover:underline">← all tools</Link>
    </div>
  );
}
