// Shared core: panel with list, search, selection and bulk removal.
// Each extension defines window.RFC_CONFIG in config.js; text comes from strings.js.
(() => {
  const CFG = window.RFC_CONFIG;
  const t = window.RFC_T;
  if (!CFG || window.__rfcLoaded) return;
  window.__rfcLoaded = true;

  const CONCURRENCY = CFG.concurrency || 3; // removals running at the same time
  let csrfToken = null;
  let userId = null;
  let items = []; // { id, name, sub, link, icon, disabled, disabledReason, selected, status: "" | "removed" | "error" }
  let running = false;
  let cancelRequested = false;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Adaptive pause between actions: speeds up while Roblox accepts, slows down on "too many requests".
  const pacer = {
    min: CFG.minDelay || 100,
    max: 8000,
    delay: CFG.minDelay || 100,
    ok() { this.delay = Math.max(this.min, Math.round(this.delay * 0.85)); },
    limited() { this.delay = Math.min(this.max, Math.max(1500, this.delay * 2)); },
  };

  // Runs fn over list with at most `limit` calls in flight.
  async function mapLimit(list, limit, fn) {
    const results = new Array(list.length);
    let next = 0;
    async function worker() {
      while (next < list.length) {
        const i = next++;
        results[i] = await fn(list[i], i);
      }
    }
    await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker));
    return results;
  }

  // Firefox: content scripts must use content.fetch so requests go out as the roblox.com page
  // (with its cookies and Origin). Chrome/Edge: the normal fetch already does that.
  const pageFetch =
    typeof content !== "undefined" && content && typeof content.fetch === "function"
      ? content.fetch.bind(content)
      : fetch;

  function el(tag, attrs = {}, children = []) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") e.className = v;
      else if (k === "text") e.textContent = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    for (const c of children) e.appendChild(c);
    return e;
  }

  // ---------- Roblox requests (CSRF + rate limit handling) ----------
  async function rfetch(url, options = {}, retry = 0) {
    const method = (options.method || "GET").toUpperCase();
    const headers = Object.assign({}, options.headers || {});
    if (method !== "GET") {
      if (!csrfToken) {
        const meta = document.querySelector('meta[name="csrf-token"]');
        csrfToken = meta ? meta.getAttribute("data-token") : null;
      }
      if (csrfToken) headers["x-csrf-token"] = csrfToken;
      options = { ...options, _sentToken: csrfToken };
      if (options.body) headers["Content-Type"] = "application/json";
    }
    const { _sentToken, ...fetchOptions } = options;
    const res = await pageFetch(url, { ...fetchOptions, method, headers, credentials: "include" });
    const newToken = res.headers.get("x-csrf-token");
    // Retry when Roblox hands out a token different from the one this request carried
    // (several parallel requests may get it at the same time).
    if (res.status === 403 && newToken && newToken !== _sentToken && retry < 2) {
      csrfToken = newToken;
      return rfetch(url, options, retry + 1);
    }
    if (res.status === 429 && retry < 6) {
      pacer.limited();
      const retryAfter = Number(res.headers.get("retry-after")) * 1000;
      await sleep(retryAfter > 0 ? retryAfter : pacer.delay * (retry + 1));
      return rfetch(url, options, retry + 1);
    }
    return res;
  }

  async function rjson(url, options) {
    const res = await rfetch(url, options);
    if (!res.ok) throw new Error(t("httpError", res.status, new URL(url).hostname));
    return res.json();
  }

  async function getUserId() {
    const res = await rfetch("https://users.roblox.com/v1/users/authenticated");
    if (!res.ok) throw new Error(t("notLoggedIn"));
    return (await res.json()).id;
  }

  // Splits a list into chunks of `size`.
  const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));

  // Loads thumbnails in parallel batches. path e.g. "v1/users/avatar-headshot", param e.g. "userIds"
  async function loadThumbs(list, path, param) {
    await mapLimit(chunks(list, 50), 4, async (chunk) => {
      try {
        const data = await rjson(
          `https://thumbnails.roblox.com/${path}?${param}=${chunk.map((x) => x.id).join(",")}&size=150x150&format=Png&isCircular=false`
        );
        const map = new Map((data.data || []).map((x) => [x.targetId, x.imageUrl]));
        for (const it of chunk) {
          it.icon = map.get(it.id) || null;
          const r = rows.get(it.id);
          if (r && it.icon) r.img.src = it.icon;
        }
      } catch (_) { /* icons are optional */ }
    });
  }

  const api = { rfetch, rjson, loadThumbs, mapLimit, chunks, sleep, t, lang: window.RFC_LANG };

  // ---------- UI ----------
  let overlay, listEl, emptyEl, statusEl, countEl, searchInput, removeBtn, cancelBtn, progressBar;
  const rows = new Map(); // item id -> { row, cb, img, st }

  function buildPanel() {
    let searchTimer = null;
    searchInput = el("input", {
      class: "rfc-search", type: "text", placeholder: t("search"),
      oninput: () => { clearTimeout(searchTimer); searchTimer = setTimeout(renderList, 120); },
    });
    countEl = el("span", { class: "rfc-count" });
    statusEl = el("div", { class: "rfc-status" });
    progressBar = el("div", { class: "rfc-progress-fill" });
    listEl = el("div", { class: "rfc-list" });
    emptyEl = el("div", { class: "rfc-empty", text: t("nothingFound") });
    removeBtn = el("button", { class: "rfc-btn rfc-danger", text: t(CFG.removeLabel), onclick: removeSelected });
    cancelBtn = el("button", { class: "rfc-btn", text: t("stop"), style: "display:none", onclick: () => (cancelRequested = true) });

    const panel = el("div", { class: "rfc-panel" }, [
      el("div", { class: "rfc-header" }, [
        el("h2", { text: t(CFG.title) }),
        el("button", { class: "rfc-close", text: "✕", title: t("close"), onclick: togglePanel }),
      ]),
      el("div", { class: "rfc-toolbar" }, [
        searchInput,
        el("button", { class: "rfc-btn", text: t("selectVisible"), onclick: () => setVisibleSelection(true) }),
        el("button", { class: "rfc-btn", text: t("deselectAll"), onclick: () => setAllSelection(false) }),
        el("button", { class: "rfc-btn", text: t("reload"), onclick: loadItems }),
      ]),
      listEl,
      el("div", { class: "rfc-progress" }, [progressBar]),
      el("div", { class: "rfc-footer" }, [
        el("div", {}, [countEl, statusEl]),
        el("div", { class: "rfc-footer-btns" }, [cancelBtn, removeBtn]),
      ]),
    ]);

    overlay = el("div", { class: "rfc-overlay", style: "display:none" }, [panel]);
    overlay.addEventListener("click", (e) => { if (e.target === overlay && !running) togglePanel(); });
    document.body.appendChild(overlay);

    document.body.appendChild(
      el("button", {
        class: "rfc-fab",
        style: `bottom:${CFG.fabBottom}px;background:${CFG.color}`,
        title: t(CFG.title),
        text: t(CFG.fabLabel),
        onclick: togglePanel,
      })
    );
  }

  function visibleItems() {
    const q = (searchInput.value || "").trim().toLowerCase();
    return items.filter(
      (it) => it.status !== "removed" &&
        (!q || it.name.toLowerCase().includes(q) || (it.sub || "").toLowerCase().includes(q))
    );
  }

  function setVisibleSelection(v) { for (const it of visibleItems()) if (!it.disabled) { it.selected = v; updateRow(it); } updateCount(); }
  function setAllSelection(v) { for (const it of items) if (!it.disabled) { it.selected = v; updateRow(it); } updateCount(); }

  function updateCount() {
    let remaining = 0, selected = 0;
    for (const it of items) {
      if (it.status === "removed") continue;
      remaining++;
      if (it.selected) selected++;
    }
    countEl.textContent = t("count", remaining, t(CFG.noun), selected);
    removeBtn.disabled = running || selected === 0;
  }

  // Creates a row once; later changes only touch that row.
  function getRow(it) {
    let r = rows.get(it.id);
    if (r) return r;
    const cb = el("input", { type: "checkbox" });
    const img = el("img", { class: "rfc-icon" + (CFG.roundIcons ? " rfc-round" : ""), alt: "", loading: "lazy" });
    if (it.icon) img.src = it.icon;
    const text = el("div", { class: "rfc-text" }, [
      el("a", { class: "rfc-name", text: it.name, href: it.link || "#", target: "_blank", rel: "noopener" }),
    ]);
    if (it.sub) text.appendChild(el("div", { class: "rfc-sub", text: it.sub }));
    const st = el("span", { class: "rfc-row-status" });
    const row = el("label", { class: "rfc-row" }, [cb, img, text, st]);
    cb.addEventListener("change", () => {
      it.selected = cb.checked;
      row.classList.toggle("rfc-selected", it.selected);
      updateCount();
    });
    r = { row, cb, img, st };
    rows.set(it.id, r);
    updateRow(it);
    return r;
  }

  function updateRow(it) {
    const r = rows.get(it.id);
    if (!r) return;
    r.cb.checked = it.selected;
    r.cb.disabled = running || !!it.disabled;
    const statusText = it.status === "removed" ? t("statusRemoved") : it.status === "error" ? t("statusError") : "";
    r.st.textContent = statusText || (it.disabled ? it.disabledReason : "");
    r.row.classList.toggle("rfc-selected", it.selected);
    r.row.classList.toggle("rfc-disabled", !!it.disabled);
    r.row.classList.toggle("rfc-error", it.status === "error");
  }

  function renderList() {
    const frag = document.createDocumentFragment();
    const vis = visibleItems();
    for (const it of vis) frag.appendChild(getRow(it).row);
    if (!vis.length && items.length) frag.appendChild(emptyEl);
    listEl.replaceChildren(frag);
    updateCount();
  }

  async function loadItems() {
    if (running) return;
    items = [];
    rows.clear();
    renderList();
    statusEl.textContent = t("loading");
    try {
      userId = await getUserId();
      const raw = await CFG.load(userId, api, (n) => (statusEl.textContent = t("loadingN", n)));
      items = raw.map((x) => ({ selected: false, status: "", icon: null, ...x }));
      renderList();
      statusEl.textContent = t("loadingImages");
      await CFG.icons(items, api);
      statusEl.textContent = items.length ? "" : t(CFG.emptyText);
    } catch (e) {
      statusEl.textContent = e.message;
    }
  }

  function setRunning(v) {
    running = v;
    cancelBtn.style.display = v ? "" : "none";
    for (const it of items) updateRow(it);
    updateCount();
  }

  async function removeSelected() {
    const targets = items.filter((it) => it.selected && it.status !== "removed" && !it.disabled);
    if (!targets.length) return;
    if (!confirm(t(CFG.confirmText, targets.length))) return;

    cancelRequested = false;
    setRunning(true);

    let ok = 0, fail = 0, done = 0;
    await mapLimit(targets, CONCURRENCY, async (it) => {
      if (cancelRequested) return;
      let success = false;
      try { success = await CFG.remove(it, userId, api); } catch (_) {}
      done++;
      if (success) {
        it.status = "removed"; it.selected = false; ok++;
        pacer.ok();
        const r = rows.get(it.id);
        if (r) r.row.remove();
      } else {
        it.status = "error"; fail++;
        updateRow(it);
      }
      statusEl.textContent = `${done}/${targets.length}: ${it.name}`;
      progressBar.style.width = `${(done / targets.length) * 100}%`;
      updateCount();
      await sleep(pacer.delay);
    });

    setRunning(false);
    progressBar.style.width = "0%";
    statusEl.textContent = (cancelRequested ? t("stopped") : t("done")) + " " +
      t("removedN", ok) + (fail ? t("failedN", fail) : "") + ".";
    renderList();
  }

  let loadedOnce = false;
  function togglePanel() {
    if (running) return;
    const open = overlay.style.display === "none";
    overlay.style.display = open ? "flex" : "none";
    if (open && !loadedOnce) { loadedOnce = true; loadItems(); }
  }

  buildPanel();
  chrome.runtime.onMessage.addListener((msg) => { if (msg && msg.type === "RFC_TOGGLE_PANEL") togglePanel(); });
  if (location.hash === `#rfc-open-${CFG.key}`) {
    history.replaceState(null, "", location.pathname + location.search);
    togglePanel();
  }
})();
