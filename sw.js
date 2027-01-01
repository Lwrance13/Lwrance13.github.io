// MYA Motion cloud bridge (service worker).
// The studio UI calls /api/* and /auth/* exactly as on the campus server. On the static site there is no server,
// so this worker answers those calls: login/sign-up go to Supabase Auth, every other call becomes a row in
// Supabase (rpc_requests) that the campus worker executes. While the campus server is off, GETs are answered from
// the last saved copy (rpc_cache) so projects and finished videos stay viewable.
importScripts("/cloud-config.js");
const SB = self.CLOUD.url.replace(/\/$/, "");
const ANON = self.CLOUD.anon;
const VERSION = self.CLOUD.version || "1";
const MEDIA_CACHE = "cloud-media-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("cloud-media-") && k !== MEDIA_CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

// ---------- tiny IndexedDB key/value store for the session ----------
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open("studio-cloud", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function kv(key, val) {
  const db = await idb();
  return new Promise((res, rej) => {
    const tx = db.transaction("kv", val === undefined ? "readonly" : "readwrite");
    const st = tx.objectStore("kv");
    const r = val === undefined ? st.get(key) : val === null ? st.delete(key) : st.put(val, key);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

const json = (obj, status = 200, extra = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...extra } });
const detail = (msg, status) => json({ detail: msg }, status);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Supabase auth ----------
async function authCall(path, body, token) {
  const r = await fetch(`${SB}/auth/v1/${path}`, {
    method: "POST",
    headers: { apikey: ANON, "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body || {}),
  });
  let data = {};
  try { data = await r.json(); } catch {}
  return { ok: r.ok, status: r.status, data };
}
function keep(s) {
  return { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600),
    user: { id: s.user?.id, email: s.user?.email, name: s.user?.user_metadata?.name || "" } };
}
let refreshing = null;
async function session() {
  const s = await kv("session");
  if (!s) return null;
  if (s.expires_at - 90 > Date.now() / 1000) return s;
  // One refresh at a time: Supabase rotates refresh tokens.
  refreshing ||= (async () => {
    const r = await authCall("token?grant_type=refresh_token", { refresh_token: s.refresh_token });
    if (!r.ok) { if (r.status >= 400 && r.status < 500) await kv("session", null); return null; }
    const n = keep(r.data);
    await kv("session", n);
    return n;
  })().finally(() => { refreshing = null; });
  return refreshing;
}
function authMsg(d) {
  const m = String(d.msg || d.error_description || d.message || d.error || "");
  if (/invalid login|invalid_grant|Invalid login credentials/i.test(m)) return "Email atau password salah";
  if (/already registered|already been registered|exists/i.test(m)) return "Email ini sudah terdaftar, silakan masuk";
  if (/password/i.test(m) && /least|short|weak/i.test(m)) return "Password minimal 8 karakter";
  if (/rate|too many/i.test(m)) return "Terlalu banyak percobaan, coba lagi beberapa menit lagi";
  return m || "Gagal masuk";
}

// ---------- campus worker status ----------
// Two workers: "kampus" (the Devbox) and "cadangan" (the backup server on Hugging Face, which serves while the Devbox
// is off). mode: "main" | "backup" (the backup serves) | "starting" (the backup is taking over) | "offline".
let wstat = { t: 0, online: false, mode: "offline" };
async function workerOnline(force = false) {
  if (!force && Date.now() - wstat.t < 15000) return wstat.online;
  try {
    const r = await fetch(`${SB}/rest/v1/worker_status?select=id,last_seen,info&order=last_seen.desc&limit=5`,
      { headers: { apikey: ANON, authorization: `Bearer ${ANON}` }, cache: "no-store" });
    const rows = await r.json();
    const fresh = rows.filter((x) => Date.now() - Date.parse(x.last_seen) < 45000);
    const backup = fresh.find((x) => x.info?.role === "backup");
    const bstate = backup?.info?.state || "";
    const main = fresh.find((x) => x.info?.role !== "backup");
    let mode = "offline";
    if (["active", "draining", "handing"].includes(bstate)) mode = "backup";
    else if (main) mode = "main";
    else if (bstate === "starting") mode = "starting";
    const last = rows.find((x) => x.info?.role !== "backup");
    // Requests wait in the queue while the backup takes over, so "starting" counts as online too.
    // hasBackup: a backup server has reported within the last 30 days (it is set up), so the banner can promise it.
    const hasBackup = rows.some((x) => x.info?.role === "backup" && Date.now() - Date.parse(x.last_seen) < 30 * 864e5);
    wstat = { t: Date.now(), online: mode !== "offline", mode, hasBackup, last: last ? Date.parse(last.last_seen) : wstat.last };
  } catch {
    wstat = { t: Date.now(), online: false, mode: "offline", last: wstat.last };
  }
  return wstat.online;
}

// ---------- request bridge ----------
const OFFLINE_MSG = "Server studio di kampus sedang offline. Proyek dan video yang sudah jadi tetap bisa dibuka; " +
  "membuat suara, AI, dan render bisa lagi otomatis saat server menyala.";
function rest(s, path, init = {}) {
  return fetch(`${SB}/rest/v1/${path}`, { ...init, headers: { apikey: ANON, authorization: `Bearer ${s.access_token}`, ...(init.headers || {}) }, cache: "no-store" });
}
async function fileResponse(s, row, req) {
  const r = await fetch(`${SB}/storage/v1/object/authenticated/rpc/${row.response_file.split("/").map(encodeURIComponent).join("/")}`,
    { headers: { apikey: ANON, authorization: `Bearer ${s.access_token}` }, cache: "no-store" });
  if (!r.ok) return detail("File hasil tidak ditemukan, coba muat ulang", 502);
  return build(await r.blob(), row.http_status, row.response_headers, req);
}
// Recently fetched media stays in memory so <audio>/<video> range requests do not download it again.
const recent = new Map();
function build(blob, status, headers, req) {
  const h = new Headers();
  for (const [k, v] of Object.entries(headers || {})) if (["content-type", "content-disposition"].includes(k)) h.set(k, v);
  h.set("accept-ranges", "bytes");
  const range = req && req.headers.get("range");
  const m = range && /bytes=(\d*)-(\d*)/.exec(range);
  if (m && status === 200 && blob.size) {
    const start = m[1] ? +m[1] : Math.max(0, blob.size - +m[2]);
    const end = m[1] && m[2] ? Math.min(+m[2], blob.size - 1) : blob.size - 1;
    h.set("content-range", `bytes ${start}-${end}/${blob.size}`);
    h.set("content-length", String(end - start + 1));
    return new Response(blob.slice(start, end + 1), { status: 206, headers: h });
  }
  h.set("content-length", String(blob.size));
  return new Response(blob, { status, headers: h });
}
async function fromRow(s, row, req) {
  if (row.response_file) return fileResponse(s, row, req);
  const h = { "cache-control": "no-store", ...(row.response_headers || {}) };
  return new Response(row.response ?? "", { status: row.http_status || 502, headers: h });
}
async function offlineAnswer(s, method, path, req) {
  if (method !== "GET") return detail(OFFLINE_MSG, 503);
  const r = await rest(s, `rpc_cache?select=*&path=eq.${encodeURIComponent(path)}`);
  const rows = r.ok ? await r.json() : [];
  if (!rows.length) return detail(OFFLINE_MSG, 503);
  return fromRow(s, rows[0], req);
}
async function bridge(req, url, s) {
  const method = req.method.toUpperCase();
  const path = url.pathname + url.search;
  const cacheable = method === "GET" && url.searchParams.has("v");
  if (cacheable) {
    const mem = recent.get(path);
    if (mem) return build(mem.blob, 200, mem.headers, req);
    const c = await (await caches.open(MEDIA_CACHE)).match(path);
    if (c) {
      const blob = await c.blob();
      const headers = { "content-type": c.headers.get("content-type") || "" };
      recent.set(path, { blob, headers });
      return build(blob, 200, headers, req);
    }
  }
  if (!(await workerOnline())) return offlineAnswer(s, method, path, req);
  const row = { method, path, headers: {} };
  for (const k of ["content-type", "x-filename"]) if (req.headers.get(k)) row.headers[k] = req.headers.get(k);
  if (!["GET", "HEAD"].includes(method)) {
    const buf = await req.arrayBuffer();
    const ctype = req.headers.get("content-type") || "";
    if (/json|text/.test(ctype) && buf.byteLength < 2_500_000) row.body = new TextDecoder().decode(buf);
    else if (buf.byteLength) {
      const fp = `${s.user.id}/up/${crypto.randomUUID()}`;
      const up = await fetch(`${SB}/storage/v1/object/rpc/${fp}`, {
        method: "POST", body: buf,
        headers: { apikey: ANON, authorization: `Bearer ${s.access_token}`, "content-type": ctype || "application/octet-stream" },
      });
      if (!up.ok) return detail(up.status === 413 ? "File terlalu besar (maks 50 MB)" : "Gagal mengunggah file", up.status === 413 ? 413 : 502);
      row.body_file = fp;
    }
  }
  const ins = await rest(s, "rpc_requests", { method: "POST", headers: { "content-type": "application/json", prefer: "return=representation" }, body: JSON.stringify(row) });
  if (!ins.ok) {
    let m = "Gagal mengirim permintaan";
    try { m = (await ins.json()).message || m; } catch {}
    return detail(m, ins.status === 401 ? 401 : 502);
  }
  const id = (await ins.json())[0].id;
  const t0 = Date.now();
  let unclaimedChecked = false;
  for (;;) {
    const el = Date.now() - t0;
    await sleep(el < 3000 ? 150 : el < 30000 ? 500 : 1500);
    const r = await rest(s, `rpc_requests?id=eq.${id}&select=status,http_status,response,response_file,response_headers`);
    const got = r.ok ? (await r.json())[0] : null;
    if (got && (got.status === "done" || got.status === "error")) {
      const res = await fromRow(s, got, req);
      if (cacheable && res.status === 200 && got.response_file) {
        const blob = await res.clone().blob();
        recent.set(path, { blob, headers: got.response_headers || {} });
        if (recent.size > 4) recent.delete(recent.keys().next().value);
        (await caches.open(MEDIA_CACHE)).put(path, new Response(blob, { headers: { "content-type": got.response_headers?.["content-type"] || "" } }));
      }
      return res;
    }
    if (got && got.status === "pending" && el > 20000 && !unclaimedChecked) {
      unclaimedChecked = true;
      if (!(await workerOnline(true))) return offlineAnswer(s, method, path, req);
    }
    if (el > 15 * 60 * 1000) return detail("Server studio terlalu lama menjawab, coba lagi", 504);
  }
}

async function handle(req, url) {
  const p = url.pathname;
  const method = req.method.toUpperCase();
  if (p === "/auth/login" && method === "POST") {
    const b = await req.json().catch(() => ({}));
    const r = await authCall("token?grant_type=password", { email: String(b.email || "").trim(), password: String(b.password || "") });
    if (!r.ok) return detail(authMsg(r.data), r.status === 401 ? 401 : 400);
    const s = keep(r.data);
    await kv("session", s);
    if (await workerOnline(true)) {
      const me = await (await bridge(new Request("/auth/me"), new URL("/auth/me", url), s)).json().catch(() => ({}));
      if (me.pending || me.message) return detail(me.message || "Akun menunggu persetujuan admin.", 403);
    }
    return json({ ok: true });
  }
  if (p === "/auth/register" && method === "POST") {
    const b = await req.json().catch(() => ({}));
    const r = await authCall("signup", { email: String(b.email || "").trim(), password: String(b.password || ""), data: { name: String(b.name || "").slice(0, 60) } });
    if (!r.ok) return detail(authMsg(r.data), 400);
    if (r.data.access_token) {
      const s = keep(r.data);
      await kv("session", s);
      // Creates the matching campus account now so the admin can approve it.
      if (await workerOnline(true)) await bridge(new Request("/auth/me"), new URL("/auth/me", url), s).catch(() => {});
    }
    return json({ ok: true, message: "Akun dibuat. Admin perlu menyetujui akun Anda sebelum bisa membuat video." });
  }
  if (p === "/auth/logout") {
    const s = await kv("session");
    if (s) authCall("logout", {}, s.access_token).catch(() => {});
    await kv("session", null);
    recent.clear();
    await caches.delete(MEDIA_CACHE);
    return json({ ok: true });
  }
  const s = await session();
  if (!s) return p === "/auth/me" ? json({ logged_in: false }) : detail("Belum login", 401);
  if (p === "/auth/me" && !(await workerOnline())) {
    return json({ logged_in: true, offline: true, user: { name: s.user.name || s.user.email, email: s.user.email }, quota: { used_s: 0, limit_s: 0 } });
  }
  return bridge(req, url, s);
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  if (!(url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/"))) return;
  e.respondWith(handle(e.request, url).catch((err) => detail(`Koneksi ke server gagal: ${err.message}`, 502)));
});

self.addEventListener("message", (e) => {
  if (e.data === "status") {
    workerOnline(true).then(async (online) => {
      const s = await kv("session");
      e.source.postMessage({ type: "status", online, mode: wstat.mode, hasBackup: !!wstat.hasBackup, last: wstat.last || 0, user: s ? s.user : null, version: VERSION });
    });
  }
});
