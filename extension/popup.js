/* SPE Uploader popup: shows the queue and options. */
/* global SPE */
const api = globalThis.chrome ?? globalThis.browser;
const send = (msg) => new Promise((resolve) => api.runtime.sendMessage(msg, resolve));
const app = document.getElementById("app");
document.getElementById("site").href = SPE.APP_URL;

function el(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === "onclick") e.addEventListener("click", v);
    else if (k === "class") e.className = v;
    else e.setAttribute(k, v);
  }
  for (const k of kids) if (k !== null && k !== undefined) e.append(k);
  return e;
}

async function render() {
  const { job, settings } = await send({ type: "popup:state" });
  document.getElementById("autoNext").checked = !!settings.autoNext;
  document.getElementById("autoSubmit").checked = !!settings.autoSubmit;
  app.replaceChildren();
  if (!job) {
    app.append(el("p", { class: "muted" }, "Nothing queued. Export something in Steam Profile Enhancer and press “send to uploader”."));
    return;
  }
  const done = job.items.filter((i) => i.status === "done").length;
  app.append(el("p", {}, el("b", {}, job.label), el("span", { class: "muted" }, ` · ${done}/${job.items.length} uploaded`)));
  const list = el("ol", {});
  for (const it of job.items) {
    const status = it.status === "done" ? "✓" : it.status === "skipped" ? "skipped" : "";
    list.append(
      el(
        "li",
        { class: it.status },
        el("span", { class: "name", title: it.name }, it.name),
        it.status === "pending"
          ? el("span", { class: "muted" }, SPE.MODES[it.mode] ? SPE.MODES[it.mode].label : it.mode)
          : el("button", { "aria-label": `upload ${it.name} again`, onclick: async () => (await send({ type: "popup:reset-item", index: it.index }), render()) }, status + " ↺"),
      ),
    );
  }
  app.append(list);
  app.append(
    el(
      "div",
      { class: "row" },
      done < job.items.length ? el("button", { class: "primary", onclick: () => send({ type: "popup:open" }).then(() => window.close()) }, "continue uploading") : null,
      el("button", { onclick: async () => (await send({ type: "popup:clear" }), render()) }, "clear queue"),
    ),
  );
}

for (const id of ["autoNext", "autoSubmit"]) {
  document.getElementById(id).addEventListener("change", (e) => send({ type: "popup:settings", settings: { [id]: e.target.checked } }));
}
render();
