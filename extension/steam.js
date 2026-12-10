/* SPE Uploader on steamcommunity.com: fills the upload form with the next queued file.
 * It never ticks Steam's agreement for you and only submits on its own when you turned on auto-submit. */
/* global SPE */
(() => {
  const api = globalThis.chrome ?? globalThis.browser;
  const send = (msg) => new Promise((resolve) => api.runtime.sendMessage(msg, resolve));
  const isUpload = /\/sharedfiles\/edititem\//.test(location.pathname);
  const isDetails = /\/sharedfiles\/filedetails\//.test(location.pathname);

  const css = `
    #spe-up{position:fixed;right:16px;bottom:16px;z-index:2147483000;width:320px;font:12px/1.45 ui-monospace,"JetBrains Mono",Consolas,monospace;
      color:#f3efef;background:#100c0bf2;border:1px solid #ffffff2e;border-radius:12px;box-shadow:0 10px 40px #000a;padding:12px}
    #spe-up h2{margin:0 0 6px;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#aca2a1}
    #spe-up h2 b{color:#fb2c36}
    #spe-up .row{display:flex;gap:6px;align-items:center;margin-top:8px;flex-wrap:wrap}
    #spe-up button{font:inherit;cursor:pointer;border-radius:6px;border:1px solid #ffffff2e;background:#1e1919;color:#f3efef;padding:5px 9px;min-height:24px}
    #spe-up button.primary{background:#d41826;border-color:#d41826;color:#fff}
    #spe-up button:focus-visible{outline:2px solid #ff6568;outline-offset:2px}
    #spe-up .muted{color:#aca2a1}
    #spe-up .ok{color:#56d57b}
    #spe-up .warn{color:#fabb41}
    #spe-up .bar{height:4px;background:#1e1919;border-radius:2px;overflow:hidden;margin-top:6px}
    #spe-up .bar i{display:block;height:100%;background:#fb2c36}
    #spe-up img{max-width:100%;max-height:120px;display:block;margin:6px auto 0;border-radius:4px;background:#000}
    #spe-up ol{margin:6px 0 0;padding-left:18px;color:#aca2a1}`;

  function panel() {
    let el = document.getElementById("spe-up");
    if (el) return el;
    const style = document.createElement("style");
    style.textContent = css;
    document.head.appendChild(style);
    el = document.createElement("section");
    el.id = "spe-up";
    el.setAttribute("role", "region");
    el.setAttribute("aria-label", "SPE Uploader");
    document.body.appendChild(el);
    return el;
  }
  const h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "on") for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn);
      else if (k === "class") e.className = v;
      else e.setAttribute(k, v);
    }
    for (const k of kids) if (k !== null && k !== undefined && k !== false) e.append(k);
    return e;
  };
  const b64ToFile = (b64, type, name) => {
    const bin = atob(b64);
    const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new File([u], name, { type });
  };

  /** the upload form: prefer the form holding the file input */
  function form() {
    const file = document.querySelector('input[type="file"]');
    return (file && file.form) || document.getElementById("SubmitItemForm") || document.querySelector("form");
  }
  function setField(f, name, value) {
    let el = f.querySelector(`[name="${name}"]`);
    if (!el) {
      el = document.createElement("input");
      el.type = "hidden";
      el.name = name;
      f.appendChild(el);
    }
    el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  /** puts the file and title in the form; returns a list of what was done */
  function fill(item, file) {
    const f = form();
    const done = [];
    if (!f) throw new Error("couldn't find Steam's upload form on this page");
    const input = f.querySelector('input[type="file"]') || document.querySelector('input[type="file"]');
    if (!input) throw new Error("couldn't find the file picker on this page");
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    done.push("file attached");
    const title = f.querySelector('[name="title"]') || document.querySelector("#title");
    if (title) {
      title.value = item.title;
      title.dispatchEvent(new Event("input", { bubbles: true }));
      done.push("title set");
    }
    const mode = SPE.MODES[item.mode] || SPE.MODES.artwork;
    for (const [k, v] of Object.entries(mode.fields)) setField(f, k, v);
    if (Object.keys(mode.fields).length) done.push(`${mode.label} settings applied`);
    return done;
  }

  function agreement() {
    return document.querySelector('[name="agree_terms"], #agree_terms, input[type="checkbox"][id*="agree" i]');
  }
  function submitButton(f) {
    return (
      f.querySelector('button[type="submit"], input[type="submit"]') ||
      [...document.querySelectorAll("a, button, span")].find((e) => /^\s*(save and continue|save|upload)\s*$/i.test(e.textContent || "") && e.offsetParent !== null) ||
      null
    );
  }

  function render(state) {
    const el = panel();
    el.replaceChildren();
    const head = h("h2", {}, h("b", {}, "●"), " SPE Uploader");
    el.append(head);
    if (state.kind === "none") {
      el.append(h("p", { class: "muted" }, "Nothing queued. In SPE, export a showcase and press “send to uploader”."));
      el.append(h("div", { class: "row" }, h("button", { on: { click: () => el.remove() } }, "close")));
      return;
    }
    if (state.kind === "finished") {
      el.append(h("p", { class: "ok" }, `All ${state.total} files uploaded. 🎉`));
      el.append(h("p", { class: "muted" }, "Now open your profile → Edit Profile → Featured Showcase and pick them in the same order."));
      el.append(h("div", { class: "row" }, h("button", { on: { click: () => el.remove() } }, "close")));
      return;
    }
    if (state.kind === "error") {
      el.append(h("p", { class: "warn" }, state.message));
      el.append(h("div", { class: "row" }, h("button", { on: { click: start } }, "retry"), h("button", { on: { click: () => el.remove() } }, "close")));
      return;
    }
    const { item, job, done, url } = state;
    const doneCount = job.items.filter((i) => i.status !== "pending").length;
    el.append(h("div", {}, h("b", {}, `${item.order}/${job.items.length}`), " ", item.name));
    el.append(h("div", { class: "bar", "aria-hidden": "true" }, h("i", { style: `width:${(doneCount / job.items.length) * 100}%` })));
    if (url) el.append(h("img", { src: url, alt: `preview of ${item.name}` }));
    el.append(h("p", { class: "ok" }, done.join(" · ")));
    const mode = SPE.MODES[item.mode];
    if (mode && mode.locked) el.append(h("p", { class: "warn" }, SPE.LOCK_NOTE));
    const agree = agreement();
    const tick = h("li", {}, "Read and tick Steam's agreement below");
    el.append(h("ol", {}, tick, h("li", {}, state.auto ? "Steam's Save is pressed for you once it's ticked" : "Press Save on the Steam form"), h("li", {}, "The next file loads when Steam shows the uploaded item")));
    const main = h("button", { class: "primary", on: { click: () => (agree && !agree.checked ? agree.scrollIntoView({ block: "center" }) : doSubmit()) } });
    const sync = () => {
      const need = !!agree && !agree.checked;
      main.textContent = need ? "show agreement" : "save now";
      tick.style.display = need ? "" : "none";
    };
    sync();
    if (agree) agree.addEventListener("change", sync);
    el.append(h("div", { class: "row" }, main, h("button", { on: { click: async () => (await send({ type: "steam:skip", index: item.index }), start()) } }, "skip file")));
  }

  async function doSubmit() {
    const f = form();
    const agree = agreement();
    if (agree && !agree.checked) {
      agree.scrollIntoView({ block: "center" });
      return;
    }
    const btn = submitButton(f);
    if (btn) btn.click();
    else if (f.requestSubmit) f.requestSubmit();
    else f.submit();
  }

  let current = null;
  async function start() {
    let r;
    try {
      r = await send({ type: "steam:current" });
    } catch {
      r = null;
    }
    if (!r || !r.job) return render({ kind: "none" });
    if (!r.item) return render({ kind: "finished", total: r.job.items.length });
    current = r.item;
    try {
      const file = b64ToFile(r.item.b64, r.item.type, r.item.name);
      const done = fill(r.item, file);
      const url = URL.createObjectURL(file);
      const auto = !!(r.settings && r.settings.autoSubmit);
      render({ kind: "item", item: r.item, job: r.job, done, url, auto });
      // remember which item this form holds; the item page Steam shows after saving confirms it (by title)
      await send({ type: "steam:submitted", index: current.index });
      if (auto) {
        const agree = agreement();
        if (!agree || agree.checked) setTimeout(doSubmit, 800);
        else agree.addEventListener("change", () => agree.checked && setTimeout(doSubmit, 400), { once: true });
      }
    } catch (e) {
      render({ kind: "error", message: String((e && e.message) || e) });
    }
  }

  async function landed() {
    const heading = document.querySelector(".workshopItemTitle, #workshopItemTitle, h1");
    const r = await send({ type: "steam:landed", titles: [document.title, heading ? heading.textContent : ""] });
    if (!r || !r.done) return;
    const el = panel();
    el.replaceChildren(h("h2", {}, h("b", {}, "●"), " SPE Uploader"));
    if (r.next) {
      el.append(h("p", { class: "ok" }, `✓ ${r.item.name} uploaded.`));
      const go = () => location.assign(r.url);
      if (r.settings && r.settings.autoNext) {
        el.append(h("p", { class: "muted" }, `Opening the upload page for ${r.next.name}…`));
        setTimeout(go, 1500);
      }
      el.append(h("div", { class: "row" }, h("button", { class: "primary", on: { click: go } }, `next: ${r.next.order}/${r.next.total}`)));
    } else {
      render({ kind: "finished", total: r.item.total });
    }
  }

  if (isUpload) start();
  else if (isDetails) landed();
})();
