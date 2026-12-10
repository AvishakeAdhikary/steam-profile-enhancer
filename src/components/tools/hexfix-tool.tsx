"use client";
import { useState } from "react";
import { hexFix, type HexFixStatus } from "@/engine/hexfix";
import { Button, Empty, PageHeader, Panel } from "@/components/ui";
import { Dropzone } from "@/components/ui/dropzone";
import { downloadBlob, zipFiles } from "@/engine/zip";
import { isoDate } from "@/lib/steam/naming";
import { LIMITS } from "@/lib/steam/specs";
import { cn, fmtBytes } from "@/lib/cn";

interface Row {
  name: string;
  size: number;
  status: HexFixStatus;
  format: string;
  bytes: Uint8Array;
  lastBefore: number;
}

const STATUS: Record<HexFixStatus, { label: string; cls: string }> = {
  fixed: { label: "fixed · trailer 3B → 21", cls: "text-success" },
  appended: { label: "fixed · 21 appended", cls: "text-success" },
  already: { label: "already ends in 21", cls: "text-muted-foreground" },
  invalid: { label: "not a GIF / PNG / JPG: unchanged", cls: "text-destructive" },
};

export function HexFixTool() {
  const [rows, setRows] = useState<Row[]>([]);
  const add = async (files: File[]) => {
    const out: Row[] = [];
    for (const f of files) {
      const b = new Uint8Array(await f.arrayBuffer());
      const r = hexFix(b);
      out.push({ name: f.name, size: r.bytes.length, status: r.status, format: r.format, bytes: r.bytes, lastBefore: b[b.length - 1] });
    }
    setRows((r) => [...r, ...out]);
  };
  const ok = rows.filter((r) => r.status !== "invalid");
  const zip = async () => {
    const { blob, name } = await zipFiles(
      ok.map((r) => ({ name: r.name, data: r.bytes })),
      `hexfixed_${ok.length}-files_${isoDate()}.zip`,
    );
    downloadBlob(blob, name);
  };
  return (
    <div>
      <PageHeader n="05.4" title="Hex Fix" prompt="make steam keep your gifs animated · no batch limit">
        {rows.length > 0 && (
          <>
            <Button variant="ghost" size="sm" onClick={() => setRows([])}>
              clear
            </Button>
            <Button variant="primary" size="sm" onClick={zip} disabled={!ok.length}>
              ⤓ zip {ok.length} file{ok.length === 1 ? "" : "s"}
            </Button>
          </>
        )}
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Dropzone onFiles={add} multiple accept="image/gif,image/png,image/jpeg,.gif,.png,.jpg,.jpeg" label="drop any number of GIF / PNG / JPG files" />
          {!rows.length ? (
            <Empty title="nothing here yet">Files are patched in memory: nothing is uploaded, and there is no 5-file limit.</Empty>
          ) : (
            <Panel n="R" title={`report · ${rows.length} file${rows.length > 1 ? "s" : ""}`}>
              <table className="w-full text-left text-xs">
                <thead className="font-hud text-[10px] uppercase tracking-wider text-subtle">
                  <tr>
                    <th className="py-1.5">file</th>
                    <th>type</th>
                    <th>size</th>
                    <th>last byte</th>
                    <th>result</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className="border-t border-border">
                      <td className="max-w-[16rem] truncate py-1.5 pr-2">{r.name}</td>
                      <td className="uppercase">{r.format}</td>
                      <td className={cn(r.size > LIMITS.uploadBytes && "text-destructive")}>{fmtBytes(r.size)}</td>
                      <td className="font-mono">
                        {r.lastBefore.toString(16).padStart(2, "0").toUpperCase()} → {r.bytes[r.bytes.length - 1].toString(16).padStart(2, "0").toUpperCase()}
                      </td>
                      <td className={STATUS[r.status].cls}>{STATUS[r.status].label}</td>
                      <td className="text-right">
                        {r.status !== "invalid" && (
                          <button className="text-signal-soft hover:underline" onClick={() => downloadBlob(new Blob([r.bytes as BlobPart]), r.name)}>
                            ⤓
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows.some((r) => r.size > LIMITS.uploadBytes) && <p className="mt-2 text-[11px] text-destructive">Files in red are over Steam&apos;s 5 MB limit. Shrink them with the GIF Optimizer first.</p>}
            </Panel>
          )}
        </div>
        <Panel n="?" title="what this does">
          <div className="space-y-2 text-[12px] leading-relaxed text-muted-foreground">
            <p>
              A GIF file normally ends with the byte <code className="text-foreground">3B</code>. When an animated GIF is uploaded as artwork or workshop content, Steam may turn it into a still image. If the last byte is changed to <code className="text-foreground">21</code>, Steam keeps the original file and it stays animated.
            </p>
            <p>PNG and JPG files get one extra <code className="text-foreground">21</code> byte added at the end, the same trick some upload guides use for still images.</p>
            <p>Every exporter in this app already does this for you. This page is for files made elsewhere. Browsers still open patched files.</p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
