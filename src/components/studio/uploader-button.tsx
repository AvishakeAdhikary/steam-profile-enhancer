"use client";
import Link from "next/link";
import { useState } from "react";
import type { ZipShowcase } from "@/engine/zip";
import { itemsFromShowcases, queueUpload, STEAM_TYPE_LOCK, UPLOADER_PAGE, useUploader } from "@/lib/extension";
import { Button } from "@/components/ui";
import { toast } from "@/store/toasts";

/** "send to uploader" when the SPE Uploader extension is installed, otherwise a link to get it. */
export function UploaderButton({ project, shows, size = "sm" }: { project: string; shows: () => ZipShowcase[] | Promise<ZipShowcase[]>; size?: "sm" | "md" }) {
  const version = useUploader();
  const [busy, setBusy] = useState<string | null>(null);
  if (!version)
    return (
      <Link href={UPLOADER_PAGE} className="text-[11px] text-subtle underline-offset-2 hover:text-foreground hover:underline" title="a browser extension that uploads every file to Steam in order">
        upload with the extension ↗
      </Link>
    );
  const go = async () => {
    try {
      setBusy("preparing…");
      const items = itemsFromShowcases(project, await shows());
      if (!items.length) return toast.warn("nothing here can be uploaded through the artwork page");
      const n = await queueUpload({ label: project, items }, (d, t) => setBusy(`${d}/${t}`));
      toast.success(`${n} file${n === 1 ? "" : "s"} queued. Steam's upload page is opening in a new tab.`);
      const locked = items.filter((i) => STEAM_TYPE_LOCK.modes.includes(i.mode)).length;
      if (locked) toast.warn(STEAM_TYPE_LOCK.message(locked));
    } catch (e) {
      toast.error(`uploader: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };
  return (
    <Button size={size} onClick={go} disabled={!!busy} title="queue these files in the SPE Uploader extension">
      {busy ? `⇪ ${busy}` : "⇪ send to uploader"}
    </Button>
  );
}
