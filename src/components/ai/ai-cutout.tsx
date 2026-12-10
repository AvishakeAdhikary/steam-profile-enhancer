"use client";
/** Designer: turn an AI matte of the layer's source into its keep/erase mask (editable with the brush). */
import { useState } from "react";
import { DEFAULT_REFINE, matteToMask, predictMatte } from "@/engine/ai/tasks";
import { MASKS, MEDIA, useMediaVersion } from "@/store/media";
import { blobKey, putBlob } from "@/lib/idb";
import { Button, Progress, Select } from "@/components/ui";
import { toast } from "@/store/toasts";
import { canvasToPng } from "./encode";
import { LoadProgressBar, runLabel, useModelLoader, useResolvedModel } from "./model-panel";

export function AiCutoutButton({ sourceId, time, onSave }: { sourceId: string; time: number; onSave: (maskId: string) => void }) {
  const [model, setModel] = useState("modnet");
  const resolved = useResolvedModel(model);
  const { load, progress } = useModelLoader();
  const [busy, setBusy] = useState(false);

  const run = async () => {
    const src = MEDIA.get(sourceId);
    if (!src) return;
    setBusy(true);
    try {
      const { key, model: m } = await load(model);
      const frame = await src.getFrame(time);
      const matte = await predictMatte(key, m.spec, frame, src.width, src.height);
      const mask = matteToMask(matte, src.width, src.height, DEFAULT_REFINE);
      const k = await putBlob(await canvasToPng(mask), blobKey("mask"));
      MASKS.set(k, await createImageBitmap(mask));
      useMediaVersion.getState().bump();
      onSave(k);
      toast.success("Background removed. Use the mask brush to touch it up.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      resolved.refresh();
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <Select
          value={model}
          onChange={setModel}
          className="w-28"
          options={[
            { value: "modnet", label: "fast" },
            { value: "isnet", label: "any subject" },
            { value: "isnet-anime", label: "anime" },
          ]}
        />
        <Button size="xs" disabled={busy || !resolved.model} onClick={run} title="Runs an AI model on this device; the mask applies to every frame">
          {runLabel("✦ AI cut-out", resolved)}
        </Button>
      </div>
      <LoadProgressBar p={progress} />
      {busy && !progress && <Progress value={0.6} label="finding the subject…" />}
    </div>
  );
}
