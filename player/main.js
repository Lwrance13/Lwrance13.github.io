import { ExplainerStage } from "/engine/runtime/stage.js";
import { createAnim3D } from "./lib/anim3d.js";
import { createMG2D } from "./lib/mg2d.js";

const params = new URLSearchParams(location.search);

function fail(e) {
  const el = document.getElementById("err");
  el.style.display = "block";
  el.textContent = `Gagal memuat adegan:\n${e && e.stack ? e.stack : e}`;
  window.PLAYER_ERROR = String(e && e.message ? e.message : e);
  try { parent.postMessage({ type: "player-error", message: window.PLAYER_ERROR }, location.origin); } catch {}
}

async function boot() {
  const src = params.get("src");
  const tl = window.__TIMELINE__ || (await (await fetch(src, { credentials: "same-origin" })).json());
  // Uploaded pictures live next to the timeline: /api/projects/<id>/media/x.jpg in the editor, /job/media/x.jpg when rendering.
  tl._base = String(src || "").replace(/[^/]*(\?.*)?$/, "");
  await Promise.all(
    ["Anton", "Montserrat ExtraBold", "Archivo Black", "Bangers"].map((f) => document.fonts.load(`40px "${f}"`).catch(() => null))
  );
  await document.fonts.load("40px 'Noto Color Emoji'").catch(() => null);
  const preview = params.get("preview") === "1";
  const stage = new ExplainerStage({
    renderScale: preview ? 0.6 : Math.min(1, window.devicePixelRatio || 1),
    id: tl.id || "animasi",
    title: tl.title || "",
    duration: Math.max(1, tl.duration || 1),
    fps: tl.fps || 30,
    aspect: tl.aspect || "9:16",
    capture: true,
  });
  const director = tl.mode === "2d" ? await createMG2D(stage, tl) : await createAnim3D(stage, tl, { preview });
  stage.start((t) => director.render(t));
  window.PLAYER = { stage, timeline: tl };
  try { parent.postMessage({ type: "player-ready", duration: tl.duration }, location.origin); } catch {}
}

boot().catch(fail);
