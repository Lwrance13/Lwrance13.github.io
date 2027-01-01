// MYA Motion front-end (vanilla JS).
const $ = (s) => document.querySelector(s);
const S = { catalog: null, voices: [], project: null, pid: null, saveTimer: null, previewTimer: null, job: null, me: null };

// ---------- helpers ----------
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k === "value") el.value = v;
    else if (k === "checked") el.checked = !!v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) el.append(k instanceof Node ? k : String(k));
  return el;
}
function options(map, sel) {
  return Object.entries(map).map(([v, l]) => h("option", { value: v, selected: v === sel }, l));
}
function toast(msg, err = false) {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "toast" + (err ? " err" : "");
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.hidden = true), err ? 6000 : 2600);
}
async function api(path, { method = "GET", body, raw = false } = {}) {
  const r = await fetch(path, {
    method,
    headers: body !== undefined ? { "content-type": "application/json", "x-aw": "1" } : { "x-aw": "1" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
  });
  if (r.status === 401) { showLogin(); throw new Error("Belum login"); }
  if (!r.ok) {
    let msg = `HTTP ${r.status}`;
    try { msg = (await r.json()).detail || msg; } catch {}
    throw new Error(msg);
  }
  return raw ? r : r.json();
}
const rid = (p) => p + Math.random().toString(36).slice(2, 7);
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
function slug(s) { return (s || "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 20); }

function show(view) {
  for (const v of ["login", "list", "editor", "users"]) $(`#view-${v}`).hidden = v !== view;
  $("#top-right").hidden = view === "login";
  // login: no sidebar; editor: the sidebar shrinks to icons so the 3-column editor has room
  document.body.classList.toggle("no-side", view === "login");
  document.body.classList.toggle("in-editor", view === "editor");
  for (const b of document.querySelectorAll(".side-nav [data-nav]")) b.classList.toggle("active", b.dataset.nav === (view === "list" ? "home" : view));
  window.scrollTo(0, 0);
}

// ---------- auth ----------
function showLogin() { show("login"); }
$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  $("#login-err").textContent = "";
  try {
    await api("/auth/login", { method: "POST", body: { email: f.get("email"), password: f.get("password") } });
    await boot();
  } catch (err) { $("#login-err").textContent = err.message; }
});
$("#btn-logout").onclick = async () => { await api("/auth/logout", { method: "POST", body: {} }).catch(() => {}); location.reload(); };
$("#btn-home").onclick = () => { stopPlayback(); location.hash = ""; };
$("#btn-users").onclick = () => { stopPlayback(); location.hash = "#pengguna"; };
$("#ed-back").onclick = () => { stopPlayback(); location.hash = ""; };
$("#nav-new-3d").onclick = () => newProject("3d").catch((e) => toast(e.message, true));
$("#nav-new-2d").onclick = () => newProject("2d").catch((e) => toast(e.message, true));

// ---------- admin: users ----------
const STATUS_LABEL = { pending: "⏳ Menunggu", active: "✅ Aktif", disabled: "⛔ Nonaktif" };
async function renderUsers() {
  show("users");
  const box = $("#users-box");
  box.replaceChildren(h("p", { class: "muted" }, "Memuat…"));
  const list = await api("/api/admin/users");
  list.sort((a, b) => (a.status === "pending" ? -1 : 0) - (b.status === "pending" ? -1 : 0) || b.created_at - a.created_at);
  const set = async (u, body) => { try { await api(`/api/admin/users/${u.id}`, { method: "POST", body }); toast("Tersimpan"); renderUsers(); } catch (e) { toast(e.message, true); } };
  box.replaceChildren(...list.map((u) => h("div", { class: "card user-row" },
    h("div", {}, h("b", {}, u.name || u.email), " ", h("span", { class: "muted small" }, u.email), u.is_admin ? h("span", { class: "badge" }, "admin") : null),
    h("div", { class: "muted small" }, `${STATUS_LABEL[u.status] || u.status} · kuota suara ${Math.round(u.quota_s / 60)} menit/hari · terpakai hari ini ${(u.used_today / 60).toFixed(1)} menit · daftar ${new Date(u.created_at * 1000).toLocaleDateString("id-ID")}`),
    h("div", { class: "row wrap" },
      u.status !== "active" ? h("button", { class: "mini primary", onclick: () => set(u, { status: "active" }) }, "✅ Setujui") : null,
      u.status === "active" && !u.is_admin ? h("button", { class: "mini danger", onclick: () => confirm(`Nonaktifkan ${u.email}?`) && set(u, { status: "disabled" }) }, "⛔ Nonaktifkan") : null,
      h("button", { class: "mini", onclick: () => { const m = prompt("Kuota suara per hari (menit):", Math.round(u.quota_s / 60)); if (m !== null) set(u, { quota_min: m }); } }, "⏱ Ubah kuota")))));
  if (!list.length) box.replaceChildren(h("p", { class: "muted" }, "Belum ada pengguna."));
}

async function refreshQuota() {
  const me = await api("/auth/me");
  if (!me.logged_in) return;
  S.me = me;
  const q = me.quota;
  $("#quota").textContent = `${(q.used_s / 60).toFixed(1)} / ${(q.limit_s / 60).toFixed(0)} menit`;
  $("#quota-bar").style.width = `${Math.min(100, (100 * q.used_s) / Math.max(1, q.limit_s))}%`;
  const u = me.user || {};
  $("#me-name").textContent = u.name || "Kreator";
  $("#me-mail").textContent = u.email || "";
  $("#me-avatar").textContent = (u.name || u.email || "?").trim()[0].toUpperCase();
}

// ---------- list ----------
async function showList() {
  show("list");
  stopPlayback();
  const items = await api("/api/projects");
  S.items = items;
  const name = (S.me?.user?.name || "").split(/\s+/)[0];
  const hr = new Date().getHours();
  $("#hello").textContent = `Selamat ${hr < 11 ? "pagi" : hr < 15 ? "siang" : hr < 19 ? "sore" : "malam"}${name ? ", " + name : ""} 👋`;
  const q = S.me?.quota || { used_s: 0, limit_s: 1 };
  const stat = (ico, val, lab, extra) => h("div", { class: "stat" }, h("span", { class: "stat-ico" }, ico), h("div", {}, h("b", {}, val), h("span", { class: "muted small" }, lab)), extra || null);
  $("#stats").replaceChildren(
    stat("🗂", String(items.length), "proyek"),
    stat("🎬", String(items.filter((p) => p.mode !== "2d").length), "cerita 3D"),
    stat("✦", String(items.filter((p) => p.mode === "2d").length), "motion graphic"),
    stat("✅", String(items.filter((p) => p.has_video).length), "video jadi"),
    stat("🔊", `${Math.max(0, (q.limit_s - q.used_s) / 60).toFixed(0)} mnt`, "sisa kuota suara hari ini"));
  renderProjects();
}
function renderProjects() {
  const f = S.filter || "all", term = ($("#proj-search").value || "").trim().toLowerCase();
  const items = (S.items || []).filter((p) => (f === "all" || (f === "video" ? p.has_video : f === "2d" ? p.mode === "2d" : p.mode !== "2d"))
    && (!term || String(p.title || "").toLowerCase().includes(term)));
  const box = $("#projects");
  box.replaceChildren();
  if (!items.length && (S.items || []).length) box.append(h("div", { class: "empty" }, h("div", { class: "empty-ico" }, "🔍"), h("b", {}, "Tidak ada yang cocok"), h("span", { class: "muted small" }, "Coba filter atau kata lain.")));
  if (!(S.items || []).length) box.append(h("div", { class: "empty" }, h("div", { class: "empty-ico" }, "🎞"),
    h("b", {}, "Belum ada proyek"), h("span", { class: "muted small" }, "Pilih salah satu jenis video di atas untuk mulai. AI bisa menuliskan ceritanya untukmu.")));
  for (const p of items) {
    const thumb = h("div", { class: "thumb " + (p.mode === "2d" ? "m2d" : "m3d") + (p.aspect === "16:9" ? " wide" : "") },
      p.has_poster ? h("img", { src: `/api/projects/${p.id}/file/poster.jpg?v=${p.updated_at}`, alt: "", loading: "lazy" }) : h("span", { class: "thumb-ico" }, p.mode === "2d" ? "✦" : "🎬"),
      h("span", { class: "badge mode" }, p.mode === "2d" ? "2D" : "3D"),
      p.has_video ? h("span", { class: "badge state" + (p.video_fresh ? " ok" : "") }, p.video_fresh ? "✓ Video siap" : "Video lama") : null,
      h("span", { class: "play-hint" }, "Buka ▸"));
    box.append(h("div", { class: "pcard", onclick: () => (location.hash = `#p/${p.id}`) }, thumb,
      h("div", { class: "meta" },
        h("div", { class: "meta-txt" }, h("b", { title: p.title }, p.title), h("span", { class: "muted small" }, ago(p.updated_at))),
        h("button", { class: "icon-btn", title: "Hapus proyek", onclick: async (e) => {
          e.stopPropagation();
          if (!confirm(`Hapus proyek "${p.title}"?`)) return;
          try { await api(`/api/projects/${p.id}`, { method: "DELETE" }); showList(); } catch (err) { toast(err.message, true); }
        } }, "🗑"))));
  }
}
function ago(ts) {
  const t = typeof ts === "number" ? (ts > 1e12 ? ts : ts * 1000) : Date.parse(ts);
  if (!t) return "";
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  return m < 1 ? "baru saja" : m < 60 ? `${m} menit lalu` : m < 1440 ? `${Math.round(m / 60)} jam lalu` : m < 43200 ? `${Math.round(m / 1440)} hari lalu` : new Date(t).toLocaleDateString("id-ID");
}
$("#proj-filter").addEventListener("click", (e) => {
  const f = e.target.closest("button")?.dataset.f;
  if (!f) return;
  S.filter = f;
  for (const b of $("#proj-filter").querySelectorAll("button")) b.classList.toggle("on", b.dataset.f === f);
  renderProjects();
});
$("#proj-search").addEventListener("input", () => renderProjects());
async function newProject(mode) {
  const p = await api("/api/projects", { method: "POST", body: { mode } });
  location.hash = `#p/${p.id}`;
}
$("#new-3d").onclick = () => newProject("3d").catch((e) => toast(e.message, true));
$("#new-2d").onclick = () => newProject("2d").catch((e) => toast(e.message, true));
// A script written by Claude on claude.ai with the MYA Motion skill (or any saved .json): same studio rules, same render.
$("#new-import").onclick = () => {
  $("#import-text").value = "";
  $("#import-skill").hidden = !S.me?.user?.is_admin;
  $("#import-dlg").showModal();
};
$("#import-skill-dl").onclick = async (e) => {
  e.preventDefault();
  try {
    const blob = await (await api("/api/skill/mya-motion.zip", { raw: true })).blob();
    const a = h("a", { href: URL.createObjectURL(blob), download: "mya-motion.zip" });
    document.body.append(a); a.click(); a.remove();
  } catch (err) { toast(err.message, true); }
};
$("#import-file").onchange = async (e) => {
  const f = e.target.files[0];
  if (f) $("#import-text").value = await f.text();
  e.target.value = "";
};
$("#import-go").onclick = async (e) => {
  e.preventDefault();
  const text = $("#import-text").value.trim();
  if (!text) return toast("Tempel JSON naskah atau pilih file dulu", true);
  try {
    const p = await api("/api/projects/import", { method: "POST", body: { project: text } });
    $("#import-dlg").close();
    toast(`Naskah "${p.title}" diimpor`);
    location.hash = `#p/${p.id}`;
  } catch (err) { toast(err.message, true); }
};

// ---------- editor ----------
async function openEditor(pid) {
  show("editor");
  const { project, summary } = await api(`/api/projects/${pid}`);
  S.project = project;
  S.pid = pid;
  if (!S.voices.length) S.voices = (await api("/api/voices")).profiles;
  $("#p-title").value = project.title;
  $("#p-mode").textContent = project.mode === "2d" ? "Motion graphic 2D" : "Cerita 3D";
  $("#tabbtn-chars").hidden = project.mode === "2d";
  $("#stepbtn-vo").hidden = project.mode === "2d";
  $("#add-unit").textContent = project.mode === "2d" ? "＋ Beat" : "＋ Adegan";
  $("#vo-box").hidden = project.mode === "2d";
  // A 2D project that already holds product data opens on the promo form.
  $("#ai-kind").value = project.mode === "2d" && project.promo && project.promo.nama ? "promo" : "explainer";
  renderVo();
  renderDub();
  renderPromo();
  renderRefs();
  renderIdeas();
  refreshStylePickers();
  $("#save-state").textContent = "";
  renderStory();
  const filled = project.mode === "2d" ? project.beats.length : project.scenes.some((s) => s.lines.length);
  setStep(filled ? "story" : "ai");
  renderChars();
  renderSettings();
  showResult(summary);
  $("#job").hidden = true;
  $("#thumbs").hidden = true;
  showThumbs();
  reloadPreview();
  const running = (await api(`/api/jobs?pid=${pid}`)).find((j) => j.status === "queued" || j.status === "running");
  if (running) trackJob(running);
}

// ---------- editor steps (left column): one panel at a time ----------
const STEP_PANEL = { ide: "#step-ide", vo: "#step-vo", ai: "#step-ai", story: "#tab-story", chars: "#tab-chars", settings: "#tab-settings" };
function setStep(name) {
  if ($(`#steps [data-step="${name}"]`)?.hidden) name = "story";
  S.step = name;
  for (const b of $("#steps").querySelectorAll("[data-step]")) b.classList.toggle("active", b.dataset.step === name);
  for (const [k, sel] of Object.entries(STEP_PANEL)) $(sel).hidden = k !== name;
  updateSteps();
}
const setTab = setStep;
function updateSteps() {
  const p = S.project;
  if (!p) return;
  const two = p.mode === "2d";
  const n = two ? p.beats.length : p.scenes.length;
  const lines = two ? n : p.scenes.reduce((a, s) => a + s.lines.length, 0);
  $("#step-story-name").textContent = two ? "Beat" : "Adegan";
  $("#step-story-hint").textContent = lines ? (two ? `${n} beat` : `${n} adegan · ${lines} baris`) : "Belum ada isi";
  $("#step-ai-hint").textContent = two ? "Explainer / promosi" : "Naskah otomatis";
  const mark = (step, txt) => { const e = $(`#steps [data-step="${step}"] em`); if (e) e.textContent = txt; };
  mark("story", lines ? "✓" : "");
  mark("ai", lines ? "✓" : "");
  mark("vo", p.vo ? "✓" : "");
  mark("chars", two ? "" : String(p.characters.length || ""));
}
function goStep(name) { setStep(name); $(".edit-col").scrollIntoView({ behavior: "smooth", block: "start" }); }
$("#steps").addEventListener("click", (e) => { const b = e.target.closest("[data-step]"); if (b) goStep(b.dataset.step); });

function changed({ rerender = null } = {}) {
  $("#save-state").textContent = "Belum disimpan…";
  if (rerender === "story") renderStory();
  if (rerender === "chars") { renderChars(); renderStory(); }
  clearTimeout(S.saveTimer);
  S.saveTimer = setTimeout(save, 700);
}
async function save() {
  clearTimeout(S.saveTimer);
  try {
    const { summary } = await api(`/api/projects/${S.pid}`, { method: "PUT", body: S.project });
    $("#save-state").textContent = "Tersimpan ✓";
    showResult(summary);
    if (!P.playing) { clearTimeout(S.previewTimer); S.previewTimer = setTimeout(reloadPreview, 300); }
  } catch (e) { $("#save-state").textContent = "Gagal simpan"; toast(e.message, true); }
}
$("#p-title").addEventListener("input", (e) => { S.project.title = e.target.value; changed(); });

// story (3D scenes or 2D beats)
function charName(id) { return (S.project.characters.find((c) => c.id === id) || {}).name || id; }
function charOptions(sel) {
  const map = { narator: "Narator" };
  for (const c of S.project.characters) map[c.id] = c.name;
  return options(map, sel);
}
function move(arr, i, d) { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; }

// Expressive tags on a line: the textarea gets a small 🏷 / ✨ toolbar (not in voiceover mode: the voice is final).
const tagLoad = () => api("/api/tags");
const tagAuto = async (text) => (await api("/api/ai/autotag", { method: "POST", body: { text, model: $("#ai-model").value } })).text;
function withTags(ta, vo) {
  if (vo || !window.TagPicker) return ta;
  const wrap = h("div", { class: "ta-tags" });
  const bar = h("div", { class: "tagbar mini-bar" });
  wrap.append(bar, ta);
  TagPicker.attach(ta, { load: tagLoad, auto: tagAuto, toolbar: bar, label: false });
  return wrap;
}
$("#dress-all").onclick = async () => {
  const btn = $("#dress-all");
  btn.disabled = true;
  try {
    await save();
    const r = await api(`/api/projects/${S.pid}/autodress`, { method: "POST", body: {} });
    applyProject(r.project, r.summary);
    const d = r.dressed || {};
    const parts = [[d.objects, "objek"], [d.props, "properti"], [d.vfx, "efek baris"], [d.effects, "efek suasana"], [d.characters, "tokoh"],
      [d.actions, "gerakan"], [d.moves, "perpindahan tempat"], [d.ui, "layar HP"], [d.emotions, "ekspresi"]].filter(([v]) => v).map(([v, k]) => `${v} ${k}`);
    $("#tag-all-msg").textContent = parts.length ? `Ditambahkan: ${parts.join(", ")}.` : "Tidak ada yang perlu ditambahkan dari isi cerita.";
  } catch (e) { toast(e.message, true); }
  btn.disabled = false;
};
// Several openings from one story: try a different hook without touching the rest.
$("#hook-alt").onclick = async () => {
  const first = S.project.scenes[0]?.lines[0];
  if (!first || !first.text.trim()) return toast("Tulis cerita dulu", true);
  const btn = $("#hook-alt"), box = $("#hook-box");
  btn.disabled = true;
  box.hidden = false;
  box.replaceChildren(h("p", { class: "muted small" }, "AI sedang menulis 3 versi pembuka…"));
  try {
    await save();
    const r = await api(`/api/projects/${S.pid}/hooks`, { method: "POST", body: { model: $("#ai-model").value } });
    const who = (l) => (l.char === "narator" ? "Narator" : charName(l.char));
    box.replaceChildren(h("div", { class: "muted small" }, `Pembuka sekarang: “${first.text}”. Pilih yang paling bikin penasaran:`),
      ...r.variants.map((v) => h("div", { class: "card hook-card" },
        h("b", {}, v.label),
        ...v.lines.map((l) => h("div", { class: "small" }, `${who(l)}: “${l.text}”`)),
        h("button", { class: "mini primary", onclick: () => {
          S.project.scenes[0].lines.splice(0, 1, ...v.lines.map((l) => ({ ...l, id: rid("l") })));
          box.hidden = true;
          changed({ rerender: "story" });
          toast("Pembuka diganti. Tekan Siapkan suara lagi untuk mendengarnya.");
        } }, "Pakai pembuka ini"))),
      h("button", { class: "mini", onclick: () => { box.hidden = true; } }, "Tutup"));
  } catch (e) { box.replaceChildren(h("p", { class: "err small" }, e.message)); }
  btn.disabled = false;
};
$("#tag-all").onclick = async () => {
  const lines = S.project.scenes.flatMap((s) => s.lines).filter((l) => l.text.trim());
  if (!lines.length) return toast("Belum ada baris", true);
  const btn = $("#tag-all");
  btn.disabled = true;
  $("#tag-all-msg").textContent = "AI sedang menandai ekspresi…";
  try {
    const r = await api("/api/ai/autotag", { method: "POST", body: { texts: lines.map((l) => l.text), model: $("#ai-model").value } });
    let n = 0;
    r.texts.forEach((t, i) => { if (t && t !== lines[i].text) { lines[i].text = t; n++; } });
    $("#tag-all-msg").textContent = `${n} baris diberi tag. Cek lalu tekan Siapkan suara.`;
    changed({ rerender: "story" });
  } catch (e) { $("#tag-all-msg").textContent = e.message; toast(e.message, true); }
  btn.disabled = false;
};
const fmtT = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
function renderStory() {
  renderCastVoices();
  updateSteps();
  const vo = !!S.project.vo;
  $("#add-unit").hidden = vo;
  $("#tag-all-row").hidden = S.project.mode === "2d";
  $("#tag-all").hidden = vo;
  const box = $("#story-list");
  box.replaceChildren();
  const C = S.catalog;
  if (S.project.mode === "2d") {
    S.project.beats.forEach((b, i) => box.append(beatCard(b, i)));
    return;
  }
  S.project.scenes.forEach((sc, si) => {
    const card = h("div", { class: "card" });
    card.append(h("div", { class: "scene-head" },
      h("h3", {}, `Adegan ${si + 1}`, h("span", {},
        vo && sc.lines[0] && sc.lines[0].vs !== undefined ? h("span", { class: "muted small mono" }, fmtT(sc.lines[0].vs) + " ") : null,
        vo ? (si > 0 ? h("button", { class: "mini", title: "Gabung dengan adegan sebelumnya", onclick: () => {
          S.project.scenes[si - 1].lines.push(...sc.lines); S.project.scenes.splice(si, 1); changed({ rerender: "story" }); } }, "⤒ gabung") : null)
          : h("button", { class: "mini", onclick: () => { move(S.project.scenes, si, -1); changed({ rerender: "story" }); } }, "↑"), " ",
        vo ? null : h("button", { class: "mini", onclick: () => { move(S.project.scenes, si, 1); changed({ rerender: "story" }); } }, "↓"), " ",
        vo ? null : h("button", { class: "mini danger", onclick: () => { if (confirm("Hapus adegan ini?")) { S.project.scenes.splice(si, 1); changed({ rerender: "story" }); } } }, "Hapus"))),
      h("label", {}, "Lokasi", h("select", { onchange: (e) => { sc.location = e.target.value; changed(); } }, options(C.locations, sc.location))),
      h("label", {}, "Musik adegan", h("select", { onchange: (e) => { sc.mood = e.target.value; changed(); } },
        options(Object.fromEntries(Object.entries(C.musicMoods).filter(([k]) => k !== "none")), sc.mood || "auto"))),
      h("label", {}, "Waktu", h("select", { onchange: (e) => { sc.time = e.target.value; changed(); } }, options(C.times, sc.time || "siang"))),
      h("label", {}, "Figuran (luar ruangan)", h("select", { onchange: (e) => { sc.extras = +e.target.value; changed(); } },
        options({ "-1": "Otomatis", 0: "Tidak ada", 1: "1", 2: "2", 3: "3", 4: "4", 5: "5", 6: "6" }, String(sc.extras ?? -1))))));
    // Scene objects from the library (167 CC0 models): chosen chips + a searchable add box.
    sc.objects = sc.objects || [];
    sc.effects = sc.effects || [];
    const L = C.objectLib || {};
    const objs = h("div", { class: "cast" }, h("span", { class: "muted small" }, `Objek latar (${sc.objects.length}/8):`));
    for (const k of sc.objects) {
      objs.append(h("span", { class: "chip on" }, (L[k] && L[k].label) || k,
        h("button", { class: "chip-x", title: "Hapus objek", onclick: () => { sc.objects = sc.objects.filter((x) => x !== k); changed({ rerender: "story" }); } }, "×")));
    }
    if (sc.objects.length < 8) {
      const inp = h("input", { class: "obj-add", list: "obj-list", placeholder: "+ tambah objek (cari: kucing, kulkas, ambulans…)" });
      inp.onchange = () => {
        const v = inp.value.trim().toLowerCase();
        const id = Object.keys(L).find((k) => k === v || L[k].label.toLowerCase() === v || `${(C.objectCats || {})[L[k].cat]} · ${L[k].label}`.toLowerCase() === v);
        if (id && !sc.objects.includes(id)) { sc.objects.push(id); changed({ rerender: "story" }); }
        else inp.value = "";
      };
      objs.append(inp);
    }
    card.append(objs);
    const effs = h("div", { class: "cast" }, h("span", { class: "muted small" }, "Efek suasana:"));
    for (const [k, label] of Object.entries(C.sceneEffects || {})) {
      effs.append(h("label", { class: "chip" }, h("input", { type: "checkbox", checked: sc.effects.includes(k), onchange: (e) => {
        sc.effects = e.target.checked ? [...sc.effects, k].slice(0, 3) : sc.effects.filter((x) => x !== k);
        changed();
      } }), label));
    }
    card.append(effs);
    const cast = h("div", { class: "cast" }, h("span", { class: "muted small" }, "Pemain (maks 6):"));
    for (const c of S.project.characters) {
      cast.append(h("label", { class: "chip" }, h("input", { type: "checkbox", checked: sc.cast.includes(c.id), onchange: (e) => {
        if (e.target.checked) { if (sc.cast.length >= 6) { e.target.checked = false; return toast("Maksimal 6 tokoh per adegan", true); } sc.cast.push(c.id); }
        else sc.cast = sc.cast.filter((x) => x !== c.id);
        changed();
      } }), c.name));
    }
    card.append(cast);
    sc.lines.forEach((l, li) => {
      card.append(h("div", { class: "line" },
        h("select", { onchange: (e) => { l.char = e.target.value; if (l.char !== "narator" && !sc.cast.includes(l.char) && sc.cast.length < 6) { sc.cast.push(l.char); changed({ rerender: "story" }); } else changed(); } }, charOptions(l.char)),
        withTags(h("textarea", { rows: 2, maxlength: 300, placeholder: l.char === "narator" ? "Narasi (dibacakan narator)…" : "Dialog…", oninput: (e) => { l.text = e.target.value; changed(); } }, l.text), vo),
        h("div", { class: "opts" },
          l.char === "narator" ? h("select", { title: "Pemeran yang beraksi di layar saat narasi", onchange: (e) => { l.actor = e.target.value; changed(); } },
            options({ "": "(tanpa pemeran)", ...Object.fromEntries(S.project.characters.map((c) => [c.id, "🎭 " + c.name])) }, l.actor || "")) : null,
          h("select", { title: "Properti yang dipegang", onchange: (e) => { l.prop = e.target.value; changed({ rerender: "story" }); } }, options({ ...C.props, ...Object.fromEntries(Object.entries(C.handObjects || {}).map(([k, v]) => [k, "🧺 " + v])) }, l.prop || "")),
          h("select", { title: "Efek visual di baris ini", onchange: (e) => { l.vfx = e.target.value; changed(); } }, options(C.lineVfx || { "": "(tanpa efek)" }, l.vfx || "")),
          l.prop && ["hp", "uang", "amplop", "buku", "kertas", "hadiah", "piala"].includes(l.prop)
            ? h("input", { value: l.propText || "", maxlength: 24, placeholder: "Teks di benda (mis. Saldo: Rp5.000)", style: "flex:2;min-width:160px", oninput: (e) => { l.propText = e.target.value; changed(); } }) : null,
          h("select", { title: "Ekspresi", onchange: (e) => { l.emotion = e.target.value; changed(); } }, options(C.emotions, l.emotion)),
          h("select", { title: "Gerakan", onchange: (e) => { l.action = e.target.value; changed(); } }, options(C.actions, l.action)),
          h("select", { title: "Pindah tempat (berjalan/berlari sungguhan)", onchange: (e) => { l.move = e.target.value; changed({ rerender: "story" }); } },
            options(Object.fromEntries(Object.entries(C.moves || { "": "(tetap di tempat)" }).map(([k, v]) => [k, k ? "🚶 " + v : v])), l.move || "")),
          l.move && ["mendekat", "kejar"].includes(l.move) ? h("select", { title: "Mendekati/mengejar siapa", onchange: (e) => { l.target = e.target.value; changed(); } },
            options({ "": "(lawan bicara)", ...Object.fromEntries(sc.cast.filter((c) => c !== (l.char === "narator" ? l.actor : l.char)).map((c) => [c, "→ " + charName(c)])) }, l.target || "")) : null,
          h("select", { title: "Sisipan layar HP penuh", onchange: (e) => { l.ui = e.target.value ? { ...(l.ui || {}), type: e.target.value } : null; changed({ rerender: "story" }); } },
            options(C.uiInserts || { "": "(tanpa layar HP)" }, (l.ui && l.ui.type) || "")),
          l.ui ? h("input", { value: l.ui.dari || "", maxlength: 30, placeholder: "Dari (nama di layar)", style: "min-width:120px", oninput: (e) => { l.ui.dari = e.target.value; changed(); } }) : null,
          l.ui && l.ui.type !== "telepon" ? h("input", { value: l.ui.teks || "", maxlength: 160, placeholder: "Isi pesan di layar", style: "flex:2;min-width:160px", oninput: (e) => { l.ui.teks = e.target.value; changed(); } }) : null,
          vo ? h("span", { class: "tools" },
            h("span", { class: "muted small mono", title: "Waktu di voice over" }, l.vs !== undefined ? `${fmtT(l.vs)}–${fmtT(l.ve)}` : "(tanpa waktu)"),
            li > 0 ? h("button", { class: "mini", title: "Mulai adegan baru dari baris ini", onclick: () => {
              const rest = sc.lines.splice(li);
              S.project.scenes.splice(si + 1, 0, { ...sc, id: rid("s"), cast: [...sc.cast], objects: [...(sc.objects || [])], lines: rest });
              changed({ rerender: "story" });
            } }, "✂ adegan baru") : null)
          : h("span", { class: "tools" },
            h("button", { class: "mini", onclick: () => { move(sc.lines, li, -1); changed({ rerender: "story" }); } }, "↑"),
            h("button", { class: "mini", onclick: () => { move(sc.lines, li, 1); changed({ rerender: "story" }); } }, "↓"),
            h("button", { class: "mini danger", onclick: () => { sc.lines.splice(li, 1); changed({ rerender: "story" }); } }, "✕")))));
    });
    if (!vo) card.append(h("button", { class: "mini", onclick: () => {
      const last = sc.lines[sc.lines.length - 1];
      const other = sc.cast.find((c) => c !== (last && last.char)) || sc.cast[0] || "narator";
      sc.lines.push({ id: rid("l"), char: other, actor: "", text: "", emotion: "normal", action: "bicara", prop: "", propText: "" });
      changed({ rerender: "story" });
    } }, "＋ Baris dialog"));
    box.append(card);
  });
}

function beatCard(b, i) {
  const C = S.catalog;
  const set = (k) => (e) => { b[k] = e.target.value; changed(); };
  const fields = h("div", { class: "beat-fields" },
    h("label", {}, "Tipe tampilan", h("select", { onchange: (e) => { b.type = e.target.value; changed({ rerender: "story" }); } }, options(C.beatTypes, b.type))),
    h("label", {}, "Judul layar (*kata* = disorot)", h("input", { value: b.headline, maxlength: 120, oninput: set("headline") })),
    h("label", { class: "full" }, "Narasi (dibacakan)", h("textarea", { rows: 2, maxlength: 400, oninput: set("text") }, b.text)));
  if (b.type === "poin") fields.append(h("label", {}, "Ikon (emoji)", h("input", { value: b.icon, maxlength: 8, oninput: set("icon") })));
  if (b.type === "angka") fields.append(h("label", {}, "Angka (mis. 87% / Rp 5 juta)", h("input", { value: b.value, maxlength: 24, oninput: set("value") })));
  if (b.type === "daftar") fields.append(h("label", { class: "full" }, "Poin daftar (satu per baris)", h("textarea", { rows: 4, oninput: (e) => { b.items = e.target.value.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 6); changed(); } }, (b.items || []).join("\n"))));
  if (b.type === "banding") {
    for (const side of ["left", "right"]) {
      b[side] = b[side] || { title: "", desc: "" };
      fields.append(h("label", {}, side === "left" ? "Kiri: judul" : "Kanan: judul", h("input", { value: b[side].title, maxlength: 30, oninput: (e) => { b[side].title = e.target.value; changed(); } })));
      fields.append(h("label", {}, side === "left" ? "Kiri: keterangan" : "Kanan: keterangan", h("input", { value: b[side].desc, maxlength: 90, oninput: (e) => { b[side].desc = e.target.value; changed(); } })));
    }
  }
  // promo beats: picture, frame, price, testimonial, button + link
  if (["produk", "cta", "testimoni"].includes(b.type)) {
    const pics = { "": b.type === "cta" ? "(logo otomatis)" : "(tanpa gambar)", ...Object.fromEntries((S.project.media || []).map((m) => [m.id, "🖼 " + (m.name || m.id)])) };
    fields.append(h("label", {}, b.type === "testimoni" ? "Foto pemberi testimoni" : "Gambar", h("select", { onchange: (e) => { b.media = e.target.value; changed(); } }, options(pics, b.media || ""))));
  }
  if (b.type === "produk") fields.append(h("label", {}, "Bingkai", h("select", { onchange: (e) => { b.frame = e.target.value; changed(); } },
    options({ hp: "📱 Layar HP (aplikasi)", browser: "🌐 Browser (website)", foto: "🖼 Foto (barang/jasa)" }, b.frame || "hp"))));
  if (b.type === "fitur") fields.append(h("label", { class: "full" }, "Manfaat (satu per baris, awali emoji)", h("textarea", { rows: 4, oninput: (e) => { b.items = e.target.value.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 4); changed(); } }, (b.items || []).join("\n"))));
  if (b.type === "harga") fields.append(
    h("label", {}, "Harga sekarang", h("input", { value: b.value, maxlength: 24, placeholder: "Rp49.000", oninput: set("value") })),
    h("label", {}, "Harga coret (opsional)", h("input", { value: b.old || "", maxlength: 24, placeholder: "Rp99.000", oninput: set("old") })),
    h("label", {}, "Label (opsional)", h("input", { value: b.badge || "", maxlength: 24, placeholder: "Hemat 50%", oninput: set("badge") })),
    h("label", {}, "Syarat singkat", h("input", { value: b.sub || "", maxlength: 120, oninput: set("sub") })));
  if (b.type === "testimoni") fields.append(h("label", {}, "Nama pemberi testimoni", h("input", { value: b.who || "", maxlength: 40, oninput: set("who") })));
  if (b.type === "cta") fields.append(
    h("label", {}, "Tulisan tombol", h("input", { value: b.value, maxlength: 24, placeholder: "Coba Gratis", oninput: set("value") })),
    h("label", {}, "Link", h("input", { value: b.url || "", maxlength: 60, placeholder: "tokoku.com", oninput: set("url") })));
  if (["judul", "poin", "kutipan"].includes(b.type)) fields.append(h("label", { class: "full" }, b.type === "kutipan" ? "Sumber kutipan" : "Teks kecil", h("input", { value: b.sub, maxlength: 120, oninput: set("sub") })));
  return h("div", { class: "card" },
    h("div", { class: "scene-head" }, h("h3", {}, `Beat ${i + 1}`, h("span", {},
      h("button", { class: "mini", onclick: () => { move(S.project.beats, i, -1); changed({ rerender: "story" }); } }, "↑"), " ",
      h("button", { class: "mini", onclick: () => { move(S.project.beats, i, 1); changed({ rerender: "story" }); } }, "↓"), " ",
      h("button", { class: "mini danger", onclick: () => { S.project.beats.splice(i, 1); changed({ rerender: "story" }); } }, "Hapus")))),
    fields);
}

