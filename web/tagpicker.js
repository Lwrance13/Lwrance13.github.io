/* Expressive tag picker shared by MYA Voice and MYA Motion (keep both copies in sync).
 * TagPicker.attach(textarea, { load: () => Promise<catalog>, auto: (text) => Promise<text>, toolbar: element })
 * adds "🏷 Tag" (searchable popover that inserts at the cursor) and "✨ Auto tag" (AI) buttons. */
(function () {
  const KIND = {
    native: ["●", "bunyi asli mesin suara"],
    sound: ["♪", "dibacakan sebagai bunyi (mis. \"uhuk\")"],
    tempo: ["⏱", "mengubah tempo bicara"],
    voice: ["🎭", "efek suara karakter (berlaku sampai [normal voice])"],
    sfx: ["🔊", "efek suara asli disisipkan"],
    pause: ["⏸", "jeda hening"],
    hint: ["○", "arahan saja, efeknya kecil"],
  };
  let catalogP = null, pop = null, current = null;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function insert(ta, tag) {
    const s = ta.selectionStart ?? ta.value.length, e = ta.selectionEnd ?? s;
    const before = ta.value.slice(0, s), after = ta.value.slice(e);
    const pad = before && !/\s$/.test(before) ? " " : "";
    const ins = `${pad}${tag} `;
    ta.value = before + ins + after.replace(/^\s+/, "");
    const pos = (before + ins).length;
    ta.focus();
    ta.setSelectionRange(pos, pos);
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function close() {
    if (pop) pop.remove();
    pop = null;
    current = null;
    document.removeEventListener("mousedown", outside, true);
    document.removeEventListener("keydown", onKey, true);
  }
  function outside(ev) { if (pop && !pop.contains(ev.target) && ev.target !== current?.btn) close(); }
  function onKey(ev) { if (ev.key === "Escape") close(); }

  async function open(ta, btn, load) {
    if (pop && current?.ta === ta) return close();
    close();
    current = { ta, btn };
    pop = el("div", "tagpop");
    const search = el("input", "tagpop-search");
    search.placeholder = "Cari tag (mis. marah, tertawa, robot, pintu, hujan)";
    const list = el("div", "tagpop-list");
    const legend = el("div", "tagpop-legend", Object.values(KIND).map(([i, t]) => `${i} ${t}`).join(" · "));
    pop.append(search, list, legend);
    document.body.append(pop);
    const r = btn.getBoundingClientRect();
    pop.style.left = Math.max(8, Math.min(window.innerWidth - 388, r.left + window.scrollX)) + "px";
    pop.style.top = r.bottom + window.scrollY + 6 + "px";
    list.textContent = "Memuat…";
    let cat;
    try { cat = await (catalogP = catalogP || load()); } catch (e) { catalogP = null; list.textContent = "Gagal memuat tag"; return; }
    const draw = () => {
      const q = search.value.trim().toLowerCase();
      list.replaceChildren();
      for (const g of cat.groups) {
        const tags = g.tags.filter((t) => !q || t.tag.includes(q) || t.label.toLowerCase().includes(q));
        if (!tags.length) continue;
        list.append(el("div", "tagpop-group", g.label));
        const wrap = el("div", "tagpop-chips");
        for (const t of tags) {
          const b = el("button", "tagpop-chip " + t.kind, t.tag);
          b.type = "button";
          b.title = `${t.label} — ${KIND[t.kind][1]}`;
          b.prepend(el("span", "tagpop-kind", KIND[t.kind][0]));
          b.onclick = () => insert(ta, t.tag);
          wrap.append(b);
        }
        list.append(wrap);
      }
      if (!list.children.length) list.append(el("div", "tagpop-empty", "Tidak ada tag yang cocok"));
    };
    search.oninput = draw;
    draw();
    search.focus();
    document.addEventListener("mousedown", outside, true);
    document.addEventListener("keydown", onKey, true);
  }

  function attach(ta, { load, auto, toolbar, label = true }) {
    const bar = toolbar || el("div", "tagbar");
    const tagBtn = el("button", "tagbar-btn", label ? "🏷 Tag" : "🏷");
    tagBtn.type = "button";
    tagBtn.title = "Sisipkan tag ekspresi ([marah], [tertawa], [berbisik]…)";
    tagBtn.onclick = () => open(ta, tagBtn, load);
    bar.append(tagBtn);
    if (auto) {
      const autoBtn = el("button", "tagbar-btn", label ? "✨ Auto tag" : "✨");
      autoBtn.type = "button";
      autoBtn.title = "AI menyisipkan tag ekspresi otomatis tanpa mengubah kata";
      autoBtn.onclick = async () => {
        if (!ta.value.trim()) return;
        const old = autoBtn.textContent;
        autoBtn.disabled = true;
        autoBtn.textContent = "✨ …";
        try {
          ta.value = await auto(ta.value);
          ta.dispatchEvent(new Event("input", { bubbles: true }));
        } catch (e) {
          alert(e.message || e);
        }
        autoBtn.disabled = false;
        autoBtn.textContent = old;
      };
      bar.append(autoBtn);
    }
    if (!toolbar) ta.parentNode.insertBefore(bar, ta);
    return bar;
  }

  window.TagPicker = { attach, open, insert, close };
})();
