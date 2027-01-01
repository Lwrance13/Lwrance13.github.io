// Hand props. Each prop's readable face points to local +Z so the director can turn it toward the holder's eyes.
import * as THREE from "three";
import { kit, hasKit } from "./kit3d.js";
import { rbox, cyl, sphere, mesh, toonMat, canvasTexture } from "./toon.js";

function fit(c, text, maxW, size, font = "Anton, 'Archivo Black', sans-serif") {
  let s = size;
  c.font = `${s}px ${font}`;
  while (c.measureText(text).width > maxW && s > 10) { s -= 2; c.font = `${s}px ${font}`; }
  return s;
}

function chatTex() {
  return canvasTexture(256, 448, (c, W, H) => {
    c.fillStyle = "#ece5dd"; c.fillRect(0, 0, W, H);
    c.fillStyle = "#1f7a68"; c.fillRect(0, 0, W, 62);
    c.fillStyle = "#ffffff"; c.beginPath(); c.arc(32, 32, 16, 0, Math.PI * 2); c.fill();
    c.fillRect(58, 22, 90, 10); c.globalAlpha = 0.6; c.fillRect(58, 38, 50, 7); c.globalAlpha = 1;
    const bubbles = [[0, 92, 150, 40], [1, 146, 120, 40], [0, 200, 170, 58], [1, 272, 140, 40], [0, 326, 110, 40]];
    for (const [me, y, w, h] of bubbles) {
      c.fillStyle = me ? "#d9fdd3" : "#ffffff";
      const x = me ? W - 14 - w : 14;
      c.beginPath(); c.roundRect(x, y, w, h, 12); c.fill();
      c.fillStyle = "#9aa5a0";
      for (let k = 0; k < Math.floor((h - 14) / 16); k++) c.fillRect(x + 12, y + 12 + k * 16, w - 30 - (k % 2) * 30, 7);
    }
    c.fillStyle = "#ffffff"; c.beginPath(); c.roundRect(10, H - 50, W - 20, 38, 19); c.fill();
  });
}

function screenTex(text) {
  let [label, value] = text.includes(":") ? text.split(/:(.+)/).map((x) => x.trim()) : ["", text];
  // "Baterai 2%" / "0%" is a battery, not a balance.
  const bat = text.match(/^\s*(?:baterai|batre|batt?ery)?\s*(\d{1,3}\s*%)\s*$/i);
  if (!label && bat) [label, value] = ["Baterai", bat[1].replace(/\s+/g, "")];
  const low = /\b(0|nol|habis|5\.?000|ribu)\b/i.test(value) || /^-/.test(value) || /^\d%$/.test(value);
  return canvasTexture(256, 448, (c, W, H) => {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#1f3c88"); g.addColorStop(1, "#0f1d44");
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = "rgba(255,255,255,0.85)"; c.font = "22px Montserrat ExtraBold, sans-serif"; c.textAlign = "center";
    c.fillText("9:41", W / 2, 34);
    c.fillStyle = "#ffffff"; c.beginPath(); c.roundRect(18, 70, W - 36, 210, 18); c.fill();
    c.fillStyle = "#5b6b8c"; c.font = "24px Montserrat ExtraBold, sans-serif"; c.fillText(label || (/rp|\d/i.test(value) ? "Saldo" : ""), W / 2, 120);
    fit(c, value || " ", W - 60, 64);
    c.fillStyle = low ? "#e0272f" : "#1f9d55"; c.fillText(value || "", W / 2, 205);
    c.fillStyle = "#c9d2e3";
    for (let i = 0; i < 3; i++) { c.beginPath(); c.roundRect(28, 310 + i * 40, W - 56, 26, 8); c.fill(); }
  });
}

function labelTex(text, bg, fg, w = 256, h = 160, size = 44) {
  return canvasTexture(w, h, (c, W, H) => {
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    c.fillStyle = fg; c.textAlign = "center"; c.textBaseline = "middle";
    fit(c, text, W - 24, size);
    c.fillText(text, W / 2, H / 2 + 2);
  });
}

