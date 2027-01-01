// Page bootstrap for the static (cloud) site: installs the service worker bridge before the studio app starts,
// adds sign-up to the login card and shows whether the campus studio server is online.
(async () => {
  const $ = (s) => document.querySelector(s);
  const fail = (msg) => {
    document.body.insertAdjacentHTML("afterbegin", `<div class="cloud-bar off">${msg}</div>`);
  };
  if (!("serviceWorker" in navigator)) return fail("Browser ini tidak mendukung fitur yang dibutuhkan. Gunakan Chrome, Edge, atau Firefox terbaru.");
  try {
    await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((res) => {
        navigator.serviceWorker.addEventListener("controllerchange", res, { once: true });
        setTimeout(res, 4000);
      });
      if (!navigator.serviceWorker.controller) return location.reload();
    }
  } catch (e) {
    return fail("Gagal menyiapkan aplikasi: " + e.message);
  }

  // ---------- campus server status ----------
  const bar = document.createElement("div");
  bar.className = "cloud-bar";
  bar.hidden = true;
  document.body.prepend(bar);
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data?.type !== "status") return;
    const ago = e.data.last ? Math.round((Date.now() - e.data.last) / 60000) : null;
    const mode = e.data.mode || (e.data.online ? "main" : "offline");
    bar.hidden = mode === "main";
    if (mode === "backup" || mode === "starting") {
      bar.className = "cloud-bar backup";
      bar.textContent = mode === "starting"
        ? "⚡ Server utama sedang mati. Server cadangan sedang dinyalakan (±2 menit); permintaan Anda akan diproses otomatis."
        : "⚡ Server utama sedang mati, web dilayani server cadangan. Semua fitur jalan, tapi lebih lambat: suara & render ±20-40 menit per video.";
      return;
    }
    bar.className = "cloud-bar off";
    bar.textContent = "🔌 Server studio sedang offline" + (ago !== null && ago < 60 * 24 * 30 ? ` (terakhir aktif ${ago < 60 ? ago + " menit" : Math.round(ago / 60) + " jam"} lalu)` : "") +
      (e.data.hasBackup ? ". Server cadangan akan menyala otomatis dalam ±10-20 menit." : ". Membuat suara, AI, dan render aktif lagi otomatis saat server menyala.") +
      " Proyek & video yang sudah jadi tetap bisa dibuka.";
  });
  const ping = () => navigator.serviceWorker.controller?.postMessage("status");
  ping();
  setInterval(ping, 30000);

  // ---------- sign-up on the login card ----------
  const form = $("#login-form");
  if (form) {
    const p = form.querySelector("p.muted");
    if (p) p.textContent = "Masuk dengan akun MYA Motion Anda. Belum punya akun? Daftar gratis di bawah.";
    const reg = document.createElement("form");
    reg.className = "card login";
    reg.id = "register-form";
    reg.hidden = true;
    reg.innerHTML = `<h1>Daftar</h1>
      <p class="muted">Akun baru perlu disetujui admin sebelum bisa membuat video.</p>
      <label>Nama <input name="name" required maxlength="60" autocomplete="name"></label>
      <label>Email <input type="email" name="email" required autocomplete="email"></label>
      <label>Password <input type="password" name="password" required minlength="8" autocomplete="new-password"></label>
      <button class="primary" type="submit">Buat akun</button>
      <p class="err" id="register-err"></p>
      <p class="muted small"><a href="#" id="to-login">Sudah punya akun? Masuk</a></p>`;
    form.after(reg);
    form.insertAdjacentHTML("beforeend", `<p class="muted small"><a href="#" id="to-register">Belum punya akun? Daftar</a></p>`);
    const swap = (toReg) => { form.hidden = toReg; reg.hidden = !toReg; };
    $("#to-register").onclick = (e) => { e.preventDefault(); swap(true); };
    $("#to-login").onclick = (e) => { e.preventDefault(); swap(false); };
    reg.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = new FormData(reg);
      const out = $("#register-err");
      out.textContent = "Membuat akun…";
      const r = await fetch("/auth/register", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: f.get("name"), email: f.get("email"), password: f.get("password") }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { out.textContent = j.detail || "Gagal mendaftar"; return; }
      out.textContent = "";
      swap(false);
      form.querySelector("input[name=email]").value = f.get("email");
      $("#login-err").textContent = j.message || "Akun dibuat.";
    });
  }

  await import("/web/app.js");

  // A pending account lands on the login card: tell the user why.
  const me = await fetch("/auth/me").then((r) => r.json()).catch(() => ({}));
  if (!me.logged_in && me.message && $("#login-err")) $("#login-err").textContent = me.message;
})();
