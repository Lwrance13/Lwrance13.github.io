// 2D motion-graphics director: kinetic typography beats driven by narration timing.
import { clamp, lerp, Easing, noise2D, withAlpha } from "/engine/runtime/motion.js";
import { drawPaperBackground, drawDotGrid, drawRadialGlow, drawHighlighter, drawDonutChart, drawVignette } from "/engine/runtime/primitives.js";
import { drawCaptions, drawTitleCard, drawFades, drawLook, drawStyleCut, NO_CAPTIONS } from "./overlay.js";

const HEAD = "'Montserrat ExtraBold', Montserrat, 'Archivo Black', sans-serif";
const NUM = "Anton, 'Archivo Black', Impact, sans-serif";

const THEMES = {
  krem: { bg: "#F5EFE6", ink: "#1F1D1A", sub: "#5B5248", accent: "#E4572E", accent2: "#2E86AB", card: "#FFFFFF", cardStroke: "rgba(0,0,0,0.08)", shape: "#E4572E" },
  malam: { bg: "#0E1630", ink: "#F4F6FB", sub: "#AAB4CF", accent: "#FFD23F", accent2: "#3BCEAC", card: "rgba(255,255,255,0.08)", cardStroke: "rgba(255,255,255,0.16)", shape: "#3BCEAC" },
  cerah: { bg: "#FF7A59", ink: "#FFFFFF", sub: "#FFF4EA", accent: "#1B1B3A", accent2: "#FFF275", card: "rgba(255,255,255,0.2)", cardStroke: "rgba(255,255,255,0.35)", shape: "#FFFFFF", grads: [["#FF7A59", "#FFB347"], ["#6A5AE0", "#B06AB3"], ["#00A6A6", "#56CCF2"], ["#F2545B", "#F7B267"]] },
  kertas: { bg: "#FBF8F1", ink: "#22313F", sub: "#5A6B7B", accent: "#E94F37", accent2: "#3F88C5", card: "#FFFFFF", cardStroke: "rgba(34,49,63,0.15)", shape: "#3F88C5" },
};

function parseEmphasis(text) {
  let open = false;
  return String(text || "").split(/\s+/).filter(Boolean).map((w) => {
    const starts = w.startsWith("*");
    const em = open || starts;
    const stars = (w.match(/\*/g) || []).length;
    if (starts && stars === 1) open = true;
    else if (!starts && stars % 2 === 1) open = false;
    return { w: w.replace(/\*/g, ""), em };
  }).filter((x) => x.w);
}

function layout(ctx, words, maxW) {
  const lines = [];
  let cur = [], curW = 0;
  const sp = ctx.measureText(" ").width;
  for (const wd of words) {
    const ww = ctx.measureText(wd.w).width;
    if (cur.length && curW + sp + ww > maxW) { lines.push({ words: cur, width: curW }); cur = []; curW = 0; }
    curW += (cur.length ? sp : 0) + ww;
    cur.push({ ...wd, width: ww });
  }
  if (cur.length) lines.push({ words: cur, width: curW });
  return lines;
}

function kinetic(ctx, th, text, cx, cy, maxW, size, t0, t, { color = th.ink, align = "center", stagger = 0.07, font = HEAD, upper = false, hl = true } = {}) {
  ctx.save();
  ctx.font = `800 ${size}px ${font}`;
  const words = parseEmphasis(upper ? String(text || "").toUpperCase() : text);
  let lines = layout(ctx, words, maxW);
  let fsz = size;
  while (lines.length > 4 && fsz > size * 0.6) {
    fsz *= 0.9;
    ctx.font = `800 ${fsz}px ${font}`;
    lines = layout(ctx, words, maxW);
  }
  const lh = fsz * 1.12;
  const sp = ctx.measureText(" ").width;
  ctx.textBaseline = "middle";
  let idx = 0;
  const top = cy - ((lines.length - 1) * lh) / 2;
  lines.forEach((ln, li) => {
    let x = align === "center" ? cx - ln.width / 2 : cx;
    const y = top + li * lh;
    for (const wd of ln.words) {
      const k = clamp((t - t0 - idx * stagger) / 0.38);
      const e = Easing.easeOutBack(k);
      if (k > 0) {
        if (wd.em && hl) drawHighlighter(ctx, x - 8, y - fsz * 0.42, wd.width + 16, fsz * 0.86, clamp((t - t0 - idx * stagger - 0.25) / 0.4), th.accent2, 0.45);
        ctx.globalAlpha = clamp(k * 2.2);
        ctx.fillStyle = wd.em ? th.accent : color;
        ctx.fillText(wd.w, x, y + (1 - e) * fsz * 0.45);
        ctx.globalAlpha = 1;
      }
      x += wd.width + sp;
      idx++;
    }
  });
  ctx.restore();
  return { height: lines.length * lh, lines: lines.length, size: fsz };
}

