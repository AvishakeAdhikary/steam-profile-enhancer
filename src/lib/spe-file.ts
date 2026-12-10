/**
 * .spe project files: a zip holding project.json + every referenced blob (media, thumbnail).
 * Lets people move projects between browsers and share templates without a server.
 */
import { strToU8, strFromU8, unzip, zip, type Zippable } from "fflate";
import { getBlob, putBlob, saveProject, type ProjectRecord } from "./idb";

const VERSION = 1;

export async function exportSpe(p: ProjectRecord): Promise<Blob> {
  const tree: Zippable = {};
  const types: Record<string, string> = {};
  const keys = new Set<string>([...Object.values(p.media).map((m) => m.key), ...(p.thumb ? [p.thumb] : [])]);
  for (const k of keys) {
    const b = await getBlob(k);
    if (!b) continue;
    tree[`blobs/${k}`] = [new Uint8Array(await b.arrayBuffer()), { level: 0 }];
    types[k] = b.type;
  }
  tree["project.json"] = strToU8(JSON.stringify({ format: "spe", version: VERSION, types, project: p }, null, 1));
  const data = await new Promise<Uint8Array>((res, rej) => zip(tree, (e, d) => (e ? rej(e) : res(d))));
  return new Blob([data as BlobPart], { type: "application/zip" });
}

export async function importSpe(file: Blob): Promise<ProjectRecord> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const files = await new Promise<Record<string, Uint8Array>>((res, rej) => unzip(bytes, (e, d) => (e ? rej(e) : res(d))));
  const manifest = files["project.json"];
  if (!manifest) throw new Error("not a .spe file (project.json missing)");
  const json = JSON.parse(strFromU8(manifest)) as { format: string; version: number; types: Record<string, string>; project: ProjectRecord };
  if (json.format !== "spe") throw new Error("not a .spe file");
  // re-key blobs so importing twice never clobbers existing data
  const remap = new Map<string, string>();
  for (const [path, data] of Object.entries(files)) {
    if (!path.startsWith("blobs/")) continue;
    const old = path.slice(6);
    const key = await putBlob(new Blob([data as BlobPart], { type: json.types[old] ?? "" }));
    remap.set(old, key);
  }
  const p = json.project;
  const media: ProjectRecord["media"] = {};
  for (const [id, m] of Object.entries(p.media)) media[id] = { ...m, key: remap.get(m.key) ?? m.key };
  // keys can also appear inside the state (e.g. layer.maskId): rewrite them too
  let stateJson = JSON.stringify(p.state);
  for (const [o, n] of remap) stateJson = stateJson.split(JSON.stringify(o)).join(JSON.stringify(n));
  const rec: ProjectRecord = { ...p, id: `p_${Date.now().toString(36)}`, media, state: JSON.parse(stateJson), thumb: p.thumb ? remap.get(p.thumb) : undefined, updatedAt: Date.now() };
  await saveProject(rec);
  return rec;
}
