"use client";
import { useRef, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import type { ShowcaseLayout } from "@/lib/steam/layout";
import { naturalDuration } from "@/engine/scene/types";
import { sourceDuration, useMediaVersion } from "@/store/media";
import { Button, Modal, PageHeader, Panel, TextInput } from "@/components/ui";
import { Dropzone } from "@/components/ui/dropzone";
import { ShowcaseMini } from "@/components/steam/showcase-mini";
import { StudioCanvas } from "./canvas";
import { ExportPanel, type ExportTarget } from "./export-panel";
import { useFrameBus } from "./frame-bus";
import { FramePanel, InspectorPanel, LayersPanel, LookPanel, TimelineBar } from "./panels";
import type { StudioStore } from "./store";
import type { ZipShowcase } from "@/engine/zip";
import { ACCEPT_ALL } from "@/engine/sniff";
import { emptyScene } from "@/engine/scene/types";

export interface StudioShellProps {
  n: string;
  title: string;
  prompt: string;
  store: StudioStore;
  layout: ShowcaseLayout;
  target: ExportTarget;
  project?: string;
  /** layout-specific controls shown above the layers panel */
  options?: ReactNode;
  /** called with dropped files */
  onFiles: (files: File[]) => void;
  importing?: boolean;
  headerActions?: ReactNode;
  extraZip?: () => Promise<ZipShowcase[]>;
  onSaveAs?: (name: string) => void;
  onNew?: () => void;
  /** extra content under the canvas */
  below?: ReactNode;
  dropLabel?: string;
  multiple?: boolean;
  previewTitle?: string;
}

export function StudioShell(p: StudioShellProps) {
  const bus = useFrameBus();
  const scene = useStore(p.store, (s) => s.scene);
  const canUndo = useStore(p.store, (s) => s.past.length > 0);
  const canRedo = useStore(p.store, (s) => s.future.length > 0);
  useMediaVersion((s) => s.version);
  const autoDur = naturalDuration(scene, sourceDuration);
  const fileInput = useRef<HTMLInputElement>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [name, setName] = useState("");
  const empty = !scene.layers.length;

  return (
    <div>
      <PageHeader n={p.n} title={p.title} prompt={p.prompt}>
        {p.headerActions}
        <Button size="sm" variant="ghost" disabled={!canUndo} onClick={() => p.store.getState().undo()} title="undo (ctrl+z)">
          ↶ undo
        </Button>
        <Button size="sm" variant="ghost" disabled={!canRedo} onClick={() => p.store.getState().redo()} title="redo (ctrl+y)">
          ↷ redo
        </Button>
        {p.onSaveAs && (
          <Button size="sm" onClick={() => setSaveOpen(true)} disabled={empty}>
            save to library
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            if (p.onNew) p.onNew();
            else p.store.getState().replaceScene({ ...emptyScene(p.layout.width, p.layout.height) });
          }}
        >
          new
        </Button>
      </PageHeader>

      <div className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)_360px]">
        {/* left */}
        <div className="space-y-4">
          <Dropzone onFiles={p.onFiles} multiple={p.multiple} compact={!empty} label={p.dropLabel} />
          {p.importing && <p className="font-hud text-[10px] uppercase tracking-widest text-signal-pale">decoding…</p>}
          {p.options && (
            <Panel n="O" title="layout">
              <div className="space-y-3">{p.options}</div>
            </Panel>
          )}
          <LayersPanel store={p.store} onAddMedia={() => fileInput.current?.click()} />
          <input ref={fileInput} type="file" hidden accept={ACCEPT_ALL} multiple onChange={(e) => (p.onFiles(Array.from(e.target.files ?? [])), (e.target.value = ""))} />
          <InspectorPanel store={p.store} layout={p.layout} />
        </div>

        {/* centre */}
        <div className="min-w-0 space-y-4">
          <StudioCanvas store={p.store} layout={p.layout} onFrame={bus.emit} />
          <TimelineBar store={p.store} autoDuration={autoDur} />
          {p.below}
          <Panel n="P" title={p.previewTitle ?? "on your profile (true scale)"}>
            <div className="overflow-x-auto rounded-md bg-[#0b0d10] p-3" style={{ backgroundImage: "radial-gradient(circle at 50% 0%, #1b2838 0%, #0b0d10 70%)" }}>
              <ShowcaseMini layout={p.layout} bus={bus} />
            </div>
          </Panel>
        </div>

        {/* right */}
        <div className="space-y-4">
          <ExportPanel store={p.store} layout={p.layout} target={p.target} project={p.project ?? p.title} extraZip={p.extraZip} />
          <LookPanel store={p.store} />
          <FramePanel store={p.store} hasSlices={p.layout.slices.length > 1} />
        </div>
      </div>

      <Modal open={saveOpen} onClose={() => setSaveOpen(false)} title="save to library">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            p.onSaveAs?.(name.trim() || p.title);
            setSaveOpen(false);
          }}
        >
          <TextInput autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="project name" />
          <Button variant="primary" type="submit">
            save
          </Button>
        </form>
      </Modal>
    </div>
  );
}