$("#add-unit").onclick = () => {
  if (S.project.mode === "2d") S.project.beats.push({ id: rid("b"), type: "poin", text: "", headline: "", sub: "", items: [], value: "", icon: "💡", left: { title: "", desc: "" }, right: { title: "", desc: "" } });
  else {
    const cast = S.project.characters.slice(0, 2).map((c) => c.id);
    S.project.scenes.push({ id: rid("s"), location: "ruang_tamu", mood: "auto", time: "siang", objects: [], extras: -1, cast, lines: [{ id: rid("l"), char: cast[0] || "narator", text: "", emotion: "normal", action: "bicara" }] });
  }
  changed({ rerender: "story" });
};

// voice editor (characters & narrator)
const GENDER = { male: "Laki-laki", female: "Perempuan" };
const AGE = { child: "Anak", teenager: "Remaja", "young adult": "Dewasa muda", "middle-aged": "Paruh baya", elderly: "Lansia" };
const PITCH = { "very low pitch": "Sangat rendah", "low pitch": "Rendah", "moderate pitch": "Sedang", "high pitch": "Tinggi", "very high pitch": "Sangat tinggi" };
function parseInstruct(s) {
  const parts = String(s || "").split(",").map((x) => x.trim());
  return { g: parts.find((p) => GENDER[p]) || "female", a: parts.find((p) => AGE[p]) || "young adult", p: parts.find((p) => PITCH[p]) || "moderate pitch" };
}
function voiceEditor(v, sampleText) {
  const wrap = h("div", { class: "full" });
  const draw = () => {
    wrap.replaceChildren();
    const ins = parseInstruct(v.instruct);
    const setIns = (k) => (e) => { ins[k] = e.target.value; v.instruct = `${ins.g}, ${ins.a}, ${ins.p}`; changed(); };
    const row = h("div", { class: "row wrap" },
      h("label", {}, "Sumber suara", h("select", { onchange: (e) => {
        v.type = e.target.value;
        v.keepDesign = v.type === "design";
        if (v.type === "profile" && !v.profile_id && S.voices[0]) v.profile_id = S.voices[0].id;
        if (v.type === "bank" && !v.bank) v.bank = Object.keys(S.catalog.voiceBank)[0];
        changed(); draw();
      } }, options({ bank: "Suara Indonesia (rekaman manusia)", profile: "Profil suara saya (MYA Voice)", design: "Desain AI (kurang natural)" }, v.type))));
    if (v.type === "bank") {
      row.append(h("label", {}, "Suara", h("select", { onchange: (e) => { v.bank = e.target.value; changed(); } }, options(S.catalog.voiceBank, v.bank))));
    } else if (v.type === "profile") {
      const map = {};
      for (const p of S.voices) map[p.id] = p.name + (p.demo ? " (demo)" : "");
      row.append(h("label", {}, "Profil", Object.keys(map).length
        ? h("select", { onchange: (e) => { v.profile_id = e.target.value; changed(); } }, options(map, v.profile_id))
        : h("span", { class: "muted small" }, "Belum ada profil. Buat di MYA Voice.")));
    } else {
      row.append(
        h("label", {}, "Jenis", h("select", { onchange: setIns("g") }, options(GENDER, ins.g))),
        h("label", {}, "Usia", h("select", { onchange: setIns("a") }, options(AGE, ins.a))),
        h("label", {}, "Nada", h("select", { onchange: setIns("p") }, options(PITCH, ins.p))),
        h("label", {}, "Variasi #", h("input", { type: "number", value: v.seed, min: 0, max: 999999, oninput: (e) => { v.seed = parseInt(e.target.value || "0", 10); changed(); } })));
    }
    row.append(h("label", {}, `Kecepatan ${Number(v.speed).toFixed(2)}×`, h("input", { type: "range", min: 0.7, max: 1.4, step: 0.05, value: v.speed, oninput: (e) => { v.speed = parseFloat(e.target.value); e.target.parentElement.firstChild.textContent = `Kecepatan ${v.speed.toFixed(2)}×`; changed(); } })));
    const btn = h("button", { class: "mini", onclick: () => playVoice(v, sampleText(), btn) }, "▶ Dengar suara");
    row.append(btn);
    wrap.append(row);
  };
  draw();
  return wrap;
}

