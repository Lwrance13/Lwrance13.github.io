import { drawCinemaAtmosphere, drawCutTransition } from "/engine/runtime/cinema.js";
// 2D overlay shared by 3D & 2D modes: captions, title card and scene fades.
import { clamp, lerp, Easing } from "/engine/runtime/motion.js";

const CAP_FONT = "Anton, 'Archivo Black', Impact, sans-serif";
const NAME_COLORS = ["#8BE04E", "#FFD23F", "#5BC8FF", "#FF9F6B", "#D6A2FF", "#FF7AA8"];

export function buildCaptionChunks(tl) {
  if (tl._chunks) return tl._chunks;
  const chunks = [];
  for (const l of tl.lines || []) {
    const words = String(l.text || "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
    if (!words.length) continue;
    const groups = [];
    let cur = [];
    for (const w of words) {
      const len = cur.join(" ").length + w.length;
      if (cur.length && (cur.length >= 3 || len > 16 || /[.,!?;:]$/.test(cur[cur.length - 1]))) {
        groups.push(cur);
        cur = [];
      }
      cur.push(w);
    }
    if (cur.length) groups.push(cur);
    // Voiceover mode: Whisper word timings make captions land on the exact spoken word.
    if (Array.isArray(l.words) && l.words.length === words.length) {
      let k = 0;
      for (const g of groups) {
        const wt = l.words.slice(k, k + g.length).map((w) => [w[1], w[2]]);
        const next = l.words[k + g.length];
        chunks.push({ start: wt[0][0], end: next ? Math.max(wt[wt.length - 1][1], next[1] - 0.02) : wt[wt.length - 1][1], words: g, wordTimes: wt, line: l });
        k += g.length;
      }
      continue;
    }
    const weight = (w) => w.replace(/[^\p{L}\p{N}]/gu, "").length + 1.5;
    const total = groups.reduce((s, g) => s + g.reduce((a, w) => a + weight(w), 0), 0);
    const dur = Math.max(0.2, l.end - l.start);
    let tt = l.start;
    for (const g of groups) {
      const gw = g.reduce((a, w) => a + weight(w), 0);
      const d = (gw / total) * dur;
      const wordTimes = [];
      let wt = tt;
      for (const w of g) { const wd = (weight(w) / gw) * d; wordTimes.push([wt, wt + wd]); wt += wd; }
      chunks.push({ start: tt, end: tt + d, words: g, wordTimes, line: l });
      tt += d;
    }
  }
  tl._chunks = chunks;
  return chunks;
}

function wrapWords(ctx, words, maxW) {
  const lines = [];
  let cur = [];
  for (let i = 0; i < words.length; i++) {
    const test = [...cur.map((c) => words[c]), words[i]].join(" ");
    if (cur.length && ctx.measureText(test).width > maxW) { lines.push(cur); cur = []; }
    cur.push(i);
  }
  if (cur.length) lines.push(cur);
  return lines;
}

export function drawCaptions(stage, tl, t, { y = null, size = null } = {}) {
  const style = tl.options?.captionStyle || "tiktok";
  if (style === "none") return;
  const chunks = buildCaptionChunks(tl);
  let c = null;
  for (const ch of chunks) if (t >= ch.start && t < ch.end + 0.3) c = ch;
  if (!c) return;
  if (style === "kotak") {
    stage.drawCaptions(t, [{ start: c.start, end: c.end + 0.05, text: c.words.join(" ") }]);
    return;
  }
  const ctx = stage.ctx;
  // komik: comic capitals (Bangers), keyword yellow (Bang Animation); kata: one big word at a time (Roblox Shorts, Nuko).
  const font = style === "komik" ? "Bangers, " + CAP_FONT : style === "kata" ? "'Montserrat ExtraBold', " + CAP_FONT : CAP_FONT;
  const fs = size || Math.round((stage.isPortrait ? 96 : 76) * (style === "komik" ? 1.12 : style === "kata" ? 1.18 : 1));
  const cy = y ?? (stage.isPortrait ? stage.H * 0.68 : stage.H * 0.8);
  if (style === "kata") {
    const wi = c.wordTimes.findIndex((w) => t >= w[0] && t < w[1] + 0.05);
    const i = wi >= 0 ? wi : c.wordTimes.reduce((k, w, j) => (t >= w[0] ? j : k), 0);
    c = { ...c, words: [c.words[i]], wordTimes: [c.wordTimes[i]], start: c.wordTimes[i][0] };
  }
  const pop = Easing.easeOutBack(clamp((t - c.start) / 0.14));
  const scale = lerp(0.82, 1, pop);
  ctx.save();
  ctx.translate(stage.W / 2, cy);
  ctx.scale(scale, scale);
  ctx.font = `${fs}px ${font}`;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  const words = c.words.map((w) => w.toUpperCase());
  const lines = wrapWords(ctx, words, stage.safe.w * 0.92);
  const lh = fs * 1.08;
  // Speaker name tag above the caption (dialogue only, never for the narrator).
  const spk = c.line && c.line.char && tl.characters && tl.characters[c.line.char];
  if (spk && tl.options?.showNames !== false) {
    const ids = Object.keys(tl.characters);
    const col = NAME_COLORS[ids.indexOf(c.line.char) % NAME_COLORS.length];
    const nfs = fs * 0.56;
    ctx.save();
    ctx.font = `${nfs}px ${CAP_FONT}`;
    ctx.textAlign = "center";
    ctx.lineWidth = nfs * 0.22;
    ctx.strokeStyle = "#111";
    const ny = -((lines.length - 1) * lh) / 2 - fs * 0.86;
    const name = String(spk.name || "").toUpperCase();
    ctx.strokeText(name, 0, ny);
    ctx.fillStyle = col;
    ctx.fillText(name, 0, ny);
    ctx.restore();
    ctx.font = `${fs}px ${font}`;
    ctx.textAlign = "left";
  }
  const accent = tl.options?.direction?.accent;
  const base = style === "kuning" ? "#FFE14D" : "#FFFFFF";
  const hi = style === "kuning" ? "#FFFFFF" : accent && lum(accent) > 0.5 ? accent : "#FFE14D";
  lines.forEach((idxs, li) => {
    const text = idxs.map((i) => words[i]).join(" ");
    const tw = ctx.measureText(text).width;
    let x = -tw / 2;
    const ly = (li - (lines.length - 1) / 2) * lh;
    for (const i of idxs) {
      const w = words[i];
      const ww = ctx.measureText(w).width;
      const active = (style === "tiktok" || style === "komik") && t >= c.wordTimes[i][0] && t < c.wordTimes[i][1] + 0.02;
      ctx.lineWidth = fs * (style === "komik" ? 0.2 : 0.16);
      ctx.strokeStyle = "#111111";
      ctx.strokeText(w, x, ly);
      ctx.fillStyle = active ? hi : base;
      ctx.fillText(w, x, ly);
      x += ww + ctx.measureText(" ").width;
    }
  });
  ctx.restore();
  stage.frameTexts.push({ text: c.words.join(" "), role: "caption", x0: stage.safe.left, y0: cy - fs, x1: stage.safe.right, y1: cy + fs, alpha: 1 });
}

export function drawTitleCard(stage, tl, t) {
  if (!tl.options?.titleCard || !tl.title) return;
  const dur = 3.0;
  if (t > dur) return;
  const a = Math.min(Easing.easeOutCubic(clamp(t / 0.35)), clamp((dur - t) / 0.4));
  const ctx = stage.ctx;
  const fs = stage.isPortrait ? 92 : 80;
  const y = stage.isPortrait ? stage.safe.top + 140 : stage.safe.top + 90;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.font = `${fs}px ${CAP_FONT}`;
  const words = tl.title.toUpperCase().split(/\s+/);
  const lines = wrapWords(ctx, words, stage.safe.w * 0.9);
  const lh = fs * 1.1;
  const boxH = lines.length * lh + 50;
  const drop = lerp(-30, 0, Easing.easeOutBack(clamp(t / 0.45)));
  ctx.fillStyle = "#FFE14D";
  ctx.translate(stage.W / 2, y + drop);
  ctx.rotate(-0.02);
  const maxW = Math.max(...lines.map((l) => ctx.measureText(l.map((i) => words[i]).join(" ")).width)) + 70;
  ctx.beginPath();
  ctx.roundRect(-maxW / 2, -lh / 2 - 25, maxW, boxH, 18);
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#111";
  ctx.stroke();
  ctx.fillStyle = "#111";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  lines.forEach((l, i) => ctx.fillText(l.map((k) => words[k]).join(" "), 0, i * lh));
  ctx.restore();
}

export function drawFades(stage, t, starts = [], ends = [], duration = 0, quick = false) {
  let a = 0;
  // Voiceover mode keeps talking through cuts, so scene changes are a short dip instead of a long fade.
  const fo = quick ? 0.1 : 0.3, fi = quick ? 0.15 : 0.35, peak = quick ? 0.8 : 1;
  a = Math.max(a, 1 - clamp(t / 0.35));
  if (duration) a = Math.max(a, 1 - clamp((duration - t) / 0.6));
  for (let i = 1; i < starts.length; i++) {
    const s = starts[i];
    if (t >= s - fo && t < s) a = Math.max(a, peak * clamp((t - (s - fo)) / fo));
    if (t >= s && t < s + fi) a = Math.max(a, peak * (1 - clamp((t - s) / fi)));
  }
  if (a <= 0.001) return;
  const ctx = stage.ctx;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, stage.W, stage.H);
  ctx.restore();
}