function plane(w, h, map) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true }));
  return m;
}

const BUILD = {
  hp(text) {
    const g = new THREE.Group();
    g.add(mesh(rbox(0.21, 0.38, 0.035, 0.03), "#22252b"));
    // No text on the phone: a chat, the most common thing people look at (not a bank balance).
    const sc = plane(0.18, 0.33, text ? screenTex(text) : chatTex());
    sc.position.z = 0.019;
    g.add(sc);
    return g;
  },
  uang(text) {
    const g = new THREE.Group();
    const tex = labelTex(text || "100.000", "#f19bb3", "#7a1f3d", 256, 128, 40);
    for (let i = 0; i < 4; i++) {
      const b = plane(0.34, 0.17, tex);
      b.position.set((i - 1.5) * 0.04, i * 0.012, i * 0.004);
      b.rotation.z = (i - 1.5) * 0.18;
      b.material.side = THREE.DoubleSide;
      g.add(b);
    }
    return g;
  },
  amplop(text) {
    const g = new THREE.Group();
    g.add(mesh(rbox(0.38, 0.25, 0.025, 0.01), "#efe2c4"));
    const t = canvasTexture(256, 168, (c, W, H) => {
      c.fillStyle = "#efe2c4"; c.fillRect(0, 0, W, H);
      c.strokeStyle = "#b9a679"; c.lineWidth = 4; c.beginPath(); c.moveTo(0, 0); c.lineTo(W / 2, H * 0.55); c.lineTo(W, 0); c.stroke();
      if (text) { c.fillStyle = "#5a4520"; c.textAlign = "center"; fit(c, text, W - 30, 34, "Montserrat ExtraBold, sans-serif"); c.fillText(text, W / 2, H * 0.82); }
    });
    const f = plane(0.36, 0.23, t);
    f.position.z = 0.014;
    g.add(f);
    return g;
  },
  buku(text) {
    const g = new THREE.Group();
    const pages = canvasTexture(256, 160, (c, W, H) => {
      c.fillStyle = "#fbf8ef"; c.fillRect(0, 0, W, H); c.fillStyle = "#9aa3b5";
      for (let y = 30; y < H - 10; y += 18) { c.fillRect(14, y, W / 2 - 30, 4); c.fillRect(W / 2 + 14, y, W / 2 - 30, 4); }
      c.fillStyle = "#c9c2ad"; c.fillRect(W / 2 - 2, 0, 4, H);
      if (text) { c.fillStyle = "#2b2b2b"; c.textAlign = "center"; fit(c, text, W / 2 - 20, 26); c.fillText(text, W / 4, 20); }
    });
    g.add(mesh(rbox(0.46, 0.3, 0.03, 0.01), "#2e6fd1"));
    const p = plane(0.43, 0.27, pages);
    p.position.z = 0.017;
    g.add(p);
    return g;
  },
  kertas(text) {
    const g = new THREE.Group();
    const t = canvasTexture(200, 260, (c, W, H) => {
      c.fillStyle = "#ffffff"; c.fillRect(0, 0, W, H); c.fillStyle = "#c4cad6";
      for (let y = 90; y < H - 10; y += 22) c.fillRect(16, y, W - 32, 4);
      c.fillStyle = "#d1453b"; c.textAlign = "center"; fit(c, text || "", W - 20, 46); c.fillText(text || "", W / 2, 58);
    });
    const p = plane(0.26, 0.34, t);
    p.material.side = THREE.DoubleSide;
    g.add(p);
    return g;
  },
  // A wall/desk calendar: red binding, the month and a big date circled in red (propText: "MINGGU", "17 AGUSTUS").
  kalender(text) {
    const g = new THREE.Group();
    const t = canvasTexture(220, 260, (c, W, H) => {
      c.fillStyle = "#ffffff"; c.fillRect(0, 0, W, H);
      c.fillStyle = "#d1453b"; c.fillRect(0, 0, W, 58);
      c.fillStyle = "#ffffff"; c.textAlign = "center"; c.textBaseline = "middle";
      const head = /\D/.test(text || "") && !/^\d+$/.test(text) ? text : "KALENDER";
      fit(c, head.toUpperCase(), W - 24, 36); c.fillText(head.toUpperCase(), W / 2, 31);
      c.fillStyle = "#b9c0cc";
      for (let r = 0; r < 5; r++) for (let k = 0; k < 7; k++) c.fillRect(14 + k * 28.5, 76 + r * 36, 20, 20);
      c.fillStyle = "#d1453b";
      for (let r = 0; r < 5; r++) c.fillRect(14 + 6 * 28.5, 76 + r * 36, 20, 20);
      c.strokeStyle = "#d1453b"; c.lineWidth = 6; c.beginPath(); c.arc(14 + 6 * 28.5 + 10, 76 + 2 * 36 + 10, 20, 0, Math.PI * 2); c.stroke();
    });
    const p = plane(0.3, 0.36, t);
    p.material.side = THREE.DoubleSide;
    g.add(p);
    for (const x of [-0.08, 0, 0.08]) { const r = mesh(cyl(0.012, 0.012, 0.03, 6), "#555555"); r.rotation.z = Math.PI / 2; r.position.set(x, 0.18, 0.004); g.add(r); }
    return g;
  },
  es_krim() {
    const g = new THREE.Group();
    const cone = mesh(new THREE.ConeGeometry(0.07, 0.2, 12), "#d9a35c");
    cone.rotation.x = Math.PI;
    g.add(cone);
    for (const [y, col] of [[0.12, "#f5b7c8"], [0.21, "#fff1c7"]]) { const s = mesh(sphere(0.075, 12), col); s.position.y = y; g.add(s); }
    return g;
  },
  kopi() {
    const g = new THREE.Group();
    g.add(mesh(cyl(0.07, 0.06, 0.15, 14), "#f2f2f2"));
    const top = new THREE.Mesh(new THREE.CircleGeometry(0.062, 14), toonMat("#5a3820"));
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.068;
    g.add(top);
    return g;
  },
  hadiah(text) {
    const g = new THREE.Group();
    g.add(mesh(rbox(0.28, 0.24, 0.24, 0.02), "#e0272f"));
    g.add(mesh(rbox(0.05, 0.25, 0.25, 0.01), "#f2c14e", { outline: false }));
    g.add(mesh(rbox(0.29, 0.25, 0.05, 0.01), "#f2c14e", { outline: false }));
    if (text) { const l = plane(0.2, 0.08, labelTex(text, "#ffffff", "#e0272f", 256, 96, 40)); l.position.set(0, -0.06, 0.128); g.add(l); }
    return g;
  },
  tas() {
    const g = new THREE.Group();
    g.add(mesh(rbox(0.3, 0.36, 0.14, 0.05), "#3a7bd5"));
    const strap = mesh(rbox(0.04, 0.2, 0.03, 0.01), "#2a2a2a");
    strap.position.y = 0.24;
    g.add(strap);
    return g;
  },
  sapu() {
    const g = new THREE.Group();
    const stick = mesh(cyl(0.022, 0.022, 1.1, 8), "#b07a45");
    stick.position.y = -0.2;
    g.add(stick);
    const head = mesh(rbox(0.26, 0.2, 0.08, 0.03), "#d8c27a");
    head.position.y = -0.8;
    g.add(head);
    return g;
  },
  payung() {
    // Stick length follows the holder (placeProp calls setTop) so the canopy always sits just above the head.
    const g = new THREE.Group();
    const stick = mesh(cyl(0.018, 0.018, 1, 8), "#3b3b3b");
    const handle = mesh(rbox(0.045, 0.14, 0.045, 0.018), "#6b4226");
    const top = new THREE.Group();
    const canopy = mesh(cyl(0.03, 0.74, 0.3, 8), "#e0574f");
    // The underside faces away from every light; a little glow keeps it red instead of black.
    if (canopy.material.emissive) canopy.material.emissive = new THREE.Color("#e0574f").multiplyScalar(0.35);
    top.add(canopy);
    const tip = mesh(cyl(0.012, 0.012, 0.14, 6), "#3b3b3b");
    tip.position.y = 0.2;
    top.add(tip);
    g.add(stick, handle, top);
    g.userData.setTop = (h) => { stick.scale.y = h; stick.position.y = h / 2; top.position.y = h + 0.1; };
    g.userData.setTop(1);
    return g;
  },
  piala(text) {
    const g = new THREE.Group();
    g.add(mesh(cyl(0.12, 0.06, 0.18, 14), "#f2c14e"));
    const stem = mesh(cyl(0.025, 0.025, 0.1, 8), "#e0a92e"); stem.position.y = -0.13; g.add(stem);
    const base = mesh(rbox(0.16, 0.05, 0.12, 0.01), "#6b4226"); base.position.y = -0.2; g.add(base);
    if (text) { const l = plane(0.16, 0.05, labelTex(text, "#6b4226", "#f2c14e", 256, 80, 34)); l.position.set(0, -0.2, 0.062); g.add(l); }
    return g;
  },
};