async function playVoice(v, text, btn) {
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Membuat…";
  try {
    const r = await api("/api/voice/preview", { method: "POST", body: { voice: v, text, language: S.project.language, lexicon: S.project.options.lexicon || [] }, raw: true });
    new Audio(URL.createObjectURL(await r.blob())).play();
    refreshQuota();
  } catch (e) { toast(e.message, true); }
  btn.disabled = false;
  btn.textContent = label;
}

// ---------- dubbing voices: picked before generating (AI box) and switched per speaker (story tab) ----------
function voiceLabel(id) {
  const i = (S.catalog.voiceInfo || {})[id] || {};
  return `${i.gender === "female" ? "👩" : "👨"} ${S.catalog.voiceBank[id] || id}${i.studio ? " ⭐" : ""}`;
}
const voiceRef = (v) => (v.type === "bank" ? "bank:" + v.bank : v.type === "profile" ? "profile:" + v.profile_id : "design");
function setVoiceRef(v, ref) {
  const i = ref.indexOf(":"), kind = ref.slice(0, i), id = ref.slice(i + 1);
  if (kind === "bank") Object.assign(v, { type: "bank", bank: id });
  else if (kind === "profile") Object.assign(v, { type: "profile", profile_id: id });
  delete v.keepDesign;
}
function voiceSelect(cur, onpick, auto) {
  const sel = h("select", { onchange: (e) => onpick(e.target.value) });
  if (auto) sel.append(h("option", { value: "", selected: !cur }, auto));
  if (cur === "design") sel.append(h("option", { value: "design", selected: true }, "Desain AI (saat ini)"));
  const ids = Object.keys(S.catalog.voiceBank);
  // Studio recordings (⭐) first, they are the clearest.
  ids.sort((a, b) => !!(S.catalog.voiceInfo || {})[b]?.studio - !!(S.catalog.voiceInfo || {})[a]?.studio);
  sel.append(h("optgroup", { label: "Suara Indonesia (⭐ = rekaman studio)" }, ids.map((id) => h("option", { value: "bank:" + id, selected: cur === "bank:" + id }, voiceLabel(id)))));
  const bankNames = new Set(Object.values(S.catalog.voiceBank));
  const mine = S.voices.filter((p) => !bankNames.has(p.name) || cur === "profile:" + p.id);
  if (mine.length) sel.append(h("optgroup", { label: "Profil MYA Voice" }, mine.map((p) => h("option", { value: "profile:" + p.id, selected: cur === "profile:" + p.id }, "🎤 " + p.name + (p.demo ? " (bawaan)" : "")))));
  return sel;
}
function renderDub() {
  const d = (S.project.options && S.project.options.dub) || {};
  S.dub = { narrator: d.narrator || "", pool: [...(d.pool || [])] };
  const sel = voiceSelect(S.dub.narrator, (r) => { S.dub.narrator = r; }, "Otomatis (AI yang pilih)");
  sel.id = "dub-narrator";
  $("#dub-narrator").replaceWith(sel);
  sel.closest("label").firstChild.textContent = S.project.mode === "2d" ? "🎙 Suara narator " : "🎙 Suara narator / tokoh pencerita ";
  $("#dub-pool-wrap").hidden = S.project.mode === "2d";
  const pool = $("#dub-pool");
  pool.replaceChildren();
  const ids = Object.keys(S.catalog.voiceBank).sort((a, b) => !!S.catalog.voiceInfo?.[b]?.studio - !!S.catalog.voiceInfo?.[a]?.studio);
  for (const id of ids) {
    const play = h("button", { class: "mini", type: "button", title: "Dengar contoh", onclick: () => playVoice({ type: "bank", bank: id, speed: 1 }, "Halo! Ini contoh suaraku untuk ceritamu.", play) }, "▶");
    pool.append(h("span", { class: "dub-item" + (S.dub.pool.includes(id) ? " on" : "") },
      h("label", { class: "chip" }, h("input", { type: "checkbox", checked: S.dub.pool.includes(id), onchange: (e) => {
        S.dub.pool = e.target.checked ? [...S.dub.pool, id] : S.dub.pool.filter((x) => x !== id);
        e.target.closest(".dub-item").classList.toggle("on", e.target.checked);
      } }), voiceLabel(id)), play));
  }
}
function renderCastVoices() {
  const box = $("#cast-voices");
  box.replaceChildren();
  const p = S.project;
  if (!p || p.vo) return;
  const sample = (id) => { for (const sc of p.scenes) for (const l of sc.lines) if (l.char === id && l.text) return l.text; return null; };
  const rows = [];
  const narrated = p.mode === "2d" ? p.beats.length > 0 : p.scenes.some((s) => s.lines.some((l) => l.char === "narator"));
  if (narrated && !(p.mode === "3d" && p.narrator.char))
    rows.push(["🎙 Narator", p.narrator.voice, () => (p.mode === "2d" ? p.beats[0] && p.beats[0].text : sample("narator")) || "Pada suatu sore, semuanya berawal."]);
  if (p.mode === "3d") for (const c of p.characters) rows.push([c.name + (p.narrator.char === c.id ? " (pencerita)" : ""), c.voice, () => sample(c.id) || `Halo, aku ${c.name}.`]);
  if (!rows.length) return;
  const card = h("div", { class: "card cast-voices" }, h("h3", {}, "🎙 Pemeran suara (dubbing)"),
    h("p", { class: "muted small" }, "Pilih suara untuk tiap pembicara, lalu tekan 🔊 Siapkan suara. ⭐ = rekaman studio paling jernih, 🎤 = profil MYA Voice."));
  for (const [name, v, text] of rows) {
    const btn = h("button", { class: "mini", onclick: () => playVoice(v, String(text()).slice(0, 200), btn) }, "▶ Dengar");
    card.append(h("div", { class: "cast-row" }, h("b", { class: "cast-name" }, name),
      voiceSelect(voiceRef(v), (r) => { setVoiceRef(v, r); changed({ rerender: "chars" }); }), btn));
  }
  box.append(card);
}

