/* SPE Uploader bridge: runs on the SPE site and passes upload jobs from the page to the extension.
 * The page talks to it with window.postMessage; nothing else on the page can reach the extension. */
(() => {
  const api = globalThis.chrome ?? globalThis.browser;
  const VERSION = api.runtime.getManifest().version;
  const reply = (data) => window.postMessage(Object.assign({ source: "spe-uploader" }, data), window.location.origin);
  const send = (msg) => new Promise((resolve) => api.runtime.sendMessage(msg, resolve));

  async function blobToB64(blob) {
    const u = new Uint8Array(await blob.arrayBuffer());
    let s = "";
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }

  window.addEventListener("message", async (e) => {
    if (e.source !== window || !e.data || e.data.source !== "spe-app") return;
    const m = e.data;
    if (m.type === "uploader:ping") return reply({ type: "uploader:pong", id: m.id, version: VERSION });
    if (m.type === "uploader:net") {
      const r = await send({ type: "net:get", url: String(m.url || "") });
      return reply({ type: "uploader:net-result", id: m.id, ok: !!(r && r.ok), status: (r && r.status) || 0, text: (r && r.text) || "", error: (r && r.error) || (r ? undefined : "the extension didn't answer") });
    }
    if (m.type === "uploader:queue") {
      try {
        const job = m.job;
        const id = `job_${Date.now().toString(36)}`;
        await send({ type: "job:begin", id, label: String(job.label || "SPE upload").slice(0, 120) });
        for (let i = 0; i < job.items.length; i++) {
          const it = job.items[i];
          if (!(it.data instanceof Blob)) throw new Error("item " + i + " has no file data");
          if (it.data.size > 20 * 1024 * 1024) throw new Error(it.name + " is over 20 MB");
          const r = await send({
            type: "job:item",
            id,
            item: { order: Number(it.order) || i + 1, name: String(it.name).slice(0, 200), title: String(it.title || it.name).slice(0, 128), mode: String(it.mode), type: it.data.type || "image/gif", b64: await blobToB64(it.data) },
          });
          if (!r || !r.ok) throw new Error((r && r.error) || "extension refused the file");
          reply({ type: "uploader:progress", id: m.id, done: i + 1, total: job.items.length });
        }
        const end = await send({ type: "job:end", id, open: job.open !== false });
        reply({ type: "uploader:queued", id: m.id, ok: !!(end && end.ok), count: end && end.count });
      } catch (err) {
        reply({ type: "uploader:queued", id: m.id, ok: false, error: String((err && err.message) || err) });
      }
    }
  });

  // let the page know we're here (it may also ping later)
  const hello = () => reply({ type: "uploader:hello", version: VERSION });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", hello, { once: true });
  else hello();
})();