export const PROP_NAMES = Object.keys(BUILD);

// How the holder's arms take each prop (overrides the action's arm pose).
export const GRIP = {
  hp: { aLx: -1.25, aRx: -1.25, aLz: 0.32, aRz: -0.32, hX: 0.24, two: true },
  uang: { aLx: -1.1, aRx: -1.25, aLz: 0.2, aRz: -0.25, hX: 0.12, two: true },
  amplop: { aLx: -1.15, aRx: -1.15, aLz: 0.3, aRz: -0.3, hX: 0.16, two: true },
  buku: { aLx: -1.1, aRx: -1.1, aLz: 0.33, aRz: -0.33, hX: 0.22, two: true },
  kertas: { aLx: -1.2, aRx: -1.2, aLz: 0.3, aRz: -0.3, hX: 0.18, two: true },
  kalender: { aLx: -1.2, aRx: -1.2, aLz: 0.3, aRz: -0.3, hX: 0.14, two: true },
  hadiah: { aLx: -1.0, aRx: -1.0, aLz: 0.38, aRz: -0.38, hX: 0.06, two: true },
  piala: { aLx: -2.4, aRx: -2.4, aLz: 0.25, aRz: -0.25, hX: -0.15, two: true },
  es_krim: { aRx: -1.55, aRz: -0.25 },
  kopi: { aRx: -1.3, aRz: -0.2 },
  tas: { aRx: 0.05, aRz: 0.12 },
  sapu: { aRx: -0.6, aRz: 0.15 },
  payung: { aRx: -1.15, aRz: -0.12 },
};

// Any small object from the scene library (player/objects.json) can be held too: food, gadgets, tools.
const LIB_PROPS = new Map();
export function gripFor(name) {
  if (GRIP[name]) return GRIP[name];
  const o = LIB_PROPS.get(name);
  return o && o.size > 0.6 ? GRIP.sapu : GRIP.kopi;
}

export function createProp(name, text = "", lib = null) {
  const b = BUILD[name];
  if (!b) {
    const o = lib && lib[name];
    if (!o || !o.model || !hasKit(o.model)) return null;
    const inner = kit(o.model, { shadow: false });
    const size = new THREE.Box3().setFromObject(inner).getSize(new THREE.Vector3());
    // Held objects: real size for long tools, at least palm size for tiny food so it reads on screen.
    const h = o.size > 0.6 ? Math.min(o.size, 1.4) : Math.max(0.18, Math.min(o.size, 0.42));
    inner.scale.multiplyScalar(h / Math.max(0.01, Math.max(size.x, size.y, size.z)));
    const g = new THREE.Group();
    g.add(inner);
    g.userData.prop = name;
    LIB_PROPS.set(name, o);
    return g;
  }
  const g = b(text);
  g.userData.prop = name;
  return g;
}