function renderChars() {
  const box = $("#char-list");
  box.replaceChildren();
  if (S.project.mode === "2d") return;
  const C = S.catalog;
  S.project.characters.forEach((c, ci) => {
    const L = c.look;
    const color = (k, label) => h("label", {}, label, h("input", { type: "color", value: L[k], oninput: (e) => { L[k] = e.target.value; changed(); } }));
    const colorOr = (k, label, d) => h("label", {}, label, h("input", { type: "color", value: L[k] || d, oninput: (e) => { L[k] = e.target.value; changed(); } }));
    const sel = (k, label, map) => h("label", {}, label, h("select", { onchange: (e) => { L[k] = e.target.value; changed(); } }, options(map, L[k])));
    const chk = (k, label) => h("label", { class: "chip" }, h("input", { type: "checkbox", checked: L[k], onchange: (e) => { L[k] = e.target.checked; changed(); } }), label);
    const presets = {};
    for (const [k, v] of Object.entries(C.characterPresets)) presets[k] = v.label;
    box.append(h("div", { class: "card char" },
      h("h3", {}, c.name || "Tokoh", h("button", { class: "mini danger", onclick: () => {
        if (!confirm(`Hapus tokoh ${c.name}?`)) return;
        S.project.characters.splice(ci, 1);
        for (const sc of S.project.scenes) { sc.cast = sc.cast.filter((x) => x !== c.id); for (const l of sc.lines) if (l.char === c.id) l.char = "narator"; }
        changed({ rerender: "chars" });
      } }, "Hapus")),
      h("label", {}, "Nama", h("input", { value: c.name, maxlength: 40, oninput: (e) => { c.name = e.target.value; changed(); }, onchange: () => changed({ rerender: "chars" }) })),
      h("label", {}, "Preset (ganti = reset tampilan & suara)", h("select", { onchange: (e) => {
        const p = C.characterPresets[e.target.value];
        c.preset = e.target.value;
        c.look = { glasses: false, mustache: false, skirt: false, ...p.look };
        c.voice = { ...c.voice, type: "design", instruct: p.voice.instruct, seed: p.voice.seed };
        changed({ rerender: "chars" });
      } }, options(presets, c.preset))),
      sel("age", "Usia tubuh", C.ages), sel("hair", "Rambut / penutup kepala", C.hairStyles),
      color("hairColor", "Warna rambut/hijab"), color("skin", "Warna kulit"), color("shirt", "Warna baju"),
      sel("motif", "Motif baju", C.motifs), color("pants", "Celana/rok"), color("shoes", "Sepatu"),
      h("div", { class: "checks" }, chk("glasses", "Kacamata"), chk("mustache", "Kumis"), chk("skirt", "Rok")),
      sel("outer", "Pakaian luar (gaya)", C.outers || {}), colorOr("outerColor", "Warna pakaian luar", "#2b2f3a"),
      sel("hat", "Topi", C.hats || {}), colorOr("hatColor", "Warna topi", "#1f1f1f"),
      h("div", { class: "checks" }, ...Object.entries(C.accessories || {}).map(([k, label]) => h("label", { class: "chip" },
        h("input", { type: "checkbox", checked: (L.acc || []).includes(k), onchange: (e) => {
          L.acc = (L.acc || []).filter((x) => x !== k).concat(e.target.checked ? [k] : []); changed();
        } }), label))),
      voiceEditor(c.voice, () => {
        for (const sc of S.project.scenes) for (const l of sc.lines) if (l.char === c.id && l.text) return l.text;
        return `Halo, aku ${c.name}.`;
      })));
  });
}