const bgCache = new Map();
function staticLayer(stage, th, beatIdx, themeName) {
  const key = `${themeName}|${th.bg}|${themeName === "cerah" ? beatIdx % th.grads.length : 0}|${stage.W}x${stage.H}|${stage.renderScale}`;
  let c = bgCache.get(key);
  if (c) return c;
  const { W, H } = stage, sc = stage.renderScale;
  c = document.createElement("canvas");
  c.width = Math.round(W * sc);
  c.height = Math.round(H * sc);
  const ctx = c.getContext("2d");
  ctx.scale(sc, sc);
  if (themeName === "cerah") {
    const a = th.grads[beatIdx % th.grads.length];
    const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
    g.addColorStop(0, a[0]);
    g.addColorStop(1, a[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  } else if (themeName === "malam") {
    ctx.fillStyle = th.bg;
    ctx.fillRect(0, 0, W, H);
    drawDotGrid(ctx, W, H, { spacing: 54, radius: 1.6, color: "rgba(255,255,255,0.08)" });
    drawVignette(ctx, W, H, 0.35);
  } else {
    drawPaperBackground(ctx, W, H, th.bg, th.ink, 101);
    if (themeName === "kertas") {
      ctx.strokeStyle = "rgba(63,136,197,0.18)";
      ctx.lineWidth = 2;
      for (let y = 160; y < H; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.strokeStyle = "rgba(233,79,55,0.35)";
      ctx.beginPath(); ctx.moveTo(110, 0); ctx.lineTo(110, H); ctx.stroke();
    }
  }
  bgCache.set(key, c);
  return c;
}

const glowCache = new Map();
function glowSprite(color) {
  let c = glowCache.get(color);
  if (!c) {
    c = document.createElement("canvas");
    c.width = c.height = 128;
    drawRadialGlow(c.getContext("2d"), 64, 64, 64, color, 1);
    glowCache.set(color, c);
  }
  return c;
}

function background(stage, th, t, beatIdx, themeName) {
  const { ctx, W, H } = stage;
  ctx.drawImage(staticLayer(stage, th, beatIdx, themeName), 0, 0, W, H);
  if (themeName === "malam") {
    ctx.save();
    ctx.globalAlpha = 0.16;
    const r1 = W * 0.8;
    ctx.drawImage(glowSprite(th.accent2), W * (0.3 + 0.1 * Math.sin(t * 0.3)) - r1, H * 0.3 - r1, r1 * 2, r1 * 2);
    ctx.globalAlpha = 0.1;
    const r2 = W * 0.7;
    ctx.drawImage(glowSprite(th.accent), W * 0.8 - r2, H * (0.75 + 0.05 * Math.sin(t * 0.4)) - r2, r2 * 2, r2 * 2);
    ctx.restore();
  }
  ctx.save();
  const base = ctx.getTransform();
  for (let i = 0; i < 9; i++) {
    const x = (0.1 + ((i * 0.37) % 1) * 0.8) * W + noise2D(t * 0.15, i * 3.1, 7) * 60;
    const y = (0.08 + ((i * 0.61) % 1) * 0.84) * H + noise2D(i * 2.3, t * 0.15, 9) * 80;
    const r = 18 + (i % 4) * 14;
    ctx.globalAlpha = themeName === "malam" ? 0.12 : 0.1;
    ctx.fillStyle = ctx.strokeStyle = i % 2 ? th.shape : th.accent;
    ctx.setTransform(base);
    ctx.translate(x, y);
    ctx.rotate(t * 0.2 * (i % 2 ? 1 : -1) + i);
    if (i % 3 === 0) { ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); }
    else if (i % 3 === 1) { ctx.beginPath(); ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.35); ctx.fill(); }
    else { ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke(); }
  }
  ctx.restore();
}

function card(ctx, x, y, w, h, { fill, stroke, strokeWidth = 1.5, radius = 26, alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = "rgba(0,0,0,0.14)";
  ctx.beginPath(); ctx.roundRect(x + 4, y + 10, w, h, radius); ctx.fill();
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, radius); ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = strokeWidth; ctx.stroke(); }
  ctx.restore();
}

function formatID(n, decimals) {
  return n.toLocaleString("id-ID", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function parseValue(v) {
  const m = String(v ?? "").match(/^(.*?)(\d+(?:[.,]\d+)*)(.*)$/);
  if (!m) return null;
  const raw = m[2];
  let num, dec = 0;
  if (/,\d{1,2}$/.test(raw)) { num = parseFloat(raw.replace(/\./g, "").replace(",", ".")); dec = raw.split(",")[1].length; }
  else if (/\.\d{1,2}$/.test(raw) && raw.split(".").length === 2 && raw.split(".")[1].length <= 2) { num = parseFloat(raw); dec = raw.split(".")[1].length; }
  else num = parseFloat(raw.replace(/[.,]/g, ""));
  return { prefix: m[1], num, dec, suffix: m[3] };
}

// ---------- promo beats (uploaded pictures in device mockups, features, price, testimonial, call to action) ----------
const IMG = new Map();
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
// Draws an image to cover (or contain) a box, panning slowly down a tall screenshot over the beat.
function drawImage(ctx, img, x, y, w, h, { fit = "cover", pan = 0 } = {}) {
  if (!img) {
    ctx.fillStyle = "rgba(127,127,127,0.25)"; ctx.fillRect(x, y, w, h);
    return;
  }
  const ir = img.width / img.height, br = w / h;
  if (fit === "contain") {
    const dw = ir > br ? w : h * ir, dh = ir > br ? w / ir : h;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    return;
  }
  if (ir > br) { const sw = img.height * br; ctx.drawImage(img, (img.width - sw) / 2, 0, sw, img.height, x, y, w, h); }
  else { const sh = img.width / br; const sy = (img.height - sh) * pan; ctx.drawImage(img, 0, sy, img.width, sh, x, y, w, h); }
}
function wrapLines(ctx, text, maxW) {
  const out = []; let cur = "";
  for (const w of String(text || "").split(/\s+/)) {
    const tt = cur ? cur + " " + w : w;
    if (cur && ctx.measureText(tt).width > maxW) { out.push(cur); cur = w; } else cur = tt;
  }
  if (cur) out.push(cur);
  return out;
}
function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr2 = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); }
  ctx.closePath(); ctx.fill();
}