function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, rr = i % 2 ? r * 0.28 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

// Comic emotion stickers above heads (positions come from the 3D director).
export function drawFX(stage, list, t) {
  const ctx = stage.ctx;
  for (const f of list) {
    const pop = Easing.easeOutBack(clamp(f.age / 0.25), 2.2);
    if (pop <= 0.01) continue;
    const S = f.size;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(pop, pop);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    const wob = Math.sin(t * 9 + f.seed) * 0.06;
    switch (f.expr) {
      case "kaget": {
        ctx.translate(S * 0.28, -S * 0.12);
        ctx.rotate(0.12 + wob);
        ctx.strokeStyle = "#1a1a1a"; ctx.lineWidth = S * 0.045;
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI / 2 + (i - 2) * 0.42;
          ctx.beginPath(); ctx.moveTo(Math.cos(a) * S * 0.22, Math.sin(a) * S * 0.22); ctx.lineTo(Math.cos(a) * S * 0.36, Math.sin(a) * S * 0.36); ctx.stroke();
        }
        ctx.font = `${S * 0.42}px Anton, Impact, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.lineWidth = S * 0.06; ctx.strokeText("!", 0, 0); ctx.fillStyle = "#FFD23F"; ctx.fillText("!", 0, 0);
        break;
      }
      case "marah": {
        const pulse = 1 + 0.12 * Math.sin(t * 14);
        ctx.translate(S * 0.3, -S * 0.05);
        ctx.scale(pulse, pulse);
        ctx.strokeStyle = "#e0272f"; ctx.lineWidth = S * 0.05;
        for (const [dx, dy, r0] of [[-1, -1, 0], [1, -1, Math.PI / 2], [1, 1, Math.PI], [-1, 1, -Math.PI / 2]]) {
          ctx.beginPath(); ctx.arc(dx * S * 0.09, dy * S * 0.09, S * 0.07, r0, r0 + Math.PI / 2); ctx.stroke();
        }
        ctx.restore(); ctx.save(); ctx.translate(f.x, f.y);
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) {
          const ph = ((t * 1.6 + k / 3 + f.seed) % 1);
          ctx.globalAlpha = 0.85 * (1 - ph);
          ctx.beginPath(); ctx.arc(sx * S * (0.42 + ph * 0.1), S * 0.15 - ph * S * 0.4, S * (0.05 + ph * 0.06), 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case "sedih": {
        ctx.strokeStyle = "#4a7bd0"; ctx.lineWidth = S * 0.035;
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          for (let k = 0; k <= 8; k++) { const y = -S * 0.05 - k * S * 0.03; ctx.lineTo(i * S * 0.16 + Math.sin(k * 1.3 + t * 4) * S * 0.02, y); }
          ctx.stroke();
        }
        break;
      }
      case "bingung": {
        ctx.translate(S * 0.25, -S * 0.12 + Math.sin(t * 5) * S * 0.04);
        ctx.rotate(-0.15 + wob);
        ctx.font = `${S * 0.4}px Anton, Impact, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.lineWidth = S * 0.06; ctx.strokeStyle = "#1a1a1a"; ctx.strokeText("?", 0, 0); ctx.fillStyle = "#9b7fd1"; ctx.fillText("?", 0, 0);
        break;
      }
      case "takut": {
        ctx.fillStyle = "rgba(120,190,255,0.95)"; ctx.strokeStyle = "#2a5b9a"; ctx.lineWidth = S * 0.02;
        for (const [dx, dy, r] of [[0.36, 0.12, 0.07], [0.46, 0.3, 0.05]]) {
          const y = dy * S + ((t * 0.8 + dx) % 1) * S * 0.08;
          ctx.beginPath(); ctx.moveTo(dx * S, y - r * S * 1.6); ctx.quadraticCurveTo(dx * S + r * S, y, dx * S, y + r * S); ctx.quadraticCurveTo(dx * S - r * S, y, dx * S, y - r * S * 1.6); ctx.fill(); ctx.stroke();
        }
        ctx.strokeStyle = "#1a1a1a"; ctx.lineWidth = S * 0.03;
        for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * S * 0.48, S * 0.2); ctx.lineTo(sx * S * 0.56, S * 0.3); ctx.lineTo(sx * S * 0.5, S * 0.4); ctx.stroke(); }
        break;
      }
      case "malu": {
        ctx.strokeStyle = "#ef5d8f"; ctx.lineWidth = S * 0.035;
        for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(sx * S * (0.3 + k * 0.06), S * 0.55); ctx.lineTo(sx * S * (0.36 + k * 0.06), S * 0.45); ctx.stroke(); }
        break;
      }
      case "tertawa": {
        ctx.translate(S * 0.3, -S * 0.1 + Math.abs(Math.sin(t * 9)) * -S * 0.05);
        ctx.rotate(-0.2);
        ctx.font = `${S * 0.22}px Anton, Impact, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.lineWidth = S * 0.045; ctx.strokeStyle = "#1a1a1a"; ctx.strokeText("HAHA", 0, 0); ctx.fillStyle = "#FFD23F"; ctx.fillText("HAHA", 0, 0);
        break;
      }
      case "senang": {
        ctx.fillStyle = "#FFE14D";
        for (const [dx, dy, ph] of [[-0.35, -0.02, 0], [0.38, -0.1, 1.7], [0.2, -0.3, 3.1]]) {
          const tw = 0.6 + 0.4 * Math.sin(t * 7 + ph + f.seed);
          star(ctx, dx * S, dy * S, S * 0.08 * tw);
        }
        break;
      }
    }
    ctx.restore();
  }
}

export function drawEndCard(stage, tl, t) {
  const text = tl.options?.endCard;
  if (!text) return;
  const st = tl.duration - 2.6;
  if (t < st) return;
  const k = clamp((t - st) / 0.4);
  const ctx = stage.ctx;
  ctx.save();
  ctx.fillStyle = `rgba(10,10,14,${0.72 * k})`;
  ctx.fillRect(0, 0, stage.W, stage.H);
  const fs = stage.isPortrait ? 104 : 96;
  ctx.translate(stage.W / 2, stage.H * 0.47);
  const pop = Easing.easeOutBack(clamp((t - st - 0.15) / 0.45));
  ctx.scale(pop, pop);
  ctx.font = `${fs}px ${CAP_FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = fs * 0.16;
  ctx.strokeStyle = "#111";
  const up = text.toUpperCase();
  ctx.strokeText(up, 0, 0);
  ctx.fillStyle = "#FFD23F";
  ctx.fillText(up, 0, 0);
  ctx.restore();
}

// Film looks from the explainer-video engine (vignette, grain, light leak), drawn under the captions.
const LOOKS = {
  sinematik: { vignette: 0.42, grain: 0.6, lightLeak: 0 },
  hangat: { vignette: 0.3, grain: 0.35, lightLeak: 0.55 },
  film_jadul: { vignette: 0.55, grain: 1.4, lightLeak: 0.35, scanlines: 0.05 },
  dramatis: { vignette: 0.68, grain: 0.8, lightLeak: 0 },
};
export function drawLook(stage, tl, t) {
  drawGrade(stage, tl);
  const o = LOOKS[tl.options?.look];
  if (o) drawCinemaAtmosphere(stage, t, o);
}

function lum(hex) {
  const n = parseInt(String(hex).slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

// Colour grade of the chosen video style: its signature palette colour blended over the picture.
function drawGrade(stage, tl) {
  const g = tl.options?.direction?.grade;
  // The 3D player grades its own layer (grade.js); this tint is only for 2D motion graphics.
  if (tl._gradedGL || !g || !(g.kuat > 0) || !/^#[0-9a-f]{6}$/i.test(g.warna || "")) return;
  const ctx = stage.ctx;
  ctx.save();
  // Overlay/colour wash the picture out over a whole video, so every grade is applied as a gentle soft-light tint,
  // with multiply kept for the dark, moody recipes.
  const mode = g.mode === "multiply" ? "multiply" : "soft-light";
  ctx.globalCompositeOperation = mode;
  ctx.globalAlpha = Math.min(0.3, g.kuat) * (mode === "multiply" ? 0.45 : 0.9);
  ctx.fillStyle = g.warna;
  ctx.fillRect(0, 0, stage.W, stage.H);
  ctx.restore();
}

// Cut transition of the chosen video style (flash, shutter, glitch, iris, paper) at scene changes.
export function drawStyleCut(stage, tl, t, cuts) {
  const d = tl.options?.direction;
  if (!d || !d.transisi || d.transisi === "none" || !cuts.length) return false;
  drawCutTransition(stage, t, cuts, d.transisi, { window: d.transisi === "iris" || d.transisi === "paper" ? 0.3 : 0.2,
    color: d.transisi === "shutter" ? d.accent : d.transisi === "iris" ? "#07080C" : undefined });
  return true;
}

// ---------- phone inserts (incoming call, chat, lock-screen notification) ----------
// Full-screen 2D insert over the dimmed 3D picture, popping in over ~5 frames (KACAURUS UI rules).
const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function wrapText(ctx, text, maxW) {
  const out = [];
  let cur = "";
  for (const w of String(text).split(/\s+/)) {
    const test = cur ? cur + " " + w : w;
    if (cur && ctx.measureText(test).width > maxW) { out.push(cur); cur = w; } else cur = test;
  }
  if (cur) out.push(cur);
  return out;
}
function phoneGlyph(ctx, x, y, s, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = "#fff";
  rr(ctx, -s * 0.5, -s * 0.16, s, s * 0.32, s * 0.16); ctx.fill();
  rr(ctx, -s * 0.5, -s * 0.16, s * 0.3, s * 0.5, s * 0.12); ctx.fill();
  rr(ctx, s * 0.2, -s * 0.16, s * 0.3, s * 0.5, s * 0.12); ctx.fill();
  ctx.restore();
}
export function drawPhoneInsert(stage, tl, t) {
  const l = (tl.lines || []).find((x) => x.ui && t >= x.start - 0.12 && t < x.end + 0.1);
  if (!l) return false;
  const ui = l.ui, ctx = stage.ctx, W = stage.W, H = stage.H;
  const tin = clamp((t - (l.start - 0.12)) / 0.17), tout = clamp((l.end + 0.1 - t) / 0.15);
  const a = Math.min(tin, tout);
  const pop = lerp(0.92, 1, Easing.easeOutBack(tin));
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = "rgba(8,10,18,0.62)";
  ctx.fillRect(0, 0, W, H);
  const ph = stage.isPortrait ? H * 0.62 : H * 0.86, pw = ph * 0.49;
  const cx = W / 2, cy = stage.isPortrait ? H * 0.4 : H / 2;
  ctx.translate(cx, cy);
  ctx.scale(pop, pop);
  ctx.translate(-pw / 2, -ph / 2);
  // body and screen
  ctx.fillStyle = "#14161c"; rr(ctx, -pw * 0.035, -pw * 0.035, pw * 1.07, ph + pw * 0.07, pw * 0.16); ctx.fill();
  ctx.save(); rr(ctx, 0, 0, pw, ph, pw * 0.13); ctx.clip();
  const name = ui.dari || (ui.type === "telepon" ? "Nomor tidak dikenal" : "Pesan baru");
  const elapsed = t - l.start;
  if (ui.type === "telepon") {
    const g = ctx.createLinearGradient(0, 0, 0, ph); g.addColorStop(0, "#2b3a63"); g.addColorStop(1, "#111827");
    ctx.fillStyle = g; ctx.fillRect(0, 0, pw, ph);
    const ay = ph * 0.3, ar = pw * 0.17;
    for (let k = 0; k < 2; k++) { // ringing halo
      const ph2 = ((elapsed * 1.2 + k * 0.5) % 1);
      ctx.strokeStyle = `rgba(255,255,255,${0.35 * (1 - ph2)})`; ctx.lineWidth = pw * 0.012;
      ctx.beginPath(); ctx.arc(pw / 2, ay, ar * (1 + ph2 * 0.6), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = "#c9d3e8"; ctx.beginPath(); ctx.arc(pw / 2, ay, ar, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#2b3a63"; ctx.font = `800 ${ar * 1.1}px ${UI_FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(name.trim()[0]?.toUpperCase() || "?", pw / 2, ay + ar * 0.05);
    ctx.fillStyle = "#fff"; ctx.font = `700 ${pw * 0.085}px ${UI_FONT}`;
    ctx.fillText(name, pw / 2, ph * 0.47, pw * 0.9);
    ctx.fillStyle = `rgba(220,228,245,${0.55 + 0.35 * Math.abs(Math.sin(elapsed * 3))})`; ctx.font = `500 ${pw * 0.05}px ${UI_FONT}`;
    ctx.fillText("Panggilan masuk…", pw / 2, ph * 0.53);
    const by = ph * 0.8, br = pw * 0.1;
    const bounce = 1 + 0.08 * Math.max(0, Math.sin(elapsed * 9));
    ctx.fillStyle = "#e5484d"; ctx.beginPath(); ctx.arc(pw * 0.28, by, br, 0, Math.PI * 2); ctx.fill();
    phoneGlyph(ctx, pw * 0.28, by, br * 1.05, Math.PI * 0.75);
    ctx.fillStyle = "#30a46c"; ctx.beginPath(); ctx.arc(pw * 0.72, by, br * bounce, 0, Math.PI * 2); ctx.fill();
    phoneGlyph(ctx, pw * 0.72, by, br * 1.05, -0.2 * Math.sin(elapsed * 18));
  } else if (ui.type === "chat") {
    ctx.fillStyle = "#e9e3d8"; ctx.fillRect(0, 0, pw, ph);
    ctx.fillStyle = "#1f6f68"; ctx.fillRect(0, 0, pw, ph * 0.13);
    ctx.fillStyle = "#cfe9e5"; ctx.beginPath(); ctx.arc(pw * 0.14, ph * 0.075, pw * 0.065, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#1f6f68"; ctx.font = `800 ${pw * 0.07}px ${UI_FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(name.trim()[0]?.toUpperCase() || "?", pw * 0.14, ph * 0.077);
    ctx.textAlign = "left"; ctx.fillStyle = "#fff"; ctx.font = `700 ${pw * 0.062}px ${UI_FONT}`;
    ctx.fillText(name, pw * 0.25, ph * 0.065, pw * 0.7);
    ctx.font = `400 ${pw * 0.04}px ${UI_FONT}`; ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.fillText(elapsed < 0.6 ? "sedang mengetik…" : "online", pw * 0.25, ph * 0.1);
    const msg = ui.teks || l.text || "";
    const fs = pw * 0.058;
    ctx.font = `500 ${fs}px ${UI_FONT}`;
    const lines = wrapText(ctx, msg, pw * 0.66).slice(0, 8);
    const bw = Math.max(...lines.map((x) => ctx.measureText(x).width), pw * 0.2) + pw * 0.08, bh = lines.length * fs * 1.3 + fs * 0.8;
    const bx = pw * 0.05, byy = ph * 0.2;
    if (elapsed < 0.6) { // typing dots before the message lands
      ctx.fillStyle = "#fff"; rr(ctx, bx, byy, pw * 0.22, fs * 1.6, fs * 0.6); ctx.fill();
      for (let k = 0; k < 3; k++) { ctx.fillStyle = `rgba(90,90,90,${0.4 + 0.6 * Math.max(0, Math.sin(elapsed * 10 - k))})`; ctx.beginPath(); ctx.arc(bx + pw * 0.06 + k * pw * 0.05, byy + fs * 0.8, fs * 0.17, 0, Math.PI * 2); ctx.fill(); }
    } else {
      const k = Easing.easeOutBack(clamp((elapsed - 0.6) / 0.2));
      ctx.save(); ctx.translate(bx, byy); ctx.scale(k, k);
      ctx.fillStyle = "#ffffff"; rr(ctx, 0, 0, bw, bh, fs * 0.6); ctx.fill();
      ctx.fillStyle = "#1c1c1c"; ctx.textBaseline = "top";
      lines.forEach((x, i) => ctx.fillText(x, pw * 0.04, fs * 0.4 + i * fs * 1.3));
      ctx.restore();
    }
  } else {
    const g = ctx.createLinearGradient(0, 0, pw, ph); g.addColorStop(0, "#5b4b8a"); g.addColorStop(1, "#1d2b53");
    ctx.fillStyle = g; ctx.fillRect(0, 0, pw, ph);
    ctx.fillStyle = "rgba(255,255,255,0.9)"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = `700 ${pw * 0.05}px ${UI_FONT}`; ctx.fillText("🔒", pw / 2, ph * 0.12);
    const k = Easing.easeOutBack(clamp(elapsed / 0.3));
    const ny = lerp(-ph * 0.15, ph * 0.3, k);
    ctx.fillStyle = "rgba(255,255,255,0.92)"; rr(ctx, pw * 0.05, ny, pw * 0.9, ph * 0.17, pw * 0.06); ctx.fill();
    ctx.fillStyle = "#3b82f6"; rr(ctx, pw * 0.09, ny + ph * 0.03, pw * 0.11, pw * 0.11, pw * 0.03); ctx.fill();
    ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillStyle = "#111";
    ctx.font = `700 ${pw * 0.055}px ${UI_FONT}`; ctx.fillText(name, pw * 0.25, ny + ph * 0.03, pw * 0.65);
    ctx.font = `400 ${pw * 0.046}px ${UI_FONT}`; ctx.fillStyle = "#333";
    wrapText(ctx, ui.teks || l.text || "", pw * 0.66).slice(0, 2).forEach((x, i) => ctx.fillText(x, pw * 0.25, ny + ph * 0.075 + i * pw * 0.06));
  }
  ctx.restore();
  ctx.restore();
  return true;
}

// ?nocap=1 renders clean stills (thumbnails): no captions, title or end card, no fades.
const NOCAP = typeof location !== "undefined" && new URLSearchParams(location.search).get("nocap") === "1";
// Caption height that keeps off the faces on screen, chosen from a few positions inside the TikTok-safe area.
function safeCaptionY(stage, faces) {
  const H = stage.H, W = stage.W;
  const fs = stage.isPortrait ? 96 : 76;
  const cands = stage.isPortrait ? [0.68, 0.77, 0.58, 0.3] : [0.8, 0.88, 0.2];
  const cover = (cy) => {
    const band = [W * 0.08, H * cy - fs * 1.6, W * 0.84, fs * 2.6];
    let worst = 0;
    for (const f of faces || []) {
      const ix = Math.max(0, Math.min(band[0] + band[2], f[0] + f[2]) - Math.max(band[0], f[0]));
      const iy = Math.max(0, Math.min(band[1] + band[3], f[1] + f[3]) - Math.max(band[1], f[1]));
      worst = Math.max(worst, (ix * iy) / Math.max(1, f[2] * f[3]));
    }
    return worst;
  };
  // Keep the usual spot unless it hides a good part of a face; then the first spot that hides the least.
  if (cover(cands[0]) < 0.1) return H * cands[0];
  let best = cands[0], bv = 9;
  for (const c of cands) { const v = cover(c); if (v < bv - 0.05) { bv = v; best = c; } }
  return H * best;
}

// "Lampu padam / gelap total": the room goes dark for the line (a short flicker first), the captions stay readable.
function drawDark(stage, tl, t) {
  const l = (tl.lines || []).find((x) => x.vfx === "gelap" && t >= x.start - 0.05 && t < x.end + 0.35);
  if (!l) return;
  const tin = clamp((t - l.start + 0.05) / 0.35), tout = clamp((l.end + 0.35 - t) / 0.3);
  const flick = t - l.start < 0.35 ? (Math.sin((t - l.start) * 70) > 0 ? 1 : 0.35) : 1;
  const ctx = stage.ctx;
  ctx.save();
  ctx.fillStyle = `rgba(2,3,10,${0.9 * Math.min(tin, tout) * flick})`;
  ctx.fillRect(0, 0, stage.W, stage.H);
  ctx.restore();
}

export function drawOverlay(stage, tl, t, { sceneStarts = [], captionY = null, fx = [], faces = null } = {}) {
  drawLook(stage, tl, t);
  drawDark(stage, tl, t);
  drawFX(stage, fx, t);
  drawPhoneInsert(stage, tl, t);
  if (NOCAP) return;
  drawCaptions(stage, tl, t, { y: captionY ?? (faces ? safeCaptionY(stage, faces) : null) });
  drawEndCard(stage, tl, t);
  drawTitleCard(stage, tl, t);
  const styled = drawStyleCut(stage, tl, t, sceneStarts.slice(1));
  // A styled cut replaces the black dip between scenes; the opening and closing fades stay.
  drawFades(stage, t, styled ? sceneStarts.slice(0, 1) : sceneStarts, [], tl.duration, !!tl.vo);
}
export const NO_CAPTIONS = NOCAP;