$("#add-char").onclick = () => {
  const C = S.catalog;
  const used = new Set(S.project.characters.map((c) => c.preset));
  const key = Object.keys(C.characterPresets).find((k) => !used.has(k)) || "teman";
  const p = C.characterPresets[key];
  let id = slug(p.label) || "tokoh";
  while (S.project.characters.some((c) => c.id === id)) id += "_";
  S.project.characters.push({ id, name: p.label, preset: key, look: { glasses: false, mustache: false, skirt: false, ...p.look }, voice: { type: "design", instruct: p.voice.instruct, seed: p.voice.seed, speed: 1 } });
  changed({ rerender: "chars" });
};

function renderSettings() {
  const C = S.catalog, p = S.project, o = p.options;
  const box = $("#settings-form");
  box.replaceChildren();
  const opt = (k, label, map) => h("label", {}, label, h("select", { onchange: (e) => { o[k] = e.target.value; changed(); } }, options(map, o[k])));
  const chk = (k, label) => h("label", { class: "chip" }, h("input", { type: "checkbox", checked: o[k], onchange: (e) => { o[k] = e.target.checked; changed(); } }), label);
  box.append(...[
    h("div", { class: "row wrap" },
      h("label", {}, "Format", h("select", { onchange: (e) => { p.aspect = e.target.value; changed(); layoutPhone(); } }, options({ "9:16": "9:16 TikTok/Shorts/Reels", "16:9": "16:9 YouTube" }, p.aspect))),
      h("label", {}, "Bahasa suara", h("select", { onchange: (e) => { p.language = e.target.value; changed(); } }, options({ id: "Indonesia", en: "Inggris", ms: "Melayu", jv: "Jawa", su: "Sunda" }, p.language)))),
    h("div", { class: "row wrap" }, opt("captionStyle", "Subtitle", C.captionStyles), opt("music", "Musik latar", C.musicMoods)),
    (C.videoStyles || []).length ? h("label", {}, "Gaya video", h("select", { class: "vstyle-select", onchange: (e) => {
      const v = S.vstyles[e.target.value];
      o.styleId = e.target.value;
      delete o.styleColors;
      if (v) { o.look = v.look; o.captionStyle = v.caption.gaya; if (p.mode === "2d") o.music = v.musik; } else delete o.direction;
      // Packs (animation styles from the skills) bring their own ink lines: on, or off for the Roblox Shorts look.
      if (p.mode === "3d") o.outline = !v?.paket || v.garis;
      changed(); renderSettings();
    } }, ...styleOptions(o.styleId || "", false))) : null,
    o.styleId ? h("div", { class: "vstyle-info", id: "set-vstyle-info" }) : null,
    opt("look", "Look video (efek film)", C.looks || { normal: "Normal" }),
    h("label", {}, `Volume musik ${Math.round(o.bgmVolume * 100)}%`, h("input", { type: "range", min: 0, max: 1, step: 0.05, value: o.bgmVolume, oninput: (e) => { o.bgmVolume = parseFloat(e.target.value); e.target.parentElement.firstChild.textContent = `Volume musik ${Math.round(o.bgmVolume * 100)}%`; changed(); } })),
    p.mode === "2d" ? opt("theme", "Tema 2D", C.themes2d) : null,
    p.mode === "2d" ? opt("sfxStyle", "Efek suara (transisi & elemen)", C.sfxStyles) : null,
    lexiconEditor(o),
    h("label", {}, "Kartu penutup (opsional)", h("input", { value: o.endCard || "", maxlength: 40, placeholder: "mis. BERSAMBUNG...", oninput: (e) => { o.endCard = e.target.value; changed(); } })),
    p.mode === "3d" ? h("label", {}, "Gaya cerita", h("select", { onchange: (e) => { p.style = e.target.value; changed(); } }, options(C.styles, p.style || "dialog"))) : null,
    h("div", { class: "checks" }, chk("titleCard", "Judul pembuka"), p.mode === "3d" ? chk("outline", "Garis tepi kartun") : null, p.mode === "3d" ? chk("showNames", "Nama pembicara di atas subtitle") : null),
    p.mode === "3d" ? h("label", {}, "Siapa narator?", h("select", { onchange: (e) => { p.narrator.char = e.target.value; changed(); renderSettings(); } },
      options({ "": "Narator terpisah (suara di bawah)", ...Object.fromEntries(p.characters.map((c) => [c.id, `${c.name} bercerita sendiri (orang pertama)`])) }, p.narrator.char || ""))) : null,
    p.mode === "3d" && p.narrator.char ? null : h("h3", {}, p.mode === "2d" ? "Suara narator" : "Suara narator (baris 'Narator')"),
    p.mode === "3d" && p.narrator.char ? null : voiceEditor(p.narrator.voice, () => (p.mode === "2d" ? (p.beats[0] && p.beats[0].text) : null) || "Pada suatu sore yang cerah, semuanya berawal dari secangkir teh.")].filter(Boolean));
  if (o.styleId) styleInfo($("#set-vstyle-info"), o.styleId);
}

// Video-style recipes (distilled from the 133 explainer-video styles)
function styleOptions(sel, withAuto, mode = S.project?.mode || "3d") {
  const groups = {};
  // The animation style packs of this project's kind come first; the other kind's packs are left out.
  for (const v of S.catalog.videoStyles || []) if (!v.paket || v.mode === mode) (groups[v.kategori_id] ||= []).push(v);
  const head = withAuto ? [h("option", { value: "auto", selected: sel === "auto" }, "✨ Otomatis: AI pilih gaya paling cocok"), h("option", { value: "none", selected: sel === "none" }, "Tanpa gaya khusus")]
    : [h("option", { value: "", selected: !sel }, "Tanpa gaya khusus")];
  return [...head, ...Object.entries(groups).map(([g, list]) => h("optgroup", { label: `${g} (${list.length})` },
    ...list.map((v) => h("option", { value: v.id, selected: v.id === sel }, v.nama + (v.kanal ? ` · ala ${v.kanal}` : "")))))];
}
function styleInfo(box, id) {
  box.replaceChildren();
  const v = S.vstyles[id];
  if (id === "auto") return box.append(h("p", { class: "muted small" }, `AI mencocokkan ide dengan ${Object.keys(S.vstyles).length} resep gaya, lalu menulis, menyutradarai, mewarnai, dan memotong video mengikuti gaya itu.`));
  if (!v) return;
  box.append(h("div", { class: "vstyle-card" },
    h("div", { class: "vstyle-pal" }, ...v.palet.map((c) => h("i", { style: `background:${c}` }))),
    h("b", {}, v.nama), h("span", { class: "muted small" }, ` ${v.kanal ? "ala " + v.kanal + " · " : ""}${v.nada} · tempo ${v.tempo} · kamera ${v.kamera}`),
    v.paket ? h("p", { class: "small muted" }, `🧩 Dari ${v.sumber} · subtitle ${S.catalog.captionStyles?.[v.caption.gaya] || v.caption.gaya}`) : null,
    h("p", { class: "small" }, "✍️ " + v.menulis), h("p", { class: "small" }, "🎬 " + v.visual)));
}
const STYLE_OPT_KEYS = ["styleId", "direction", "look", "captionStyle", "music", "styleColors", "outline"];

// Picture cards of the animation style packs (one per skill) above the long list, for the AI and voice-over panels.
function renderPackGrid(id) {
  const sel = $(`#${id}-vstyle`), box = $(`#${id}-packs`);
  if (!sel || !box) return;
  const mode = S.project?.mode || "3d";
  const packs = (S.catalog.videoStyles || []).filter((v) => v.paket && v.mode === mode);
  const pick = (val) => {
    sel.value = val;
    const v = S.vstyles[val];
    // A town-rule pack writes in the "Di kota ini..." format; switching away brings back the default narration.
    if (id === "ai" && v?.format && $("#ai-story-style").value !== "dialog") $("#ai-story-style").value = v.format === "kota" ? "kota" : "narasi";
    sel.onchange();
  };
  const card = (val, pic, name, note) => h("button", { type: "button", class: "pack-card" + (sel.value === val ? " on" : ""), title: note, onclick: () => pick(val) },
    pic, h("b", {}, name), h("small", {}, note));
  box.replaceChildren(!packs.length ? "" : card("auto", h("div", { class: "pk-auto" }, "✨"), "Otomatis", "AI memilih gaya yang cocok dengan cerita"),
    ...packs.map((v) => card(v.id, mode === "3d"
      ? h("img", { class: "pk-pic", src: `/web/img/packs/${v.id}.jpg`, alt: v.nama, loading: "lazy" })
      : h("div", { class: "pk-pal" }, ...v.palet.slice(0, 4).map((c) => h("i", { style: `background:${c}` }))),
    v.nama.split(" · ")[0], v.nama.split(" · ")[1] || v.cocok[0])));
}
function refreshStylePickers() {
  for (const id of ["ai", "vo"]) {
    const sel = $(`#${id}-vstyle`);
    const keep = sel.value && (sel.value === "auto" || sel.value === "none" || (S.vstyles[sel.value] && (!S.vstyles[sel.value].paket || S.vstyles[sel.value].mode === (S.project?.mode || "3d")))) ? sel.value : "auto";
    sel.replaceChildren(...styleOptions(keep, true));
    sel.value = keep;
    styleInfo($(`#${id}-vstyle-info`), keep);
    renderPackGrid(id);
  }
}

