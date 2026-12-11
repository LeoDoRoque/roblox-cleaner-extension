// Shared core: panel with list, search, selection and bulk removal.
// Each extension defines window.RFC_CONFIG in config.js; text comes from strings.js.
(() => {
  const CFG = window.RFC_CONFIG;
  const t = window.RFC_T;
  if (!CFG || window.__rfcLoaded) return;
  window.__rfcLoaded = true;

  const DELAY_MS = CFG.delay || 600;
  let csrfToken = null;
  let userId = null;
  let items = []; // { id, name, sub, link, icon, disabled, disabledReason, selected, status: "" | "removed" | "error" }
  let running = false;
  let cancelRequested = false;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
      if (options.body) headers["Content-Type"] = "application/json";
    }
    const res = await pageFetch(url, { ...options, method, headers, credentials: "include" });
    const newToken = res.headers.get("x-csrf-token");
    if (res.status === 403 && newToken && newToken !== csrfToken && retry < 2) {
      csrfToken = newToken;
      return rfetch(url, options, retry + 1);
    }
    if (res.status === 429 && retry < 5) {
      await sleep(3000 * (retry + 1));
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

  // Loads thumbnails in batches. path e.g. "v1/users/avatar-headshot", param e.g. "userIds"
  async function loadThumbs(list, path, param) {
    for (let i = 0; i < list.length; i += 50) {
      const chunk = list.slice(i, i + 50);
      try {
        const data = await rjson(
          `https://thumbnails.roblox.com/${path}?${param}=${chunk.map((x) => x.id).join(",")}&size=150x150&format=Png&isCircular=false`
        );
        const map = new Map((data.data || []).map((t) => [t.targetId, t.imageUrl]));
        for (const it of chunk) it.icon = map.get(it.id) || null;
      } catch (_) { /* icons are optional */ }
      if (i % 200 === 0) renderList();
    }
  }

  const api = { rfetch, rjson, loadThumbs, sleep, t, lang: window.RFC_LANG };

  // ---------- UI ----------
  let overlay, listEl, statusEl, countEl, searchInput, removeBtn, cancelBtn, progressBar;

  function buildPanel() {
    searchInput = el("input", { class: "rfc-search", type: "text", placeholder: t("search"), oninput: renderList });
    countEl = el("span", { class: "rfc-count" });
    statusEl = el("div", { class: "rfc-status" });
    progressBar = el("div", { class: "rfc-progress-fill" });
    listEl = el("div", { class: "rfc-list" });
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

  function setVisibleSelection(v) { for (const it of visibleItems()) if (!it.disabled) it.selected = v; renderList(); }
  function setAllSelection(v) { for (const it of items) if (!it.disabled) it.selected = v; renderList(); }

  function updateCount() {
    const remaining = items.filter((it) => it.status !== "removed").length;
    const selected = items.filter((it) => it.selected && it.status !== "removed").length;
    countEl.textContent = t("count", remaining, t(CFG.noun), selected);
    removeBtn.disabled = running || selected === 0;
  }

  function renderList() {
    listEl.replaceChildren();
    const vis = visibleItems();
    if (!vis.length && items.length) listEl.appendChild(el("div", { class: "rfc-empty", text: t("nothingFound") }));
    for (const it of vis) {
      const cb = el("input", { type: "checkbox" });
      cb.checked = it.selected;
      cb.disabled = running || it.disabled;
      const img = el("img", { class: "rfc-icon" + (CFG.roundIcons ? " rfc-round" : ""), alt: "" });
      if (it.icon) img.src = it.icon;
      const text = el("div", { class: "rfc-text" }, [
        el("a", { class: "rfc-name", text: it.name, href: it.link || "#", target: "_blank", rel: "noopener" }),
      ]);
      if (it.sub) text.appendChild(el("div", { class: "rfc-sub", text: it.sub }));
      const statusText = it.status === "removed" ? t("statusRemoved") : it.status === "error" ? t("statusError") : "";
      const st = el("span", { class: "rfc-row-status", text: statusText || (it.disabled ? it.disabledReason : "") });
      const row = el("label", { class: "rfc-row" }, [cb, img, text, st]);
      row.classList.toggle("rfc-selected", it.selected);
      row.classList.toggle("rfc-disabled", !!it.disabled);
      row.classList.toggle("rfc-error", it.status === "error");
      cb.addEventListener("change", () => {
        it.selected = cb.checked;
        row.classList.toggle("rfc-selected", it.selected);
        updateCount();
      });
      listEl.appendChild(row);
    }
    updateCount();
  }

  async function loadItems() {
    if (running) return;
    items = [];
    renderList();
    statusEl.textContent = t("loading");
    try {
      userId = await getUserId();
      const raw = await CFG.load(userId, api, (n) => (statusEl.textContent = t("loadingN", n)));
      items = raw.map((x) => ({ selected: false, status: "", icon: null, ...x }));
      renderList();
      statusEl.textContent = t("loadingImages");
      await CFG.icons(items, api);
      renderList();
      statusEl.textContent = items.length ? "" : t(CFG.emptyText);
    } catch (e) {
      statusEl.textContent = e.message;
    }
  }

  async function removeSelected() {
    const targets = items.filter((it) => it.selected && it.status !== "removed" && !it.disabled);
    if (!targets.length) return;
    if (!confirm(t(CFG.confirmText, targets.length))) return;

    running = true;
    cancelRequested = false;
    cancelBtn.style.display = "";
    renderList();

    let ok = 0, fail = 0;
    for (let i = 0; i < targets.length && !cancelRequested; i++) {
      const it = targets[i];
      statusEl.textContent = `${i + 1}/${targets.length}: ${it.name}`;
      progressBar.style.width = `${((i + 1) / targets.length) * 100}%`;
      let success = false;
      try { success = await CFG.remove(it, userId, api); } catch (_) {}
      if (success) { it.status = "removed"; it.selected = false; ok++; }
      else { it.status = "error"; fail++; }
      renderList();
      await sleep(DELAY_MS);
    }

    running = false;
    cancelBtn.style.display = "none";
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