function drawPromo(stage, th, b, t, tl) {
  const { ctx, W, H, isPortrait: P } = stage;
  const v = b.visual || {};
  const u = P ? 1 : 0.82;
  const t0 = b.start, dur = Math.max(1, b.end - b.start);
  const maxW = stage.safe.w * 0.94, cx = W / 2;
  const headline = v.headline || b.text;
  const img = v.media ? IMG.get(v.media) : null;
  const type = v.type;
  if (type === "galeri") {
    // 2-4 pictures together: cards pop in one after another (slight tilt, springy), float, and slowly zoom.
    const ids = (v.gallery || []).filter((g) => IMG.has(g)).slice(0, 4);
    const top = stage.safe.top + (P ? 120 : 60);
    const r = kinetic(ctx, th, headline, cx, top, maxW, 64 * u, t0, t);
    const y0 = top + r.height / 2 + 50, areaH = (P ? H * 0.6 : H * 0.62), areaW = P ? stage.safe.w : W * 0.8;
    const x0 = cx - areaW / 2, gap = 26;
    const n = Math.max(1, ids.length);
    // layout: 2 = stacked (portrait) / side by side, 3 = one big + two small, 4 = 2x2
    const cells = [];
    if (n === 1) cells.push([x0, y0, areaW, areaH]);
    else if (n === 2) {
      if (P) { const ch = (areaH - gap) / 2; cells.push([x0, y0, areaW, ch], [x0, y0 + ch + gap, areaW, ch]); }
      else { const cw = (areaW - gap) / 2; cells.push([x0, y0, cw, areaH], [x0 + cw + gap, y0, cw, areaH]); }
    } else if (n === 3) {
      const bigH = areaH * 0.56, sw = (areaW - gap) / 2, sh = areaH - bigH - gap;
      cells.push([x0, y0, areaW, bigH], [x0, y0 + bigH + gap, sw, sh], [x0 + sw + gap, y0 + bigH + gap, sw, sh]);
    } else {
      const cw = (areaW - gap) / 2, ch = (areaH - gap) / 2;
      cells.push([x0, y0, cw, ch], [x0 + cw + gap, y0, cw, ch], [x0, y0 + ch + gap, cw, ch], [x0 + cw + gap, y0 + ch + gap, cw, ch]);
    }
    ids.forEach((g, i) => {
      const im = IMG.get(g);
      const [x, y, w, h] = cells[i];
      const k = Easing.easeOutBack(clamp((t - t0 - 0.2 - i * 0.22) / 0.5), 1.4);
      if (k <= 0) return;
      const tilt = (i % 2 ? 1 : -1) * 0.035 * (1 - clamp((t - t0 - i * 0.22) / 1.2)) + Math.sin((t - t0) * 1.3 + i) * 0.006;
      const fl = Math.sin((t - t0) * 1.5 + i * 1.7) * 6;
      ctx.save();
      ctx.translate(x + w / 2, y + h / 2 + fl + (1 - k) * 80);
      ctx.rotate(tilt);
      ctx.scale(0.85 + 0.15 * k, 0.85 + 0.15 * k);
      ctx.globalAlpha = clamp(k);
      ctx.shadowColor = "rgba(0,0,0,0.28)"; ctx.shadowBlur = 36; ctx.shadowOffsetY = 16;
      rr(ctx, -w / 2, -h / 2, w, h, 26); ctx.fillStyle = "#ffffff"; ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.save(); rr(ctx, -w / 2 + 10, -h / 2 + 10, w - 20, h - 20, 18); ctx.clip();
      const z = 1 + 0.07 * clamp((t - t0) / dur);
      const tall = im && im.height / im.width > 1.6;
      // A picture whose shape is far from the card's (a tall product photo in a wide card) is shown whole, not cropped:
      // the product's name and price printed on it must stay readable.
      const mismatch = im ? Math.abs(Math.log((im.width / im.height) / ((w - 20) / (h - 20)))) : 0;
      const whole = mismatch > 0.04 && !tall;
      if (whole) { ctx.fillStyle = "#f3f1ec"; ctx.fillRect(-w / 2 + 10, -h / 2 + 10, w - 20, h - 20); }
      drawImage(ctx, im, -(w - 20) * z / 2, -(h - 20) * z / 2, (w - 20) * z, (h - 20) * z,
        { fit: whole ? "contain" : "cover", pan: tall ? clamp((t - t0) / dur) * 0.6 : 0.5 });
      ctx.restore();
      ctx.restore();
    });
    return;
  }
  if (type === "produk") {
    const top = stage.safe.top + (P ? 120 : 60);
    const r = kinetic(ctx, th, headline, cx, top, maxW, 66 * u, t0, t);
    const k = Easing.easeOutBack(clamp((t - t0 - 0.15) / 0.55), 1.2);
    const float = Math.sin((t - t0) * 1.6) * 8;
    const pan = clamp((t - t0 - 0.6) / Math.max(1, dur - 0.8));
    ctx.save();
    if (v.frame === "browser") {
      const bw = P ? stage.safe.w : W * 0.62, bh = P ? H * 0.5 : H * 0.62;
      const bx = cx - bw / 2, by = top + r.height / 2 + 60 + (1 - k) * 120 + float;
      ctx.globalAlpha = clamp(k);
      ctx.shadowColor = "rgba(0,0,0,0.28)"; ctx.shadowBlur = 50; ctx.shadowOffsetY = 20;
      rr(ctx, bx, by, bw, bh, 24); ctx.fillStyle = "#ffffff"; ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.fillStyle = "#eceef2"; rr(ctx, bx, by, bw, 64, [24, 24, 0, 0]); ctx.fill();
      ["#ff5f57", "#febc2e", "#28c840"].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(bx + 34 + i * 30, by + 32, 9, 0, Math.PI * 2); ctx.fill(); });
      ctx.fillStyle = "#ffffff"; rr(ctx, bx + 140, by + 14, bw - 170, 36, 18); ctx.fill();
      ctx.fillStyle = "#56606e"; ctx.font = `600 ${22 * u + 4}px ${HEAD}`; ctx.textBaseline = "middle"; ctx.textAlign = "left";
      ctx.fillText("🔒 " + (v.url || tl.brand?.link || "").replace(/^https?:\/\//, ""), bx + 158, by + 33, bw - 210);
      ctx.save(); rr(ctx, bx, by + 64, bw, bh - 64, [0, 0, 24, 24]); ctx.clip();
      drawImage(ctx, img, bx, by + 64, bw, bh - 64, { pan });
      ctx.restore();
    } else if (v.frame === "foto") {
      const pw = P ? stage.safe.w * 0.86 : W * 0.5, ph = P ? H * 0.5 : H * 0.6;
      const px = cx - pw / 2, py = top + r.height / 2 + 60 + (1 - k) * 120 + float;
      ctx.globalAlpha = clamp(k);
      ctx.shadowColor = "rgba(0,0,0,0.25)"; ctx.shadowBlur = 40; ctx.shadowOffsetY = 18;
      rr(ctx, px, py, pw, ph, 36); ctx.fillStyle = th.card === "#FFFFFF" ? "#ffffff" : "rgba(255,255,255,0.95)"; ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.save(); rr(ctx, px + 18, py + 18, pw - 36, ph - 36, 26); ctx.clip();
      const zoom = 1 + 0.06 * clamp((t - t0) / dur);
      const zw = (pw - 36) * zoom, zh = (ph - 36) * zoom;
      drawImage(ctx, img, cx - zw / 2, py + 18 - (zh - (ph - 36)) / 2, zw, zh, { fit: img && img.width / img.height > 1.6 ? "contain" : "cover", pan: 0.5 });
      ctx.restore();
    } else {
      // phone: bezel, notch, the screenshot scrolling down inside
      const ph = P ? H * 0.56 : H * 0.7, pw = ph * 0.49;
      const px = cx - pw / 2, py = top + r.height / 2 + 50 + (1 - k) * 160 + float;
      ctx.translate(cx, py + ph / 2);
      ctx.rotate((1 - k) * 0.12 + Math.sin((t - t0) * 1.1) * 0.012);
      ctx.translate(-cx, -(py + ph / 2));
      ctx.globalAlpha = clamp(k);
      ctx.shadowColor = "rgba(0,0,0,0.35)"; ctx.shadowBlur = 60; ctx.shadowOffsetY = 26;
      rr(ctx, px - 16, py - 16, pw + 32, ph + 32, pw * 0.16); ctx.fillStyle = "#15171c"; ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.save(); rr(ctx, px, py, pw, ph, pw * 0.12); ctx.clip();
      drawImage(ctx, img, px, py, pw, ph, { pan });
      ctx.restore();
      ctx.fillStyle = "#15171c"; rr(ctx, cx - pw * 0.15, py + 10, pw * 0.3, 26, 13); ctx.fill();
    }
    ctx.restore();
    if (v.sub) kinetic(ctx, th, v.sub, cx, H * (P ? 0.86 : 0.9), maxW, 40 * u, t0 + 0.7, t, { color: th.sub, stagger: 0.04, hl: false });
  } else if (type === "fitur") {
    const items = (v.items || []).slice(0, 4);
    const top = stage.safe.top + (P ? 160 : 80);
    const r = kinetic(ctx, th, headline, cx, top, maxW, 70 * u, t0, t);
    const n = Math.max(1, items.length);
    const cols = P ? 1 : 2, rows = Math.ceil(n / cols);
    const gw = stage.safe.w, cw = (gw - (cols - 1) * 28) / cols;
    const ch = Math.min(220 * u, ((P ? H * 0.6 : H * 0.6) - (rows - 1) * 26) / rows);
    const y0 = top + r.height / 2 + 60;
    const step = Math.min(0.8, (dur * 0.6) / n);
    items.forEach((it, i) => {
      const k = Easing.easeOutBack(clamp((t - t0 - 0.4 - i * step) / 0.45), 1.3);
      if (k <= 0) return;
      const x = stage.safe.left + (i % cols) * (cw + 28), y = y0 + Math.floor(i / cols) * (ch + 26);
      ctx.save();
      ctx.translate(x + cw / 2, y + ch / 2); ctx.scale(0.85 + 0.15 * k, 0.85 + 0.15 * k); ctx.translate(-(x + cw / 2), -(y + ch / 2));
      card(ctx, x, y, cw, ch, { fill: th.card, stroke: th.cardStroke, radius: 30, alpha: clamp(k) });
      ctx.globalAlpha = clamp(k);
      const m = String(it).match(/^(\p{Extended_Pictographic}\uFE0F?)\s*(.*)$/u);
      const icon = m ? m[1] : "✓", label = m ? m[2] : String(it);
      ctx.fillStyle = i % 2 ? th.accent2 : th.accent;
      rr(ctx, x + 26, y + ch / 2 - ch * 0.3, ch * 0.6, ch * 0.6, 22); ctx.fill();
      ctx.font = `${ch * 0.3}px 'Noto Color Emoji', ${HEAD}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = "#fff"; ctx.fillText(icon, x + 26 + ch * 0.3, y + ch / 2 + 2);
      ctx.fillStyle = th.ink; ctx.textAlign = "left";
      let fs = Math.min(50 * u, ch * 0.26);
      ctx.font = `800 ${fs}px ${HEAD}`;
      const tw = cw - ch * 0.6 - 70;
      let lines = wrapLines(ctx, label, tw);
      while (lines.length > 2 && fs > 26) { fs -= 2; ctx.font = `800 ${fs}px ${HEAD}`; lines = wrapLines(ctx, label, tw); }
      lines.slice(0, 2).forEach((ln, j) => ctx.fillText(ln, x + ch * 0.6 + 50, y + ch / 2 + (j - (Math.min(2, lines.length) - 1) / 2) * fs * 1.15));
      ctx.restore();
    });
  } else if (type === "harga") {
    const top = stage.safe.top + (P ? 200 : 100);
    kinetic(ctx, th, headline, cx, top, maxW, 70 * u, t0, t);
    const k = Easing.easeOutBack(clamp((t - t0 - 0.3) / 0.5), 1.4);
    const cy = H * (P ? 0.5 : 0.55);
    const cw = P ? stage.safe.w * 0.9 : W * 0.5, chh = P ? 520 : 420;
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(k, k); ctx.translate(-cx, -cy);
    card(ctx, cx - cw / 2, cy - chh / 2, cw, chh, { fill: th.card, stroke: th.cardStroke, radius: 40 });
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    if (v.old) {
      ctx.fillStyle = th.sub; ctx.font = `700 ${56 * u}px ${HEAD}`;
      const ow = ctx.measureText(v.old).width;
      ctx.fillText(v.old, cx, cy - chh * 0.24);
      const s = clamp((t - t0 - 0.8) / 0.35);
      ctx.strokeStyle = "#e5484d"; ctx.lineWidth = 8; ctx.beginPath();
      ctx.moveTo(cx - ow / 2 - 10, cy - chh * 0.24 + 4); ctx.lineTo(cx - ow / 2 - 10 + (ow + 20) * s, cy - chh * 0.24 - 4); ctx.stroke();
    }
    const pk = Easing.easeOutBack(clamp((t - t0 - 1.0) / 0.4), 1.6);
    ctx.save(); ctx.translate(cx, cy + chh * 0.04); ctx.scale(pk, pk);
    ctx.fillStyle = th.accent; ctx.font = `${(v.value || "").length > 10 ? 120 : 150}px ${NUM}`;
    ctx.fillText(v.value || "", 0, 0, cw * 0.9);
    ctx.restore();
    if (v.sub) { ctx.fillStyle = th.sub; ctx.font = `600 ${38 * u}px ${HEAD}`; ctx.fillText(v.sub, cx, cy + chh * 0.3, cw * 0.88); }
    ctx.restore();
    if (v.badge) {
      const bk = Easing.easeOutBack(clamp((t - t0 - 1.3) / 0.35), 2);
      let bfs = 40 * u;
      ctx.font = `800 ${bfs}px ${HEAD}`;
      while (ctx.measureText(v.badge).width + 50 > stage.safe.w * 0.6 && bfs > 24) { bfs -= 2; ctx.font = `800 ${bfs}px ${HEAD}`; }
      const bw2 = ctx.measureText(v.badge).width + 50;
      // the tilted badge stays inside the safe area, at the card's top-right corner
      const bx = Math.min(cx + cw * 0.36, stage.safe.left + stage.safe.w - bw2 / 2 - 6);
      ctx.save(); ctx.translate(bx, cy - chh * 0.5); ctx.rotate(0.14); ctx.scale(bk, bk);
      ctx.fillStyle = "#e5484d";
      rr(ctx, -bw2 / 2, -40, bw2, 80, 40); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(v.badge, 0, 2);
      ctx.restore();
    }
  } else if (type === "testimoni") {
    const k = Easing.easeOutCubic(clamp((t - t0 - 0.1) / 0.5));
    const cw = stage.safe.w, top = H * (P ? 0.3 : 0.24);
    ctx.save();
    ctx.globalAlpha = k;
    ctx.font = `700 ${50 * u}px ${HEAD}`;
    const lines = wrapLines(ctx, "“" + headline.replace(/\*/g, "") + "”", cw - 100).slice(0, 6);
    const chh = 200 + lines.length * 64 * u + (img ? 120 : 0);
    card(ctx, stage.safe.left, top + (1 - k) * 60, cw, chh, { fill: th.card, stroke: th.cardStroke, radius: 36 });
    ctx.fillStyle = "#f5a524";
    for (let i = 0; i < 5; i++) { const sk = Easing.easeOutBack(clamp((t - t0 - 0.4 - i * 0.08) / 0.3), 2); if (sk > 0) { ctx.save(); ctx.translate(stage.safe.left + 70 + i * 62, top + 70); ctx.scale(sk, sk); star(ctx, 0, 0, 24); ctx.restore(); } }
    ctx.fillStyle = th.ink; ctx.textAlign = "left"; ctx.textBaseline = "top";
    lines.forEach((ln, i) => ctx.fillText(ln, stage.safe.left + 50, top + 130 + i * 64 * u));
    const wy = top + 150 + lines.length * 64 * u;
    if (img) { ctx.save(); ctx.beginPath(); ctx.arc(stage.safe.left + 100, wy + 50, 50, 0, Math.PI * 2); ctx.clip(); drawImage(ctx, img, stage.safe.left + 50, wy, 100, 100); ctx.restore(); }
    ctx.fillStyle = th.sub; ctx.font = `700 ${38 * u}px ${HEAD}`; ctx.textBaseline = "middle";
    ctx.fillText("— " + (v.who || ""), stage.safe.left + (img ? 170 : 50), wy + (img ? 50 : 10));
    ctx.restore();
  } else if (type === "cta") {
    const logo = IMG.get(v.media || tl.brand?.logo);
    const cy = H * (P ? 0.36 : 0.32);
    if (logo) {
      const lk = Easing.easeOutBack(clamp((t - t0) / 0.5), 1.5);
      const s = (P ? 260 : 200) * lk;
      ctx.save(); ctx.translate(cx, cy - 40); ctx.scale(lk, lk);
      drawImage(ctx, logo, -s / (2 * lk), -s / (2 * lk), s / lk, s / lk, { fit: "contain" });
      ctx.restore();
    }
    const r = kinetic(ctx, th, headline, cx, cy + (logo ? 200 : 0), maxW, 80 * u, t0 + 0.2, t);
    // The button says what the closing line asks for; "Coba sekarang" only for a product, never for an explainer.
    const label = v.value || v.sub || (tl.brand && (tl.brand.nama || tl.brand.link) ? "Coba sekarang" : "Follow untuk info lainnya");
    const bk = Easing.easeOutBack(clamp((t - t0 - 0.6) / 0.45), 1.6);
    const pulse = 1 + 0.04 * Math.max(0, Math.sin((t - t0) * 5));
    const by = cy + (logo ? 200 : 0) + r.height / 2 + 140;
    ctx.save(); ctx.translate(cx, by); ctx.scale(bk * pulse, bk * pulse);
    ctx.font = `800 ${58 * u}px ${HEAD}`;
    const bw = Math.min(stage.safe.w, ctx.measureText(label).width + 120);
    ctx.shadowColor = "rgba(0,0,0,0.25)"; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
    ctx.fillStyle = th.accent; rr(ctx, -bw / 2, -62, bw, 124, 62); ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.fillStyle = luminance(th.accent) > 0.6 ? "#111" : "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(label, 0, 3, bw - 60);
    ctx.restore();
    // a hand taps the button once
    const tap = clamp((t - t0 - 1.3) / 0.6);
    if (tap > 0 && tap < 1) {
      const hx = cx + 120 - 60 * Easing.easeOutCubic(Math.min(1, tap * 1.6)), hy = by + 120 - 80 * Easing.easeOutCubic(Math.min(1, tap * 1.6));
      ctx.font = `${90 * u}px 'Noto Color Emoji'`; ctx.textAlign = "center"; ctx.fillText("👆", hx, hy + 60);
      if (tap > 0.6) { ctx.strokeStyle = withAlpha(th.accent, 1 - tap); ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx + 60, by + 40, 40 + (tap - 0.6) * 160, 0, Math.PI * 2); ctx.stroke(); }
    }
    const url = v.url || tl.brand?.link;
    if (url) kinetic(ctx, th, url.replace(/^https?:\/\//, ""), cx, by + 150, maxW, 46 * u, t0 + 0.9, t, { color: th.sub, stagger: 0.02, hl: false });
  }
}

function drawBeat(stage, th, b, t) {
  const { ctx, W, H, isPortrait: P } = stage;
  const v = b.visual || {};
  const u = P ? 1 : 0.82;
  const t0 = b.start;
  const maxW = stage.safe.w * 0.94;
  const cx = W / 2;
  const type = v.type || "judul";
  const headline = v.headline || b.text;

  if (type === "judul") {
    const barK = Easing.easeOutCubic(clamp((t - t0 - 0.1) / 0.5));
    const r = kinetic(ctx, th, headline, cx, H * (P ? 0.42 : 0.44), maxW, 120 * u, t0 + 0.1, t);
    ctx.fillStyle = th.accent;
    ctx.fillRect(cx - 90 * barK, H * (P ? 0.42 : 0.44) - r.height / 2 - 50, 180 * barK, 14);
    if (v.sub) kinetic(ctx, th, v.sub, cx, H * (P ? 0.42 : 0.44) + r.height / 2 + 70 * u, maxW, 46 * u, t0 + 0.6, t, { color: th.sub, stagger: 0.04, hl: false });
  } else if (type === "poin") {
    const k = Easing.easeOutBack(clamp((t - t0) / 0.5), 2.2);
    const by = H * (P ? 0.3 : 0.3);
    const R = 150 * u;
    ctx.save();
    ctx.translate(cx, by);
    ctx.scale(k, k);
    ctx.rotate(Math.sin(t * 1.6) * 0.04);
    ctx.fillStyle = th.accent;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 10; ctx.strokeStyle = withAlpha(th.ink, 0.12); ctx.stroke();
    ctx.font = `${R * 1.05}px 'Noto Color Emoji', sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(v.icon || "💡", 0, R * 0.06);
    ctx.restore();
    const r = kinetic(ctx, th, headline, cx, H * (P ? 0.54 : 0.62), maxW, 92 * u, t0 + 0.35, t);
    if (v.sub) kinetic(ctx, th, v.sub, cx, H * (P ? 0.54 : 0.62) + r.height / 2 + 60 * u, maxW, 44 * u, t0 + 0.8, t, { color: th.sub, stagger: 0.04, hl: false });
  } else if (type === "angka") {
    const pv = parseValue(v.value);
    const cy = H * (P ? 0.36 : 0.4);
    const k = Easing.easeOutCubic(clamp((t - t0 - 0.15) / 1.3));
    const pct = pv && /%/.test(pv.suffix) ? clamp(pv.num / 100) : null;
    if (pct !== null) {
      drawDonutChart(ctx, cx, cy, 250 * u, 34 * u, [{ value: pct, color: th.accent }, { value: 1 - pct, color: "rgba(0,0,0,0)" }], k * 0.999);
    }
    const label = pv ? `${pv.prefix}${formatID(pv.num * k, pv.dec)}${pv.suffix}` : String(v.value || "");
    ctx.save();
    const fs = (pct !== null ? 150 : 210) * u;
    ctx.font = `${fs}px ${NUM}`;
    let tw = ctx.measureText(label).width;
    const scale = Math.min(1, maxW / tw);
    ctx.translate(cx, cy);
    const pop = Easing.easeOutBack(clamp((t - t0) / 0.4));
    ctx.scale(scale * pop, scale * pop);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = pct !== null ? th.ink : th.accent;
    ctx.fillText(label, 0, 0);
    ctx.restore();
    kinetic(ctx, th, headline, cx, cy + (pct !== null ? 360 : 230) * u, maxW, 70 * u, t0 + 0.5, t);
  } else if (type === "daftar") {
    const items = (v.items || []).slice(0, 6);
    const top = stage.safe.top + (P ? 170 : 90);
    const r = kinetic(ctx, th, headline, cx, top, maxW, 76 * u, t0, t);
    const n = Math.max(1, items.length);
    const avail = (P ? H * 0.66 : H * 0.62);
    const ih = Math.min(170 * u, avail / n - 24);
    const y0 = top + r.height / 2 + 60;
    const step = Math.min(0.9, ((b.end - b.start) * 0.65) / n);
    items.forEach((it, i) => {
      const k = Easing.easeOutCubic(clamp((t - t0 - 0.45 - i * step) / 0.4));
      if (k <= 0) return;
      const x = stage.safe.left + (1 - k) * 160;
      const y = y0 + i * (ih + 24);
      card(ctx, x, y, stage.safe.w, ih, { fill: th.card, stroke: th.cardStroke, radius: 26, alpha: k });
      ctx.save();
      ctx.globalAlpha = k;
      ctx.fillStyle = i % 2 ? th.accent2 : th.accent;
      ctx.beginPath(); ctx.arc(x + ih * 0.5, y + ih / 2, ih * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = `${ih * 0.34}px ${NUM}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), x + ih * 0.5, y + ih / 2 + 2);
      ctx.fillStyle = th.ink; ctx.textAlign = "left";
      let fs = Math.min(54 * u, ih * 0.34);
      ctx.font = `800 ${fs}px ${HEAD}`;
      const tw = stage.safe.w - ih - 40;
      while (ctx.measureText(it).width > tw && fs > 26) { fs -= 2; ctx.font = `800 ${fs}px ${HEAD}`; }
      ctx.fillText(it, x + ih + 10, y + ih / 2 + 2);
      ctx.restore();
    });
  } else if (type === "kutipan") {
    ctx.save();
    ctx.globalAlpha = 0.25 * clamp((t - t0) / 0.4);
    ctx.fillStyle = th.accent;
    ctx.font = `${380 * u}px Georgia, serif`;
    ctx.fillText("\u201C", stage.safe.left - 10, H * (P ? 0.36 : 0.42));
    ctx.restore();
    const r = kinetic(ctx, th, headline, cx, H * 0.45, maxW * 0.95, 70 * u, t0 + 0.2, t, { stagger: 0.05 });
    if (v.sub) kinetic(ctx, th, `— ${v.sub}`, cx, H * 0.45 + r.height / 2 + 70 * u, maxW, 42 * u, t0 + 0.9, t, { color: th.sub, hl: false });
  } else if (type === "banding") {
    const top = stage.safe.top + (P ? 140 : 70);
    kinetic(ctx, th, headline, cx, top, maxW, 70 * u, t0, t);
    const L = v.left || {}, R = v.right || {};
    const boxes = P
      ? [[stage.safe.left, H * 0.24, stage.safe.w, H * 0.25], [stage.safe.left, H * 0.55, stage.safe.w, H * 0.25]]
      : [[stage.safe.left, H * 0.24, stage.safe.w * 0.44, H * 0.55], [stage.safe.left + stage.safe.w * 0.56, H * 0.24, stage.safe.w * 0.44, H * 0.55]];
    [[L, th.accent, 0.3], [R, th.accent2, 0.6]].forEach(([side, col, d], i) => {
      const k = Easing.easeOutBack(clamp((t - t0 - d) / 0.45));
      if (k <= 0) return;
      const [x, y, w, h] = boxes[i];
      ctx.save();
      ctx.translate(x + w / 2, y + h / 2);
      ctx.scale(k, k);
      card(ctx, -w / 2, -h / 2, w, h, { fill: th.card, stroke: col, strokeWidth: 6, radius: 32 });
      ctx.fillStyle = col;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      let fs = 84 * u;
      ctx.font = `${fs}px ${NUM}`;
      while (ctx.measureText(String(side.title || "")).width > w * 0.86 && fs > 30) { fs -= 4; ctx.font = `${fs}px ${NUM}`; }
      ctx.fillText(String(side.title || "").toUpperCase(), 0, -h * 0.16);
      ctx.fillStyle = th.ink;
      ctx.font = `800 ${40 * u}px ${HEAD}`;
      const words = parseEmphasis(side.desc || "");
      const lines = layout(ctx, words, w * 0.84);
      lines.slice(0, 3).forEach((ln, li) => ctx.fillText(ln.words.map((x) => x.w).join(" "), 0, h * 0.12 + li * 50 * u));
      ctx.restore();
    });
    const vk = Easing.easeOutBack(clamp((t - t0 - 0.9) / 0.4), 2.5);
    if (vk > 0) {
      const vy = P ? H * 0.515 : H * 0.515;
      ctx.save();
      ctx.translate(cx, vy);
      ctx.scale(vk, vk);
      ctx.rotate(-0.08);
      ctx.fillStyle = th.ink;
      ctx.beginPath(); ctx.arc(0, 0, 72 * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = th.bg === "#0E1630" ? "#0E1630" : "#FFFFFF";
      ctx.font = `${70 * u}px ${NUM}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("VS", 0, 4);
      ctx.restore();
    }
  }
}

function luminance(hex) {
  const n = parseInt(String(hex).slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

// A video-style recipe brings its own palette: dark backgrounds use the "malam" layout, light ones the paper layout.
function styleTheme(t2) {
  if (!t2 || !/^#[0-9a-f]{6}$/i.test(t2.bg || "")) return null;
  const dark = luminance(t2.bg) < 0.45;
  const base = THEMES[dark ? "malam" : "krem"];
  const ink = luminance(t2.ink) < 0.45 === dark ? base.ink : t2.ink;
  return { name: dark ? "malam" : "krem", th: { ...base, bg: t2.bg, ink, sub: withAlpha(ink, 0.7), accent: t2.accent || base.accent,
    accent2: t2.accent2 || base.accent2, shape: t2.accent2 || base.shape } };
}

const PROMO = new Set(["produk", "galeri", "fitur", "harga", "testimoni", "cta"]);

async function loadMedia(tl) {
  const names = new Set([...(tl.media || []), tl.brand?.logo].filter(Boolean));
  await Promise.all([...names].map((n) => new Promise((res) => {
    if (IMG.has(n)) return res();
    const im = new Image();
    im.onload = () => { IMG.set(n, im); res(); };
    im.onerror = () => res();
    im.src = (tl._base || "") + "media/" + n + "?v=" + n;  // names are content hashes: cacheable forever
  })));
}

export async function createMG2D(stage, tl) {
  await loadMedia(tl);
  const custom = styleTheme(tl.options?.direction?.tema2d);
  const themeName = custom ? custom.name : THEMES[tl.options?.theme] ? tl.options.theme : "krem";
  const th0 = custom ? custom.th : THEMES[themeName];
  // Accent colours from the user's reference pictures win over the theme's.
  const rp = tl.options?.refPalette;
  const th = rp && rp.accent ? { ...th0, accent: rp.accent, accent2: rp.accent2 || th0.accent2, shape: rp.accent2 || th0.shape } : th0;
  const beats = tl.lines;
  const starts = [];
  function render(t) {
    let bi = 0;
    for (let i = 0; i < beats.length; i++) if (t >= beats[i].start) bi = i;
    const b = beats[bi];
    const ctx = stage.ctx;
    background(stage, th, t, bi, themeName);
    if (b) {
      const next = beats[bi + 1];
      const end = next ? next.start : tl.duration;
      const out = clamp((t - (end - 0.3)) / 0.3);
      const inK = Easing.easeOutCubic(clamp((t - b.start) / 0.3));
      stage.useCamera({ zoom: lerp(1.0, 1.035, clamp((t - b.start) / Math.max(1, end - b.start))), y: out * 60, t }, () => {
        ctx.save();
        ctx.globalAlpha = (1 - out) * (0.4 + 0.6 * inK);
        if (PROMO.has(b.visual?.type)) drawPromo(stage, th, { ...b, end }, t, tl);
        else drawBeat(stage, th, { ...b, end }, t);
        ctx.restore();
      });
    }
    const p = clamp(t / Math.max(1, tl.duration));
    ctx.fillStyle = withAlpha(th.accent, 0.9);
    ctx.fillRect(0, stage.H - 10, stage.W * p, 10);
    drawLook(stage, tl, t);
    if (!NO_CAPTIONS) {
      drawCaptions(stage, tl, t, { y: stage.H * (stage.isPortrait ? 0.86 : 0.88), size: stage.isPortrait ? 60 : 52 });
      drawTitleCard(stage, tl, t);
      drawFades(stage, t, starts, [], tl.duration);
      drawStyleCut(stage, tl, t, beats.slice(1).map((b) => b.start));
    }
  }
  return { render };
}