// Kamus pelafalan: words the voice should say differently (names, brands, slang). Numbers, money, times and common
// chat abbreviations are already handled by the server (app/id_text.py).
function lexiconEditor(o) {
  o.lexicon ||= [];
  const box = h("div", { class: "lexicon" });
  const draw = () => {
    box.replaceChildren(
      h("h3", {}, "🗣 Kamus pelafalan"),
      h("p", { class: "muted small" }, "Kata yang masih salah diucapkan suara AI (nama, merek, istilah). Tulis cara bacanya seperti diucapkan, mis. Kak Sari → kak sa-ri, Pak Darto → pak dar-to, iPhone → ai fon. Angka, Rupiah, jam, tanggal, dan singkatan chat (yg, bgt, gak) sudah otomatis."),
      ...o.lexicon.map((e, i) => h("div", { class: "row lex-row" },
        h("input", { value: e.tulis, maxlength: 40, placeholder: "Tulisan", oninput: (ev) => { e.tulis = ev.target.value; changed(); } }),
        h("span", {}, "→"),
        h("input", { value: e.ucap, maxlength: 80, placeholder: "Cara baca", oninput: (ev) => { e.ucap = ev.target.value; changed(); } }),
        h("button", { class: "mini", title: "Dengarkan", onclick: async () => {
          if (!e.tulis || !e.ucap) return toast("Isi tulisan dan cara bacanya dulu", true);
          const v = (S.project.characters[0] && S.project.characters[0].voice) || S.project.narrator.voice;
          try {
            const r = await api("/api/voice/preview", { method: "POST", body: { voice: v, text: `Halo, ini ${e.tulis}.`, language: S.project.language, lexicon: o.lexicon }, raw: true });
            new Audio(URL.createObjectURL(await r.blob())).play();
          } catch (err) { toast(err.message, true); }
        } }, "🔊"),
        h("button", { class: "mini danger", onclick: () => { o.lexicon.splice(i, 1); changed(); draw(); } }, "✕"))),
      o.lexicon.length < 60 ? h("button", { class: "mini", onclick: () => { o.lexicon.push({ tulis: "", ucap: "" }); draw(); } }, "+ Tambah kata") : null);
  };
  draw();
  return box;
}

// ---------- promo videos (2D): product data + uploaded logo/screenshots ----------
const PROMO_FIELDS = { brief: "pr-brief", nama: "pr-nama", link: "pr-link", apa: "pr-apa", untuk: "pr-untuk", keunggulan: "pr-unggul", harga: "pr-harga", ajakan: "pr-ajak", bukti: "pr-bukti" };
function promoData() {
  const pr = S.project.promo || (S.project.promo = { gambar: [], logo: "" });
  for (const [k, id] of Object.entries(PROMO_FIELDS)) pr[k] = $("#" + id).value.trim();
  return pr;
}
function renderPromo() {
  const two = S.project.mode === "2d";
  $("#kind-row").hidden = !two;
  const promo = two && $("#ai-kind").value === "promo";
  $("#promo-box").hidden = !promo;
  $("#ai-idea").closest("label").hidden = promo;
  $("#ai-story-style").closest("label").hidden = two;
  $("#ai-go").textContent = promo ? "📣 Buatkan video promosi" : two ? "Buatkan video" : "Buatkan cerita";
  if (!two) return;
  const pr = S.project.promo || {};
  for (const [k, id] of Object.entries(PROMO_FIELDS)) if (document.activeElement !== $("#" + id)) $("#" + id).value = pr[k] || "";
  renderWebFound(pr.web);
  const box = $("#pr-media");
  const media = (S.project.media || []).filter((m) => !m.ref);
  box.replaceChildren(...media.map((m) => {
    const role = pr.logo === m.id ? "Logo" : (pr.gambar || []).includes(m.id) ? `Gambar ${(pr.gambar || []).indexOf(m.id) + 1}` : m.web ? m.name : "";
    return h("div", { class: "media-item" },
      h("img", { src: `/api/projects/${S.pid}/media/${m.id}?v=${m.id}`, alt: m.name || "", title: m.desc || m.name || "" }),
      h("span", { class: "small" }, role || m.name || ""),
      m.desc ? h("span", { class: "desc" }, "👁 " + m.desc) : null,
      h("button", { class: "mini danger", title: "Hapus gambar", onclick: async () => {
        try {
          const r = await api(`/api/projects/${S.pid}/media/${m.id}`, { method: "DELETE" });
          if (pr.logo === m.id) pr.logo = "";
          pr.gambar = (pr.gambar || []).filter((x) => x !== m.id);
          S.project.media = r.project.media;
          changed(); renderPromo(); renderStory();
        } catch (e) { toast(e.message, true); }
      } }, "✕"));
  }));
}
// What the AI read on the product's website (features, prices, buttons), shown under the link field.
// The product login travels encrypted with the studio server's public key (RSA-OAEP): the online site relays requests
// through a database, and the password must not be readable there. Nothing is kept in the browser either.
async function sealLogin(user, pass) {
  if (!crypto.subtle) throw new Error("Browser ini tidak bisa mengenkripsi data login (buka lewat https)");
  const { spki } = await api("/api/webscan/key");
  const der = Uint8Array.from(atob(spki), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("spki", der, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["encrypt"]);
  const sealed = await crypto.subtle.encrypt({ name: "RSA-OAEP" }, key, new TextEncoder().encode(JSON.stringify({ u: user, p: pass })));
  return btoa(String.fromCharCode(...new Uint8Array(sealed)));
}
function renderWebFound(w) {
  const box = $("#pr-web");
  if (!w) { box.replaceChildren(); return; }
  const feats = (w.features || []).slice(0, 8).map((f) => h("li", {}, f.title));
  box.replaceChildren(...[
    h("div", {}, `✅ AI sudah membuka ${w.url.replace(/^https?:\/\//, "")}: ${(w.shots || []).length} screenshot, ${(w.features || []).length} fitur terbaca`
      + ((w.prices || []).length ? `, harga: ${w.prices.slice(0, 3).join(", ")}` : "") + "."),
    feats.length ? h("ul", {}, ...feats) : null,
    w.loggedIn ? h("div", {}, `🔐 Sudah login dan menjelajahi ${(w.appPages || []).length} layar aplikasi: ${(w.appPages || []).map((a) => a.title).join(", ")}.`) : null].filter(Boolean));
}
async function uploadMedia(file, role = "") {
  if (file.size > 8 * 1024 * 1024) throw new Error(`${file.name}: maksimal 8 MB`);
  await save();
  const r = await fetch(`/api/projects/${S.pid}/media`, { method: "POST", body: file, credentials: "same-origin",
    headers: { "x-aw": "1", "content-type": "application/octet-stream", "x-filename": encodeURIComponent(file.name).slice(0, 200), ...(role ? { "x-media-role": role } : {}) } });
  if (!r.ok) { let m = `HTTP ${r.status}`; try { m = (await r.json()).detail || m; } catch {} throw new Error(m); }
  const j = await r.json();
  S.project.media = j.project.media;
  return j.media.id;
}
// Reference pictures (any mode): the vision model reads each once; the writers copy their look.
function renderRefs() {
  const refs = (S.project.media || []).filter((m) => m.ref);
  for (const box of document.querySelectorAll(".ref-list")) {
    box.replaceChildren(...refs.map((m) => h("div", { class: "media-item" },
      h("img", { src: `/api/projects/${S.pid}/media/${m.id}?v=${m.id}`, alt: m.name || "", title: m.desc || "" }),
      h("span", { class: "desc" }, m.desc ? "👁 " + m.desc : "👁 belum terbaca"),
      h("button", { class: "mini danger", title: "Hapus referensi", onclick: async () => {
        try {
          const r = await api(`/api/projects/${S.pid}/media/${m.id}`, { method: "DELETE" });
          S.project.media = r.project.media;
          renderRefs();
        } catch (e) { toast(e.message, true); }
      } }, "✕"))));
  }
}
for (const inp of document.querySelectorAll(".ref-file")) inp.onchange = async (e) => {
  const files = [...e.target.files];
  e.target.value = "";
  for (const f of files) {
    if ((S.project.media || []).filter((m) => m.ref).length >= 3) { toast("Maksimal 3 gambar referensi", true); break; }
    toast(`AI sedang melihat ${f.name}…`);
    try { await uploadMedia(f, "ref"); renderRefs(); } catch (err) { toast(err.message, true); }
  }
  renderRefs();
};
for (const b of document.querySelectorAll("#feedback [data-score]")) b.onclick = async () => {
  try {
    await api(`/api/projects/${S.pid}/feedback`, { method: "POST", body: { score: +b.dataset.score, note: $("#fb-note").value.trim() } });
    for (const x of document.querySelectorAll("#feedback [data-score]")) x.classList.toggle("chosen", x === b);
    $("#fb-msg").textContent = "Terima kasih! AI studio memakai penilaian ini untuk video berikutnya.";
  } catch (e) { toast(e.message, true); }
};
$("#ai-kind").onchange = renderPromo;
$("#pr-scan").onclick = async () => {
  const url = $("#pr-link").value.trim();
  if (!url) return toast("Tulis link web dulu", true);
  const btn = $("#pr-scan");
  btn.disabled = true;
  const user = $("#pr-user").value.trim(), pass = $("#pr-pass").value;
  if ((user && !pass) || (!user && pass)) { btn.disabled = false; return toast("Isi email/username DAN password, atau kosongkan keduanya", true); }
  $("#pr-web").textContent = user
    ? "🔐 AI sedang login ke produkmu, menjelajahi menu aplikasinya, dan memotret tiap layar… (±1-3 menit)"
    : "🌐 AI sedang membuka web, menelusuri halamannya, dan memotret tiap fitur… (±30-90 detik)";
  try {
    promoData();
    await save();
    const body = { url };
    if (user) {
      body.cred = await sealLogin(user, pass);
      body.login = $("#pr-login-url").value.trim();
    }
    const r = await api(`/api/projects/${S.pid}/web`, { method: "POST", body });
    $("#pr-pass").value = "";
    S.project.media = r.project.media;
    S.project.promo = r.project.promo;
    changed(); renderPromo(); renderStory();
    toast("Web selesai dipelajari");
  } catch (e) {
    $("#pr-web").textContent = "⚠️ " + e.message;
    toast(e.message, true);
  }
  btn.disabled = false;
};
for (const id of Object.values(PROMO_FIELDS)) $("#" + id).addEventListener("input", () => { promoData(); changed(); });
$("#pr-logo").onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  try { const id = await uploadMedia(f); promoData().logo = id; changed(); renderPromo(); toast("Logo diunggah"); } catch (err) { toast(err.message, true); }
};
$("#pr-pics").onchange = async (e) => {
  const files = [...e.target.files];
  e.target.value = "";
  const pr = promoData();
  for (const f of files) {
    if ((pr.gambar || []).length >= 16) { toast("Maksimal 16 gambar produk", true); break; }
    try { const id = await uploadMedia(f); pr.gambar = [...(pr.gambar || []), id]; } catch (err) { toast(err.message, true); }
  }
  changed(); renderPromo();
};

// AI
$("#ai-go").onclick = async () => {
  const idea = $("#ai-idea").value.trim();
  const promo = S.project.mode === "2d" && $("#ai-kind").value === "promo";
  if (promo) {
    const pr = promoData();
    if (!(pr.brief.length >= 10 || (pr.nama && (pr.apa || pr.keunggulan)) || pr.web)) return toast("Tulis dulu apa yang mau dipromosikan, atau buka link web produknya", true);
    if (pr.link && !pr.web && !(pr.gambar || []).length && confirm("Link web belum dibuka AI. Buka dan pelajari web dulu supaya tiap fiturnya dipromosikan dengan screenshot?")) return $("#pr-scan").click();
    if (!(pr.gambar || []).length && !pr.web && !confirm("Belum ada foto produk atau web. Video promosi jauh lebih meyakinkan dengan gambar produk. Lanjut tanpa gambar?")) return;
  } else if (idea.length < 5) return toast("Tulis ide cerita dulu", true);
  const has = S.project.mode === "2d" ? S.project.beats.length : S.project.scenes.some((s) => s.lines.length);
  if (has && !confirm("Isi cerita sekarang akan diganti hasil AI. Lanjutkan?")) return;
  const btn = $("#ai-go");
  btn.disabled = true;
  $("#ai-msg").textContent = (promo ? "AI sedang melihat gambar produk dan meracik naskah promosi… " : "AI sedang menulis… ") + `(${$("#ai-model").selectedOptions[0]?.textContent || "AI"})`;
  try {
    const storyStyle = $("#ai-story-style").value;
    const r = await api("/api/ai/story", { method: "POST", body: { idea, mode: S.project.mode, seconds: +$("#ai-seconds").value, style: $("#ai-style").value, model: $("#ai-model").value, storyStyle, videoStyle: $("#ai-vstyle").value,
      kind: promo ? "promo" : "explainer", promo: promo ? S.project.promo : null, media: S.project.media || [], pid: S.pid,
      dub: S.project.mode === "2d" ? { narrator: S.dub.narrator, pool: [] } : S.dub } });
    const opts = { ...S.project.options };
    delete opts.styleColors;
    for (const k of STYLE_OPT_KEYS) if (r.options && r.options[k] !== undefined) opts[k] = r.options[k];
    if (!r.options?.styleId) { delete opts.direction; opts.styleId = ""; }
    opts.dub = (r.options && r.options.dub) || S.dub;
    const keep = { id: S.project.id, aspect: S.project.aspect, language: S.project.language, options: opts, media: r.media && r.media.length ? r.media : S.project.media || [],
      promo: promo ? r.promo || S.project.promo : S.project.promo,
      narrator: { ...S.project.narrator, ...(S.dub.narrator && r.narrator ? { voice: r.narrator.voice } : {}), char: (r.narrator && r.narrator.char) || "" } };
    const { aiNotes: _notes, ...story } = r;
    S.project = { ...story, ...keep, title: r.title || S.project.title };
    renderVo();
    $("#p-title").value = S.project.title;
    renderStory(); renderChars(); renderSettings();
    const sv = S.vstyles[opts.styleId];
    $("#ai-msg").textContent = (sv ? `Gaya: ${sv.nama}. ` : "") + "Selesai! Periksa dan sunting ceritanya, lalu tekan Siapkan suara."
      + (r.aiNotes?.length ? ` Catatan: ${r.aiNotes.join("; ")}.` : "");
    await save();
    toast("Cerita jadi! Periksa adegannya, lalu tekan 🔊 Siapkan suara.");
    goStep("story");
  } catch (e) {
    $("#ai-msg").textContent = e.message;
    toast(e.message, true);
  }
  btn.disabled = false;
};

// voiceover-first
function renderVo() {
  const v = S.project.vo, box = $("#vo-state");
  box.replaceChildren();
  if (!v) return;
  const n = S.project.scenes.reduce((a, s) => a + s.lines.filter((l) => l.vs !== undefined).length, 0);
  box.append(h("div", { class: "vo-on" },
    h("b", {}, "✓ VO aktif: "), `${v.name || "voice over"} · ${fmt(v.duration)} · ${n} frasa · ${S.project.scenes.length} adegan`,
    h("div", { class: "row wrap" },
      h("button", { class: "primary", id: "vo-plan", onclick: () => planVo() }, "🤖 AI atur ulang adegan"),
      h("button", { class: "mini danger", onclick: async () => {
        if (!confirm("Lepas voice over? Teks tetap ada dan akan dibacakan suara AI seperti biasa.")) return;
        try { const r = await api(`/api/projects/${S.pid}/vo`, { method: "DELETE" }); applyProject(r.project, r.summary); } catch (e) { toast(e.message, true); }
      } }, "Lepas VO"))));
}
function applyProject(project, summary) {
  S.project = project;
  if (S.step === "vo" && project.vo) setTimeout(() => goStep("story"), 0);
  $("#p-title").value = project.title;
  renderVo(); renderPromo(); renderStory(); renderChars(); renderSettings();
  if (summary) showResult(summary);
  reloadPreview();
}
async function uploadVo(blob, name) {
  if (S.project.scenes.some((s) => s.lines.length) && !confirm("Isi cerita sekarang akan diganti dengan teks dari voice over. Lanjutkan?")) return;
  const msg = $("#vo-msg");
  msg.textContent = "Mengunggah & mentranskrip VO (±10 detik per menit audio)…";
  $("#vo-rec").disabled = true;
  try {
    const r = await fetch(`/api/projects/${S.pid}/vo`, { method: "POST", body: blob, credentials: "same-origin",
      headers: { "x-aw": "1", "content-type": "application/octet-stream", "x-filename": encodeURIComponent(name).slice(0, 200) } });
    if (!r.ok) { let m = `HTTP ${r.status}`; try { m = (await r.json()).detail || m; } catch {} throw new Error(m); }
    const j = await r.json();
    applyProject(j.project, j.summary);
    msg.textContent = `VO terbaca: ${j.phrases} frasa.`;
    if ($("#vo-auto").checked) await planVo();
  } catch (e) { msg.textContent = e.message; toast(e.message, true); }
  $("#vo-rec").disabled = false;
}
async function planVo() {
  const msg = $("#vo-msg"), btn = $("#vo-plan");
  if (btn) btn.disabled = true;
  msg.textContent = `AI sedang menyutradarai adegan sesuai VO… (${$("#vo-model").selectedOptions[0]?.textContent || "AI"}, ±1–3 menit)`;
  try {
    const r = await api(`/api/projects/${S.pid}/vo/plan`, { method: "POST", body: { style: $("#vo-style").value, model: $("#vo-model").value, videoStyle: $("#vo-vstyle").value } });
    applyProject(r.project, r.summary);
    msg.textContent = `Selesai: ${r.project.scenes.length} adegan, ${r.project.characters.length} tokoh. Periksa, lalu tekan Siapkan suara → Render.`;
  } catch (e) { msg.textContent = e.message; toast(e.message, true); }
  const b2 = $("#vo-plan"); if (b2) b2.disabled = false;
}
$("#vo-file").onchange = (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) uploadVo(f, f.name); };
$("#vo-rec").onclick = async () => {
  const btn = $("#vo-rec");
  if (S.rec) { S.rec.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: false } });
    const rec = new MediaRecorder(stream), parts = [];
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      S.rec = null; btn.textContent = "🎤 Rekam"; btn.classList.remove("danger");
      uploadVo(new Blob(parts, { type: rec.mimeType }), "rekaman.webm");
    };
    rec.start(); S.rec = rec;
    btn.textContent = "⏹ Stop rekam"; btn.classList.add("danger");
  } catch (e) { toast("Mikrofon tidak bisa dipakai: " + e.message, true); }
};

// ---------- idea assistant (chat agent) ----------
const IDEA_CHIPS = {
  "3d": ["Kasih 3 ide cerita lucu yang relate", "Ide format \"Di kota ini…\"", "Cerita haru keluarga", "Horor ringan tapi lucu", "Ide dari kehidupan anak kos", "Twist yang nggak ketebak"],
  "2d": ["Topik edukasi yang lagi ramai", "Fakta unik sains", "Tips keuangan anak muda", "Sejarah singkat yang jarang diketahui"],
};
const STYLE_LABEL = { narasi: "Narasi", kota: "Di kota ini…", dialog: "Full dialog", "2d": "Motion graphic" };
const ideaKey = () => `idea:${S.pid}`;
function ideaHistory() { try { return JSON.parse(sessionStorage.getItem(ideaKey()) || "[]"); } catch { return []; } }
function ideaSave(h) { sessionStorage.setItem(ideaKey(), JSON.stringify(h.slice(-30))); }
function useIdea(it, go) {
  $("#ai-box").open = true;
  goStep("ai");
  // The brief travels with the idea: must-haves (quoted lines are checked word for word) and the moment-by-moment plan.
  $("#ai-idea").value = [`${it.idea || it.title}${it.hook ? ` Hook pembuka: "${it.hook}"` : ""}`,
    (it.harus_ada || []).length ? `Harus ada: ${it.harus_ada.join("; ")}.` : "", it.momen ? `Momen: ${it.momen}` : ""].filter(Boolean).join("\n");
  if (S.project.mode !== "2d" && ["narasi", "kota", "dialog"].includes(it.style)) $("#ai-story-style").value = it.style;
  const secs = [...$("#ai-seconds").options].map((o) => +o.value);
  $("#ai-seconds").value = String(secs.reduce((a, b) => (Math.abs(b - it.seconds) < Math.abs(a - it.seconds) ? b : a), secs[0]));
  $("#ai-style").value = it.tone || "";
  if (it.videoStyle && S.vstyles[it.videoStyle]) { $("#ai-vstyle").value = it.videoStyle; styleInfo($("#ai-vstyle-info"), it.videoStyle); }
  $("#ai-box").scrollIntoView({ behavior: "smooth", block: "start" });
  if (go) $("#ai-go").click();
  else toast("Ide dimasukkan ke kotak AI. Tekan \"Buatkan cerita\" kalau sudah pas.");
}
function renderIdeas() {
  const box = $("#idea-chat");
  const hist = ideaHistory();
  box.replaceChildren();
  if (!hist.length) box.append(h("div", { class: "idea-msg bot" }, "Halo! Mau bikin cerita tentang apa? Ceritakan tema, suasana (lucu, haru, seram), atau tokohnya. Aku kasih beberapa ide yang siap dipakai."));
  for (const m of hist) {
    if (m.role === "user") { box.append(h("div", { class: "idea-msg user" }, m.content)); continue; }
    const wrap = h("div", { class: "idea-msg bot" }, m.reply || "");
    // Long answers (a voice-over script) get a copy button for pasting into MYA Voice.
    if ((m.reply || "").length > 300 && !(m.ideas || []).length) {
      wrap.append(h("div", { class: "row wrap" },
        h("button", { class: "mini", onclick: async () => { try { await navigator.clipboard.writeText(m.reply); toast("Naskah disalin"); } catch { toast("Gagal menyalin, pilih teksnya manual", true); } } }, "📋 Salin naskah"),
        h("a", { class: "mini btn secondary", href: "https://lwrance13.github.io/myavoice/voice/", target: "_blank", rel: "noopener" }, "🎙 Buka MYA Voice")));
    }
    for (const it of m.ideas || []) {
      wrap.append(h("div", { class: "idea-card" },
        h("b", {}, it.title),
        it.hook ? h("div", { class: "idea-hook" }, `“${it.hook}”`) : null,
        h("div", { class: "small" }, it.synopsis),
        h("div", { class: "muted small" }, [STYLE_LABEL[it.style] || it.style, it.tone, `±${it.seconds} detik`].filter(Boolean).join(" · ")),
        (it.harus_ada || []).length ? h("div", { class: "small idea-must" }, "✅ Harus ada: " + it.harus_ada.join(" · ")) : null,
        it.momen ? h("div", { class: "small muted" }, "⏱ " + it.momen) : null,
        S.vstyles?.[it.videoStyle] ? h("div", { class: "muted small" }, `🎨 Gaya video: ${S.vstyles[it.videoStyle].nama}`) : null,
        h("div", { class: "row wrap" },
          h("button", { class: "mini", onclick: () => useIdea(it, false) }, "✍ Pakai ide ini"),
          h("button", { class: "mini primary", onclick: () => useIdea(it, true) }, "🎬 Langsung buat cerita"),
          h("button", { class: "mini", onclick: () => sendIdea(`Kembangkan ide "${it.title}": buat 2 versi dengan twist berbeda.`) }, "🔁 Variasi"),
          h("button", { class: "mini", onclick: () => sendIdea(`Tulis naskah voice over lengkap untuk ide "${it.title}" (${it.seconds} detik, gaya ${STYLE_LABEL[it.style] || it.style}), siap ditempel ke MYA Voice / ElevenLabs.`) }, "📝 Naskah VO"))));
    }
    // Tap-to-answer choices for the question the assistant just asked (only on its latest answer).
    if (m === hist[hist.length - 1] && (m.choices || []).length) {
      wrap.append(h("div", { class: "row wrap idea-choices" }, ...m.choices.map((c) => h("button", { class: "chip", onclick: () => sendIdea(c) }, c))));
    }
    box.append(wrap);
  }
  box.scrollTop = box.scrollHeight;
  const chips = $("#idea-chips");
  chips.replaceChildren(...(IDEA_CHIPS[S.project.mode === "2d" ? "2d" : "3d"]).map((t) => h("button", { class: "chip", onclick: () => sendIdea(t) }, t)));
}
async function sendIdea(text) {
  text = (text || "").trim();
  if (!text) return;
  const hist = ideaHistory();
  hist.push({ role: "user", content: text });
  ideaSave(hist);
  renderIdeas();
  $("#idea-input").value = "";
  const btn = $("#idea-send");
  btn.disabled = true;
  const typing = h("div", { class: "idea-msg bot typing" }, "Asisten sedang berpikir…");
  $("#idea-chat").append(typing);
  $("#idea-chat").scrollTop = $("#idea-chat").scrollHeight;
  // The model gets the assistant's earlier ideas as plain text so it can refine them.
  const messages = hist.map((m) => m.role === "user" ? m : { role: "assistant", content: [m.reply, ...(m.ideas || []).map((i, k) => `${k + 1}. ${i.title}: ${i.synopsis}`)].join("\n") });
  try {
    const r = await api("/api/ai/ideas", { method: "POST", body: { messages, mode: S.project.mode, model: $("#ai-model").value } });
    hist.push({ role: "assistant", reply: r.reply, ideas: r.ideas, choices: r.choices || [] });
  } catch (e) {
    hist.push({ role: "assistant", reply: "Maaf, asisten gagal menjawab: " + e.message, ideas: [] });
  }
  ideaSave(hist);
  btn.disabled = false;
  renderIdeas();
}
$("#idea-send").onclick = () => sendIdea($("#idea-input").value);
$("#idea-input").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendIdea(e.target.value); } });
$("#idea-clear").onclick = () => { sessionStorage.removeItem(ideaKey()); renderIdeas(); };

// ---------- preview ----------
const P = { dur: 0, t: 0, playing: false, wall: 0, from: 0, audio: false, W: 1080, H: 1920 };
const player = $("#player"), audio = $("#audio");
function layoutPhone() {
  const wide = S.project && S.project.aspect === "16:9";
  $("#phone").classList.toggle("wide", wide);
  P.W = wide ? 1920 : 1080;
  P.H = wide ? 1080 : 1920;
  player.style.width = P.W + "px";
  player.style.height = P.H + "px";
  const w = $("#phone-inner").clientWidth || 300;
  player.style.transform = `scale(${w / P.W})`;
}
new ResizeObserver(layoutPhone).observe($("#phone-inner"));
function reloadPreview() {
  stopPlayback();
  layoutPhone();
  const src = `/api/projects/${S.pid}/timeline?x=${Date.now()}`;
  player.src = `/player/scene.html?preview=1&aspect=${encodeURIComponent(S.project.aspect)}&src=${encodeURIComponent(src)}`;
}
window.addEventListener("message", (e) => {
  if (e.origin !== location.origin || e.source !== player.contentWindow) return;
  if (e.data && e.data.type === "player-ready") {
    const tl = player.contentWindow.PLAYER.timeline;
    P.dur = tl.duration;
    P.audio = !!tl.audio;
    $("#draft-flag").hidden = !tl.draft || !!tl.vo;
    if (tl.audio) audio.src = tl.audio; else audio.removeAttribute("src");
    seek(P.t > 0 ? Math.min(P.t, P.dur) : Math.min(1.2, P.dur));
  }
  if (e.data && e.data.type === "player-error") toast("Pratinjau gagal: " + e.data.message, true);
});
function seek(t) {
  P.t = Math.max(0, Math.min(P.dur, t));
  try { player.contentWindow.seekTo && player.contentWindow.seekTo(P.t); } catch {}
  $("#scrub").value = P.dur ? Math.round((P.t / P.dur) * 1000) : 0;
  $("#time").textContent = `${fmt(P.t)} / ${fmt(P.dur)}`;
}
function tick() {
  if (!P.playing) return;
  const t = P.audio && !audio.paused ? audio.currentTime : P.from + (performance.now() - P.wall) / 1000;
  if (t >= P.dur) { stopPlayback(); seek(0); return; }
  seek(t);
  requestAnimationFrame(tick);
}
function startPlayback() {
  if (!P.dur) return;
  P.playing = true;
  P.from = P.t >= P.dur - 0.05 ? 0 : P.t;
  P.wall = performance.now();
  $("#play").textContent = "❚❚";
  if (P.audio) { audio.currentTime = P.from; audio.play().catch(() => {}); }
  requestAnimationFrame(tick);
}
function stopPlayback() {
  P.playing = false;
  audio.pause();
  $("#play").textContent = "▶";
}
$("#play").onclick = () => (P.playing ? stopPlayback() : startPlayback());
$("#scrub").addEventListener("input", (e) => {
  const t = (e.target.value / 1000) * P.dur;
  if (P.playing) { P.from = t; P.wall = performance.now(); if (P.audio) audio.currentTime = t; }
  seek(t);
});

// ---------- jobs ----------
function showResult(summary) {
  const r = $("#result");
  if (!summary || !summary.has_video) { r.hidden = true; return; }
  r.hidden = false;
  const v = `?v=${summary.updated_at}`;
  const vid = $("#result-video");
  const src = `/api/projects/${S.pid}/file/video.mp4${v}`;
  if (vid.getAttribute("src") !== src) {
    vid.src = src;
    for (const x of document.querySelectorAll("#feedback [data-score]")) x.classList.remove("chosen");
  }
  $("#result-dl").href = `/api/projects/${S.pid}/file/video.mp4?download=1`;
  $("#result-note").textContent = summary.video_fresh ? "Video sesuai isi cerita terbaru." : "Cerita sudah berubah sejak render terakhir. Render ulang untuk memperbarui video.";
}
// Cover drafts A/B/C made by the explainer-video thumbnail engine.
async function showThumbs(scroll = false) {
  const box = $("#thumbs");
  let info;
  try { info = await api(`/api/projects/${S.pid}/file/thumbs.json?v=${Date.now()}`); } catch { box.hidden = true; return; }
  box.hidden = false;
  box.replaceChildren(h("div", { class: "muted small" }, "Cover A/B/C — pilih yang paling bikin penasaran. Hook lain: " + (info.hooks || []).slice(3).join(" · ")),
    h("div", { class: "thumb-row" }, ...(info.covers || []).map((c) => {
      const src = `/api/projects/${S.pid}/file/${c.file}?v=${info.made}`;
      return h("div", { class: "thumb-item" }, h("a", { href: src, target: "_blank" }, h("img", { src, alt: c.hook })),
        h("div", { class: "small" }, `${c.file[6]} · ${c.layout}`),
        h("a", { class: "mini btn secondary", href: `/api/projects/${S.pid}/file/${c.file}?download=1` }, "⬇ Unduh"));
    })));
  if (scroll) box.scrollIntoView({ behavior: "smooth", block: "center" });
}
$("#btn-thumbs").onclick = () => startJob("thumbs");
async function startJob(kind) {
  try {
    await save();
    const body = kind === "render" ? { quality: $("#quality").value } : kind === "thumbs" ? { model: $("#ai-model").value } : {};
    trackJob(await api(`/api/projects/${S.pid}/${kind}`, { method: "POST", body }));
  } catch (e) { toast(e.message, true); }
}
$("#btn-prepare").onclick = () => startJob("prepare");
$("#btn-render").onclick = () => startJob("render");
$("#job-cancel").onclick = async () => { if (S.job) await api(`/api/jobs/${S.job.id}/cancel`, { method: "POST", body: {} }).catch(() => {}); };

function trackJob(j) {
  S.job = j;
  const pid = S.pid;
  $("#job").hidden = false;
  $("#btn-prepare").disabled = $("#btn-render").disabled = $("#btn-thumbs").disabled = true;
  const upd = (j) => {
    const label = j.status === "queued" ? `Menunggu antrean (#${j.queue_pos})` : `${{ render: "Render", thumb: "Cover" }[j.kind] || "Suara"}: ${j.stage}${j.eta ? ` · sisa ±${fmt(j.eta)}` : ""}`;
    $("#job-stage").textContent = label;
    $("#job-bar").style.width = `${Math.round((j.progress || 0) * 100)}%`;
  };
  upd(j);
  const poll = async () => {
    if (S.pid !== pid) return;
    try { j = await api(`/api/jobs/${j.id}`); } catch { return setTimeout(poll, 3000); }
    upd(j);
    if (j.status === "queued" || j.status === "running") return setTimeout(poll, 1500);
    $("#btn-prepare").disabled = $("#btn-render").disabled = $("#btn-thumbs").disabled = false;
    S.job = null;
    refreshQuota();
    if (j.status === "done" && j.kind === "thumb") {
      $("#job-stage").textContent = "Cover selesai ✓";
      showThumbs(true);
    } else if (j.status === "done") {
      $("#job-stage").textContent = j.kind === "render" ? "Video selesai ✓" : "Suara siap ✓ — pratinjau sudah pakai suara";
      const { summary } = await api(`/api/projects/${pid}`);
      showResult(summary);
      reloadPreview();
      if (j.kind === "render") $("#result").scrollIntoView({ behavior: "smooth", block: "center" });
    } else {
      $("#job-stage").textContent = j.status === "cancelled" ? "Dibatalkan" : `Gagal: ${j.message}`;
      if (j.status === "error") toast(j.message, true);
    }
  };
  setTimeout(poll, 1200);
}

// ---------- routing ----------
async function route() {
  const m = location.hash.match(/^#p\/([a-z0-9]{10})$/);
  try {
    if (m) await openEditor(m[1]);
    else if (location.hash === "#pengguna" && S.me?.user?.is_admin) await renderUsers();
    else await showList();
  } catch (e) { toast(e.message, true); if (m) location.hash = ""; }
}
window.addEventListener("hashchange", route);

async function boot() {
  const me = await api("/auth/me");
  if (!me.logged_in) return showLogin();
  S.me = me;
  $("#btn-users").hidden = !me.user?.is_admin;
  S.catalog = await api("/api/catalog");
  S.vstyles = Object.fromEntries((S.catalog.videoStyles || []).map((v) => [v.id, v]));
  for (const id of ["ai", "vo"]) {
    const sel = $(`#${id}-vstyle`);
    sel.replaceChildren(...styleOptions("auto", true));
    sel.onchange = () => { styleInfo($(`#${id}-vstyle-info`), sel.value); renderPackGrid(id); };
    styleInfo($(`#${id}-vstyle-info`), "auto");
  }
  $("#ai-model").replaceChildren(...options(S.catalog.models, S.catalog.defaultModel || "gemma27"));
  const dl = h("datalist", { id: "obj-list" });
  for (const [k, o] of Object.entries(S.catalog.objectLib || {})) dl.append(h("option", { value: `${(S.catalog.objectCats || {})[o.cat] || o.cat} · ${o.label}` }));
  document.body.append(dl);
  $("#vo-model").replaceChildren(...options(S.catalog.models, S.catalog.defaultModel || "gemma27"));
  await refreshQuota();
  await route();
}
boot().catch((e) => toast(e.message, true));
