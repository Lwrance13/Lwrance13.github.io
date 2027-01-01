// Lightweight procedural locations. Floor y=0, back wall at z≈-2.7, camera looks from +z.
import * as THREE from "three";
import { rbox, cyl, sphere, mesh, toonMat, blobShadow, canvasTexture, QUALITY } from "./toon.js";
import { SEAT_H } from "./chars3d.js";
import { place, kit, PALETTES } from "./kit3d.js";

function shadowAt(g, [w, d, op = 0.32], [x, y, z]) {
  const s = blobShadow(w, d, op);
  s.position.set(x, y, z);
  g.add(s);
}

function box(g, w, h, d, color, x, y, z, { ry = 0, rx = 0, rz = 0, outline = true, r = null, map = null } = {}) {
  const m = mesh(rbox(w, h, d, r ?? Math.min(0.04, Math.min(w, h, d) * 0.25)), color, { outline, map });
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  g.add(m);
  return m;
}

function flat(g, w, h, color, map, x, y, z, rx = 0, ry = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), toonMat(map ? "#ffffff" : color, map));
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, 0);
  g.add(m);
  return m;
}

function tileTex(base, line, size = 1.1, w = 16, d = 12, lineW = 5) {
  return canvasTexture(128, 128, (c, W, H) => {
    c.fillStyle = base; c.fillRect(0, 0, W, H);
    c.fillStyle = line; c.fillRect(0, 0, W, lineW); c.fillRect(0, 0, lineW, H);
  }, { repeat: [w / size, d / size] });
}

function plankTex(base, w = 16, d = 12) {
  return canvasTexture(256, 64, (c, W, H) => {
    c.fillStyle = base; c.fillRect(0, 0, W, H);
    c.fillStyle = "rgba(60,30,10,0.35)";
    c.fillRect(0, 0, W, 3); c.fillRect(0, 31, W, 3);
    c.fillRect(90, 0, 3, 32); c.fillRect(200, 32, 3, 32);
  }, { repeat: [w / 2.4, d / 0.6] });
}

function wallTex(lower, upper, band, bandY = 0.56) {
  return canvasTexture(16, 256, (c, W, H) => {
    c.fillStyle = upper; c.fillRect(0, 0, W, H);
    c.fillStyle = lower; c.fillRect(0, H * bandY, W, H * (1 - bandY));
    if (band) { c.fillStyle = band; c.fillRect(0, H * bandY - 14, W, 16); c.fillStyle = "rgba(0,0,0,0.25)"; c.fillRect(0, H * bandY + 2, W, 3); }
  });
}

function room(g, { lower, upper, band, floor }) {
  flat(g, 16, 12, null, floor, 0, 0, 2.3, -Math.PI / 2);
  const wt = wallTex(lower, upper, band);
  flat(g, 16, 5.5, null, wt, 0, 2.75, -2.75);
  for (const s of [-1, 1]) flat(g, 8, 5.5, null, wt, s * 6, 2.75, 1.2, 0, -s * Math.PI / 2);
}

function plant(g, x, z, s = 1) {
  box(g, 0.48 * s, 0.46 * s, 0.48 * s, "#c8643a", x, 0.23 * s, z, { r: 0.06 });
  const f = mesh(sphere(0.45 * s, 12), "#5e9e4a");
  f.position.set(x, 0.85 * s, z);
  g.add(f);
  const f2 = mesh(sphere(0.3 * s, 10), "#6fb257");
  f2.position.set(x + 0.18 * s, 1.15 * s, z + 0.08);
  g.add(f2);
  shadowAt(g, [0.9 * s, 0.7 * s], [x, 0.006, z]);
}

function chair(g, x, z, ry, color = "#8a5230") {
  const c = new THREE.Group();
  box(c, 0.62, 0.08, 0.56, color, 0, SEAT_H - 0.04, 0);
  box(c, 0.62, 0.75, 0.08, color, 0, SEAT_H + 0.36, -0.3);
  for (const [lx, lz] of [[-0.26, -0.24], [0.26, -0.24], [-0.26, 0.22], [0.26, 0.22]]) box(c, 0.07, SEAT_H - 0.08, 0.07, color, lx, (SEAT_H - 0.08) / 2, lz, { outline: false });
  c.position.set(x, 0, z);
  c.rotation.y = ry;
  g.add(c);
}

// An Indonesian bus shelter over the cast: posts and a glass panel only at the back (nothing between the camera and
// the faces), a blue roof reaching forward over the bench, and a HALTE sign.
function busStop(g) {
  const h = new THREE.Group();
  const post = "#4a4f57", roofC = "#2f68b3";
  for (const x of [-1.7, 1.7]) box(h, 0.1, 2.85, 0.1, post, x, 1.425, -1.3);
  box(h, 3.3, 1.45, 0.05, "#a9c6d8", 0, 1.15, -1.3, { outline: false });
  box(h, 3.3, 0.08, 0.08, post, 0, 1.88, -1.3, { outline: false });
  box(h, 3.8, 0.12, 2.0, roofC, 0, 2.9, -0.45, { rx: -0.06 });
  const sign = canvasTexture(512, 40, (c, W, H) => {
    c.fillStyle = "#f2f5f9"; c.fillRect(0, 0, W, H);
    c.fillStyle = "#1f4f99"; c.font = "bold 30px Montserrat ExtraBold, Anton, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText("H A L T E", W / 2, H / 2 + 2);
  });
  const fascia = box(h, 3.8, 0.3, 0.06, "#ffffff", 0, 2.83, 0.56, { rx: -0.06, outline: false, map: sign });
  fascia.userData.glow = { color: "#ffffff", k: 0.45 };
  g.add(h);
  return h;
}

// A bed for someone asleep in their room: they lie on their side on it, facing the camera (bedFor + anim3d).
export const BED_TOP = 0.52;
export function bedFor(x, z) {
  const c = new THREE.Group();
  box(c, 2.6, 0.32, 1.15, "#8a5a36", 0, 0.16, 0);
  box(c, 2.5, 0.2, 1.08, "#f3efe6", 0, 0.42, 0, { outline: false });
  box(c, 0.12, 0.9, 1.15, "#8a5a36", -1.3, 0.45, 0);
  box(c, 0.62, 0.16, 0.8, "#ffffff", -0.88, BED_TOP + 0.08, -0.05, { outline: false });
  box(c, 1.25, 0.06, 1.1, "#5b8fd6", 0.55, BED_TOP + 0.01, 0, { outline: false });
  c.position.set(x, 0, z);
  return c;
}

// A park bench under a seated slot, for someone who sits down outdoors ("Aku duduk sendirian di halte").
export function benchFor(sl) {
  const c = new THREE.Group();
  const wood = "#9a6a3c", iron = "#3a3a40";
  box(c, 1.25, 0.07, 0.5, wood, 0, SEAT_H - 0.035, 0);
  box(c, 1.25, 0.3, 0.06, wood, 0, SEAT_H + 0.32, -0.27);
  for (const lx of [-0.52, 0.52]) {
    box(c, 0.07, SEAT_H - 0.07, 0.44, iron, lx, (SEAT_H - 0.07) / 2, 0, { outline: false });
    box(c, 0.06, 0.5, 0.06, iron, lx, SEAT_H + 0.2, -0.27, { outline: false });
  }
  c.position.set(sl.x, 0, sl.z);
  c.rotation.y = sl.rot || 0;
  return c;
}

// Marks a mesh that lights up at night (lit windows, shop signs).
function glow(m, color = "#ffd58a", k = 0.9) {
  m.userData.glow = { color, k };
  return m;
}

function windowFrame(g, x, y, z, w = 1.3, h = 1.1, sky = "#a9dcf2") {
  box(g, w + 0.16, h + 0.16, 0.08, "#7a4a2a", x, y, z);
  glow(box(g, w, h, 0.06, sky, x, y, z + 0.03, { outline: false }), (Math.round(x * 3) % 3) ? "#ffcf7a" : "#ffe6b0", (Math.round(x * 5) % 4) === 0 ? 0 : 0.85);
  box(g, 0.05, h, 0.04, "#7a4a2a", x, y, z + 0.08, { outline: false });
  box(g, w, 0.05, 0.04, "#7a4a2a", x, y, z + 0.08, { outline: false });
}

function frame(g, x, y, z, w, h, art) {
  box(g, w + 0.12, h + 0.12, 0.06, "#5a3a22", x, y, z);
  const t = canvasTexture(64, 64, (c) => {
    c.fillStyle = art[0]; c.fillRect(0, 0, 64, 64);
    c.fillStyle = art[1]; c.beginPath(); c.arc(40, 22, 10, 0, 7); c.fill();
    c.fillStyle = art[2]; c.beginPath(); c.moveTo(0, 64); c.lineTo(24, 30); c.lineTo(46, 64); c.fill();
  });
  flat(g, w, h, null, t, x, y, z + 0.035);
}

function signTex(text, bg, fg) {
  return canvasTexture(512, 128, (c, W, H) => {
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    c.fillStyle = fg; c.font = "88px Anton, 'Archivo Black', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(text, W / 2, H / 2 + 4);
  });
}

// Shophouse (ruko) facade in the toon style: rolling doors, canopy, signboard, upper windows, AC units.
const SHOP_NAMES = ["TOKO SUMBER REJEKI", "APOTEK SEHAT", "BENGKEL MOTOR", "WARUNG MAKAN", "FOTOKOPI", "CELL & PULSA", "SEMBAKO", "LAUNDRY KILAT", "BARBERSHOP", "TOKO BANGUNAN"];
const WALLS = ["#efe0c2", "#e7d2b0", "#f2e6cf", "#e9d9bd", "#f0d7b8"];
const SIGNS = [["#2e6fd1", "#ffffff"], ["#2fa36b", "#ffffff"], ["#d1453b", "#fff3c4"], ["#f2c14e", "#3b2416"], ["#8e6cc8", "#ffffff"]];
let shutterTexCache = null;
function shutterTex() {
  if (shutterTexCache) return shutterTexCache;
  shutterTexCache = canvasTexture(128, 256, (c, W, H) => {
    const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#b9bec4"); gr.addColorStop(1, "#9aa0a7");
    c.fillStyle = gr; c.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 8) { c.fillStyle = "rgba(255,255,255,0.35)"; c.fillRect(0, y, W, 2); c.fillStyle = "rgba(40,45,55,0.28)"; c.fillRect(0, y + 5, W, 2); }
    c.fillStyle = "#6d737b"; c.fillRect(0, H - 10, W, 10); c.fillRect(W / 2 - 10, H - 26, 20, 8);
  });
  return shutterTexCache;
}
function rukoRow(g, z, seed = 0, { from = -18, to = 18, w = 3.4, h1 = 2.9, h2 = 2.6 } = {}) {
  let k = seed;
  for (let x = from; x < to; x += w, k++) {
    const cx = x + w / 2, wall = WALLS[k % WALLS.length];
    box(g, w, h1 + h2, 1.2, wall, cx, (h1 + h2) / 2, z - 0.6, { outline: false });
    const open = k % 3 === 1;
    if (open) {
      box(g, w - 0.7, h1 - 0.35, 0.05, "#3a3430", cx, (h1 - 0.35) / 2, z + 0.01, { outline: false });
      for (let r = 0; r < 3; r++) box(g, w - 1.0, 0.06, 0.3, "#8b5a32", cx, 0.6 + r * 0.6, z + 0.08, { outline: false });
      for (let i = 0; i < 6; i++) box(g, 0.28, 0.32, 0.22, ["#e85d4f", "#f2c14e", "#4fa3e0", "#6cc070"][(i + k) % 4], cx - 1.0 + i * 0.4, 0.82 + (i % 3) * 0.6, z + 0.12, { outline: false });
      const ht = shutterTex().clone();
      ht.repeat.set(1, 0.2);
      ht.needsUpdate = true;
      flat(g, w - 0.7, 0.5, null, ht, cx, h1 - 0.6, z + 0.04);
    } else {
      flat(g, w - 0.7, h1 - 0.35, null, shutterTex(), cx, (h1 - 0.35) / 2, z + 0.02);
    }
    box(g, 0.32, h1 + h2, 0.3, "#d9cdb6", x + 0.16, (h1 + h2) / 2, z + 0.1, { outline: false });
    box(g, w + 0.05, 0.12, 1.3, "#c7c0b2", cx, h1 - 0.05, z + 0.62, { outline: false, rx: -0.08 });
    const [bg, fg] = SIGNS[k % SIGNS.length];
    if (k % 4 !== 3) glow(flat(g, w - 0.4, 0.55, null, signTex(SHOP_NAMES[k % SHOP_NAMES.length], bg, fg), cx, h1 + 0.42, z + 0.03), "#ffffff", 0.75);
    if (open) glow(box(g, w - 0.9, 0.08, 0.08, "#fff6d8", cx, h1 - 0.45, z + 0.2, { outline: false }), "#fff3c4", 1.2);
    windowFrame(g, cx - 0.65, h1 + 1.35, z + 0.02, 1.0, 1.1, "#9fc7dc");
    windowFrame(g, cx + 0.75, h1 + 1.35, z + 0.02, 1.0, 1.1, "#9fc7dc");
    box(g, w, 0.3, 1.3, "#d9cdb6", cx, h1 + h2 + 0.15, z - 0.55, { outline: false });
  }
}

const TREES = ["nature/tree_oak", "nature/tree_default", "nature/tree_detailed", "nature/tree_fat"];
function tree(g, x, z, s = 1) {
  const k = Math.abs(Math.round(x * 7 + z * 3)) % TREES.length;
  place(g, TREES[k], { x, z, s: 2.5 * s, ry: (x * 1.7) % 6.28 });
  shadowAt(g, [2 * s, 1.4 * s, 0.22], [x, 0.006, z]);
}

// A kit model scaled to a real height (metres), placed and added.
function fitKit(g, name, h, opts = {}) {
  const o = kit(name, opts);
  const sz = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
  o.scale.multiplyScalar(h / Math.max(0.01, sz.y));
  g.add(o);
  return o;
}

// Room between the big chibi heads (≈0.9 m wide) so nobody overlaps in a frontal two-shot.
const STAND = [
  { x: -0.78, z: -0.3, rot: 0.25 },
  { x: 0.78, z: -0.3, rot: -0.25 },
  { x: -1.9, z: 0.1, rot: 0.5 },
  { x: 1.9, z: 0.1, rot: -0.5 },
];

const BUILDERS = {
  ruang_makan(g) {
    room(g, { lower: "#f0b47a", upper: "#9d978d", band: "#c8401f", floor: tileTex("#dc8a55", "#2a1a12", 1.25) });
    box(g, 1.15, 2.25, 0.08, "#e9c89a", -1.6, 1.12, -2.7);
    box(g, 0.08, 0.08, 0.08, "#8a5a32", -1.18, 1.1, -2.64, { outline: false });
    windowFrame(g, 1.9, 1.55, -2.7);
    plant(g, -2.75, -1.6);
    plant(g, 2.75, -1.6);
    box(g, 2.4, 0.12, 1.05, "#a3622f", 0, 0.74, 0.08);
    for (const [lx, lz] of [[-1.08, -0.36], [1.08, -0.36], [-1.08, 0.52], [1.08, 0.52]]) box(g, 0.1, 0.68, 0.1, "#8b5226", lx, 0.34, lz);
    shadowAt(g, [2.8, 1.5, 0.28], [0, 0.006, 0.08]);
    const pot = mesh(sphere(0.2, 14), "#f2efe6");
    pot.scale.set(1, 0.85, 1);
    pot.position.set(-0.15, 0.97, 0.15);
    g.add(pot);
    box(g, 0.05, 0.05, 0.26, "#f2efe6", 0.1, 0.98, 0.15, { ry: 1.2, rx: 0.4, r: 0.02 });
    const lid = mesh(cyl(0.09, 0.11, 0.06), "#2e7d5b");
    lid.position.set(-0.15, 1.15, 0.15);
    g.add(lid);
    for (const [cx, col] of [[-0.6, "#2f7d4f"], [0.45, "#d0612f"]]) {
      const cup = mesh(cyl(0.075, 0.065, 0.15), col);
      cup.position.set(cx, 0.875, 0.25);
      g.add(cup);
    }
    const plate = mesh(cyl(0.24, 0.2, 0.03, 18), "#f4f4f0");
    plate.position.set(0.72, 0.815, 0.25);
    g.add(plate);
    for (const [dx, col] of [[-0.1, "#7cc25a"], [0, "#e8679a"], [0.1, "#f2a03a"]]) {
      const b = mesh(sphere(0.065, 10), col, { outline: false });
      b.position.set(0.72 + dx, 0.88, 0.25 + (dx === 0 ? -0.04 : 0.03));
      g.add(b);
    }
    const slots = [
      { x: -0.68, z: -0.72, rot: 0.15, seated: true },
      { x: 0.68, z: -0.72, rot: -0.15, seated: true },
      { x: -1.75, z: 0.25, rot: 0.95, seated: true },
      { x: 1.75, z: 0.25, rot: -0.95, seated: true },
    ];
    for (const s of slots) chair(g, s.x, s.z, s.rot);
    return { slots, light: "warm" };
  },

  ruang_tamu(g) {
    room(g, { lower: "#cfe0b6", upper: "#eae3cf", band: "#8a6a4a", floor: plankTex("#c98d58") });
    const sofa = "#c75b4f";
    box(g, 2.7, SEAT_H, 0.95, sofa, 0, SEAT_H / 2, -1.0, { r: 0.08 });
    box(g, 2.7, 0.8, 0.28, sofa, 0, SEAT_H + 0.35, -1.38, { r: 0.1 });
    for (const s of [-1, 1]) box(g, 0.28, 0.72, 0.95, sofa, s * 1.43, 0.36, -1.0, { r: 0.1 });
    shadowAt(g, [3.2, 1.4, 0.25], [0, 0.006, -1.0]);
    box(g, 1.3, 0.07, 0.62, "#8b5a32", 0, 0.38, 0.55);
    for (const [lx, lz] of [[-0.55, 0.32], [0.55, 0.32], [-0.55, 0.78], [0.55, 0.78]]) box(g, 0.07, 0.35, 0.07, "#6b4226", lx, 0.17, lz, { outline: false });
    const mug = mesh(cyl(0.07, 0.06, 0.13), "#f2f2f2");
    mug.position.set(0.3, 0.48, 0.55);
    g.add(mug);
    flat(g, 3.2, 2.0, "#d9a066", null, 0, 0.004, 0.2, -Math.PI / 2);
    frame(g, -1.1, 2.1, -2.7, 0.9, 0.65, ["#f6d7a7", "#f28c38", "#3f8f6b"]);
    frame(g, 0.4, 2.2, -2.7, 0.6, 0.8, ["#bfe3f2", "#ffffff", "#4a78b8"]);
    windowFrame(g, 2.1, 1.6, -2.7, 1.1, 1.2);
    box(g, 0.08, 1.5, 0.08, "#333333", -2.4, 0.75, -1.6, { outline: false });
    const shade = mesh(cyl(0.18, 0.3, 0.35), "#f5e3b5");
    shade.position.set(-2.4, 1.6, -1.6);
    g.add(shade);
    plant(g, 2.6, -1.5, 0.9);
    return {
      slots: [
        { x: -0.62, z: -1.05, rot: 0.08, seated: true },
        { x: 0.62, z: -1.05, rot: -0.08, seated: true },
        { x: -1.85, z: 0.45, rot: 0.7 },
        { x: 1.85, z: 0.45, rot: -0.7 },
      ],
      light: "warm",
    };
  },

  kamar(g) {
    room(g, { lower: "#c9b8e8", upper: "#ece6f7", band: "#ffffff", floor: plankTex("#b88358") });
    box(g, 1.5, 0.42, 2.3, "#7a4a2a", -2.35, 0.21, -1.4);
    box(g, 1.4, 0.16, 2.2, "#f7f7f7", -2.35, 0.5, -1.4, { r: 0.06 });
    box(g, 1.42, 0.12, 1.3, "#5d8fd6", -2.35, 0.6, -0.95, { r: 0.05 });
    box(g, 0.8, 0.16, 0.4, "#ffffff", -2.35, 0.66, -2.25, { r: 0.07 });
    box(g, 1.5, 1.0, 0.1, "#7a4a2a", -2.35, 0.55, -2.55);
    box(g, 1.3, 0.08, 0.7, "#a36a3c", 2.3, 0.78, -2.1);
    for (const s of [-1, 1]) box(g, 0.08, 0.76, 0.66, "#8b5a32", 2.3 + s * 0.6, 0.38, -2.1, { outline: false });
    box(g, 0.32, 0.06, 0.24, "#e65b4f", 2.1, 0.85, -2.0);
    box(g, 0.3, 0.06, 0.22, "#4fb2a0", 2.12, 0.91, -2.0);
    windowFrame(g, 0.3, 1.75, -2.7, 1.4, 1.1, "#ffd9a0");
    frame(g, 2.3, 1.9, -2.7, 0.7, 0.9, ["#273a5c", "#f6e27a", "#e85d75"]);
    flat(g, 2.2, 1.6, "#f0a6b8", null, 0, 0.004, 0.1, -Math.PI / 2);
    return { slots: STAND.map((s) => ({ ...s })), light: "warm" };
  },

  kelas(g) {
    room(g, { lower: "#efe3c2", upper: "#f6f0de", band: "#5b8c6a", floor: tileTex("#c9c4b8", "#8d887c", 1.0, 16, 12, 3) });
    box(g, 3.6, 1.6, 0.1, "#7a4a2a", 0, 1.85, -2.68);
    const board = canvasTexture(512, 224, (c, W, H) => {
      c.fillStyle = "#2f5d46"; c.fillRect(0, 0, W, H);
      c.strokeStyle = "rgba(255,255,255,0.85)"; c.fillStyle = "rgba(255,255,255,0.88)";
      c.font = "54px 'Archivo Black', sans-serif"; c.fillText("2 + 3 = 5", 40, 90);
      c.lineWidth = 4; c.beginPath(); c.moveTo(40, 130); c.lineTo(300, 130); c.stroke();
      c.font = "36px 'Archivo Black', sans-serif"; c.fillText("A  B  C", 330, 190);
    });
    flat(g, 3.4, 1.45, null, board, 0, 1.85, -2.62);
    box(g, 1.5, 0.75, 0.6, "#a36a3c", 2.3, 0.375, -1.6);
    for (const x of [-2.6, 2.7]) {
      box(g, 0.9, 0.06, 0.55, "#c9874e", x, 0.66, 0.9);
      for (const s of [-1, 1]) box(g, 0.06, 0.63, 0.5, "#6b6b6b", x + s * 0.4, 0.32, 0.9, { outline: false });
    }
    frame(g, -2.3, 2.1, -2.7, 0.6, 0.7, ["#f2e6c8", "#d1453b", "#3f6fb5"]);
    return { slots: STAND.map((s) => ({ ...s })), light: "day" };
  },

  teras(g) {
    flat(g, 30, 20, null, tileTex("#7cc36a", "#6db35c", 2.5, 30, 20, 6), 0, 0, 3, -Math.PI / 2);
    flat(g, 6, 3.2, null, tileTex("#d7b48a", "#9a7652", 0.8, 6, 3.2, 4), 0, 0.01, -1.2, -Math.PI / 2);
    box(g, 7.5, 3.0, 0.3, "#f3e2bd", 0, 1.5, -2.9, { outline: false });
    box(g, 8.2, 0.25, 2.4, "#b2462e", 0, 3.25, -2.2, { rx: 0.35 });
    box(g, 1.0, 2.0, 0.1, "#8a5230", 0, 1.0, -2.72);
    windowFrame(g, -2.0, 1.6, -2.72, 1.2, 1.0, "#bfe6f7");
    windowFrame(g, 2.0, 1.6, -2.72, 1.2, 1.0, "#bfe6f7");
    for (const s of [-1, 1]) box(g, 0.18, 2.9, 0.18, "#f8f2e6", s * 3.0, 1.45, -1.3);
    tree(g, 4.8, -1.5, 1.1);
    tree(g, -5.0, -2.0, 1.0);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) box(g, 0.1, 0.7, 0.08, "#f5f5f5", s * (3.6 + i * 0.45), 0.35, 1.6, { outline: false });
    plant(g, -1.0, -2.3, 0.7);
    plant(g, 1.0, -2.3, 0.7);
    return { slots: STAND.map((s) => ({ ...s })), light: "outdoor", sky: "#9ed8f5" };
  },

  warung(g) {
    flat(g, 30, 20, null, tileTex("#c9b79c", "#a8957a", 1.5, 30, 20, 4), 0, 0, 3, -Math.PI / 2);
    box(g, 6.5, 3.2, 0.3, "#3f7f8c", 0, 1.6, -3.0, { outline: false });
    for (let r = 0; r < 3; r++) {
      box(g, 3.6, 0.06, 0.4, "#8b5a32", 0, 1.1 + r * 0.55, -2.75, { outline: false });
      for (let i = 0; i < 9; i++) {
        const cols = ["#e85d4f", "#f2c14e", "#4fa3e0", "#6cc070", "#f08bb4"];
        box(g, 0.28, 0.36, 0.26, cols[(i + r * 2) % 5], -1.6 + i * 0.4, 1.32 + r * 0.55, -2.72, { outline: false, r: 0.03 });
      }
    }
    box(g, 3.4, 1.0, 0.7, "#e0a458", 0, 0.5, -1.55);
    box(g, 3.5, 0.08, 0.8, "#8b5a32", 0, 1.04, -1.55);
    for (const [x, col] of [[-1.1, "#f2c14e"], [-0.6, "#e85d4f"], [1.0, "#6cc070"]]) {
      const j = mesh(cyl(0.14, 0.14, 0.32), col);
      j.position.set(x, 1.24, -1.55);
      g.add(j);
    }
    const awn = canvasTexture(128, 16, (c) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? "#ffffff" : "#d1453b"; c.fillRect(i * 16, 0, 16, 16); } });
    box(g, 5.0, 0.12, 1.4, "#ffffff", 0, 2.75, -1.9, { rx: -0.3, map: awn });
    glow(flat(g, 2.6, 0.65, null, signTex("WARUNG", "#f2c14e", "#3b2416"), 0, 3.35, -2.82), "#ffffff", 0.75);
    glow(box(g, 4.6, 0.08, 0.08, "#fff6d8", 0, 2.45, -1.4, { outline: false }), "#fff3c4", 1.2);
    plant(g, 2.6, -1.8, 0.8);
    return {
      slots: [
        { x: -0.8, z: -0.35, rot: 0.25 },
        { x: 0.8, z: -0.35, rot: -0.25 },
        { x: 0, z: -2.25, rot: 0 },
        { x: 1.95, z: 0.2, rot: -0.55 },
      ],
      light: "outdoor",
      sky: "#a8daf2",
    };
  },

  taman(g) {
    flat(g, 30, 20, null, tileTex("#86c86f", "#79bb63", 2.5, 30, 20, 6), 0, 0, 3, -Math.PI / 2);
    flat(g, 2.4, 20, null, tileTex("#d9cbb0", "#b8a888", 0.6, 2.4, 20, 4), 0, 0.01, 3, -Math.PI / 2);
    for (const [x, z, s] of [[-3.0, -2.6, 1.2], [3.2, -2.2, 1.0], [-5.5, -1.0, 1.1], [5.6, -0.5, 1.2], [0.8, -5.5, 1.4], [-1.6, -6, 1.3]]) tree(g, x, z, s);
    box(g, 1.6, 0.08, 0.5, "#a36a3c", -2.3, SEAT_H, -0.2);
    box(g, 1.6, 0.4, 0.07, "#a36a3c", -2.3, SEAT_H + 0.3, -0.45);
    for (const s of [-1, 1]) box(g, 0.08, SEAT_H, 0.45, "#444444", -2.3 + s * 0.7, SEAT_H / 2, -0.2, { outline: false });
    box(g, 0.1, 2.6, 0.1, "#333333", 2.2, 1.3, -0.6, { outline: false });
    const lamp = mesh(sphere(0.2, 12), "#fff3c4");
    lamp.position.set(2.2, 2.7, -0.6);
    g.add(lamp);
    return { slots: STAND.map((s) => ({ ...s })), light: "outdoor", sky: "#a6dcf7" };
  },

  lapangan(g) {
    const stripes = canvasTexture(64, 256, (c, W, H) => {
      for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? "#5cae4c" : "#69bd57"; c.fillRect(0, (i * H) / 8, W, H / 8); }
    }, { repeat: [1, 4] });
    flat(g, 40, 30, null, stripes, 0, 0, 2, -Math.PI / 2);
    const white = "#f6f6f2";
    const line = (w, d, x, z) => flat(g, w, d, white, null, x, 0.012, z, -Math.PI / 2);
    line(16, 0.08, 0, -5.4); line(0.08, 2.6, -2.9, -4.1); line(0.08, 2.6, 2.9, -4.1); line(5.8, 0.08, 0, -2.8);
    const circ = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.58, 40), toonMat(white));
    circ.rotation.x = -Math.PI / 2; circ.position.set(0, 0.012, 2.2); g.add(circ);
    for (const sx of [-1.9, 1.9]) { const post = mesh(cyl(0.07, 0.07, 1.7, 10), white); post.position.set(sx, 0.85, -5.4); g.add(post); }
    const bar = mesh(cyl(0.07, 0.07, 3.94, 10), white); bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.7, -5.4); g.add(bar);
    const net = canvasTexture(64, 64, (c) => { c.strokeStyle = "rgba(255,255,255,0.85)"; c.lineWidth = 2; for (let i = 0; i <= 64; i += 8) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 64); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(64, i); c.stroke(); } }, { repeat: [6, 3] });
    const netMat = new THREE.MeshBasicMaterial({ map: net, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.7), netMat); back.position.set(0, 0.85, -6.2); g.add(back);
    for (const sx of [-1.9, 1.9]) { const side = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.7), netMat); side.rotation.y = Math.PI / 2; side.position.set(sx, 0.85, -5.8); g.add(side); }
    for (let tier = 0; tier < 4; tier++) box(g, 26, 0.5, 1.2, tier % 2 ? "#8d939c" : "#9aa1aa", 0, 0.25 + tier * 0.5, -9 - tier * 1.0, { outline: false });
    const fans = new THREE.InstancedMesh(rbox(0.36, 0.42, 0.3, 0.08), new THREE.MeshLambertMaterial(), 180);
    const cols = ["#e84a4a", "#f2c14e", "#3a7bd5", "#ffffff", "#2fa36b", "#f08bb4", "#e07a32"].map((x) => new THREE.Color(x));
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 180; i++) {
      const tier = i % 4, k = Math.floor(i / 4);
      m4.makeTranslation(-11.8 + k * 0.53 + (tier % 2) * 0.25, 0.75 + tier * 0.5, -9 - tier * 1.0);
      fans.setMatrixAt(i, m4);
      fans.setColorAt(i, cols[(i * 7 + tier) % cols.length]);
    }
    g.add(fans);
    const ads = canvasTexture(512, 64, (c, W, H) => { for (let i = 0; i < 4; i++) { c.fillStyle = ["#d1453b", "#2e6fd1", "#f2c14e", "#2fa36b"][i]; c.fillRect((i * W) / 4, 0, W / 4, H); c.fillStyle = "#fff"; c.font = "34px Anton, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(["BOLA KAMPUNG", "AYO GOL!", "PIALA RT 05", "SPORTIF"][i], (i + 0.5) * W / 4, H / 2 + 2); } });
    box(g, 20, 0.7, 0.12, "#ffffff", 0, 0.35, -7.6, { outline: false, map: ads });
    const ballTex = canvasTexture(128, 64, (c, W, H) => { c.fillStyle = "#fafafa"; c.fillRect(0, 0, W, H); c.fillStyle = "#1b1b1b"; for (const [x, y] of [[16, 16], [48, 40], [80, 14], [112, 42], [32, 52], [96, 56], [64, 8]]) { c.beginPath(); for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; c.lineTo(x + Math.cos(a) * 8, y + Math.sin(a) * 8); } c.fill(); } });
    const ball = new THREE.Mesh(sphere(0.17, 16), toonMat("#ffffff", ballTex));
    ball.position.set(-0.3, 0.17, 0.25);
    g.add(ball);
    return { slots: STAND.map((s) => ({ ...s })), light: "outdoor", sky: "#8fd0f5", props: { ball, goal: new THREE.Vector3(0, 0.6, -5.9) } };
  },

  jalan(g) {
    // Reference look: a row of ruko (shophouses with rolling doors) behind a concrete sidewalk, gutter and asphalt road.
    flat(g, 40, 5.0, null, tileTex("#cfc8bb", "#b5ad9f", 1.4, 40, 5.0, 3), 0, 0, -0.55, -Math.PI / 2);
    box(g, 40, 0.18, 0.24, "#bdb6aa", 0, 0.09, 1.98, { outline: false });
    flat(g, 40, 0.32, "#2b2e33", null, 0, 0.005, 2.26, -Math.PI / 2);
    const road = canvasTexture(256, 128, (c, W, H) => {
      c.fillStyle = "#575b61"; c.fillRect(0, 0, W, H);
      for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${i % 2 ? 255 : 0},${i % 2 ? 255 : 0},${i % 2 ? 255 : 0},0.05)`; c.fillRect((i * 37) % W, (i * 53) % H, 3, 3); }
      c.fillStyle = "#ecebe4"; for (let x = 0; x < W; x += 128) c.fillRect(x + 16, H / 2 - 3, 70, 6);
    }, { repeat: [8, 1] });
    flat(g, 40, 8, null, road, 0, 0, 6.4, -Math.PI / 2);
    rukoRow(g, -3.0, 0);
    const sky = [["city-commercial/building-a", "ruko"], ["city-commercial/building-i", "krem"], ["city-commercial/building-l", "peach"], ["city-commercial/building-c", "kuning"], ["city-commercial/building-m", "putih"], ["city-commercial/building-j", "biru"]];
    sky.forEach(([m, pal], i) => place(g, m, { x: -16 + i * 6.4, z: -13, s: 6.4, palette: pal, shadow: false }));
    for (const x of [-8.2, 8.4]) place(g, "city-roads/light-curved", { x, z: -1.7, s: 6, ry: Math.PI });
    place(g, "car/sedan", { x: -10.5, z: 7.6, ry: -Math.PI / 2, s: 1.6 }); // parked across the road, clear of the near lane and of the chase camera
    place(g, "retro-urban/detail-dumpster-closed", { x: 11.2, z: -1.9, s: 2.0 });
    for (const x of [-11.8, 5.6]) place(g, "nature/plant_bushLarge", { x, z: -1.8, s: 1.3 });
    return { slots: STAND.map((s) => ({ ...s })), light: "outdoor", sky: "#a6dcf7", lamps: [[-8.2, 3.9, -0.6], [8.4, 3.9, -0.6]] };
  },

  dapur(g) {
    const tiles = canvasTexture(64, 64, (c) => { c.fillStyle = "#eef3f6"; c.fillRect(0, 0, 64, 64); c.fillStyle = "#c7d8e2"; c.fillRect(0, 0, 64, 3); c.fillRect(0, 0, 3, 64); }, { repeat: [24, 8] });
    flat(g, 16, 12, null, tileTex("#d9c7a8", "#9a8466", 1.0), 0, 0, 2.3, -Math.PI / 2);
    flat(g, 16, 5.5, null, tiles, 0, 2.75, -2.75);
    for (const s of [-1, 1]) flat(g, 8, 5.5, "#f4efe4", null, s * 6, 2.75, 1.2, 0, -s * Math.PI / 2);
    box(g, 5.2, 0.9, 0.7, "#b57a45", 0, 0.45, -2.35);
    box(g, 5.3, 0.08, 0.76, "#e9e4dc", 0, 0.94, -2.35);
    for (let i = 0; i < 5; i++) box(g, 0.9, 0.72, 0.04, "#c58b55", -2.1 + i * 1.05, 0.45, -1.98, { outline: false });
    box(g, 1.0, 0.06, 0.6, "#2c2c2c", -1.2, 1.0, -2.35);
    const pot = mesh(cyl(0.24, 0.22, 0.3, 14), "#9aa3ab"); pot.position.set(-1.2, 1.18, -2.35); g.add(pot);
    box(g, 0.8, 0.12, 0.5, "#c9d3da", 0.9, 0.98, -2.35, { outline: false });
    for (let i = 0; i < 4; i++) box(g, 1.1, 0.8, 0.45, "#c58b55", -1.7 + i * 1.15, 2.2, -2.5);
    box(g, 1.0, 2.1, 0.8, "#f2f2f2", 3.4, 1.05, -2.2);
    box(g, 0.06, 0.5, 0.06, "#8a8a8a", 3.05, 1.5, -1.78, { outline: false });
    windowFrame(g, 1.9, 2.3, -2.7, 1.0, 0.8, "#cfeefc");
    plant(g, -3.3, -2.2, 0.6);
    return { slots: STAND.map((s) => ({ ...s })), light: "day" };
  },

  halaman_sekolah(g) {
    flat(g, 40, 30, null, tileTex("#cfc9bd", "#aaa293", 0.9, 40, 30, 4), 0, 0, 2, -Math.PI / 2);
    box(g, 14, 3.0, 1.2, "#f2e6c8", 0, 1.5, -6.0, { outline: false });
    box(g, 14.6, 0.3, 2.0, "#c0532f", 0, 3.1, -5.8);
    for (let i = 0; i < 6; i++) windowFrame(g, -5.6 + i * 2.25, 1.7, -5.38, 1.2, 0.9, "#bfe6f7");
    box(g, 1.1, 1.9, 0.08, "#7a4a2a", 0.55, 0.95, -5.36);
    glow(flat(g, 3.0, 0.6, null, signTex("SEKOLAH", "#2e6fd1", "#ffffff"), 0, 3.6, -5.2), "#ffffff", 0.6);
    box(g, 0.1, 4.6, 0.1, "#dedede", 2.6, 2.3, -2.4);
    box(g, 0.9, 0.3, 0.03, "#e0272f", 3.07, 4.4, -2.4, { outline: false });
    box(g, 0.9, 0.3, 0.03, "#ffffff", 3.07, 4.1, -2.4, { outline: false });
    box(g, 0.9, 0.2, 0.9, "#9a9a9a", 2.6, 0.1, -2.4);
    tree(g, -4.8, -3.2, 1.0);
    tree(g, 6.0, -3.6, 1.1);
    return { slots: STAND.map((s) => ({ ...s })), light: "outdoor", sky: "#9ed8f5" };
  },

  pantai(g) {
    flat(g, 40, 14, "#f2d9a0", null, 0, 0, 4, -Math.PI / 2);
    flat(g, 60, 40, "#3aa7d8", null, 0, -0.02, -22, -Math.PI / 2);
    flat(g, 40, 1.2, "#bfe9f5", null, 0, 0.004, -3.0, -Math.PI / 2);
    place(g, "nature/tree_palmTall", { x: 3.4, z: -1.8, s: 3.2 });
    place(g, "nature/tree_palmBend", { x: 5.6, z: -3.2, s: 3.0, ry: 2.2 });
    place(g, "nature/tree_palmDetailedTall", { x: -5.2, z: -2.6, s: 3.0, ry: 1 });
    for (const [x, z, m] of [[-3.8, -0.6, "nature/rock_largeA"], [6.8, -1.2, "nature/rock_largeC"], [-7.5, -1.8, "nature/rock_smallC"]]) place(g, m, { x, z, s: 1.6 });
    const umb = mesh(new THREE.ConeGeometry(1.1, 0.45, 10), "#e84a4a"); umb.position.set(-2.8, 2.1, -1.2); g.add(umb);
    box(g, 0.06, 2.0, 0.06, "#eeeeee", -2.8, 1.0, -1.2, { outline: false });
    const bb = mesh(sphere(0.22, 12), "#f2c14e"); bb.position.set(-1.9, 0.22, 0.6); g.add(bb);
    return { slots: STAND.map((s) => ({ ...s })), light: "outdoor", sky: "#9fdcf7" };
  },

  rumah_sakit(g) {
    room(g, { lower: "#cfeae4", upper: "#f4f8f7", band: "#7fbfb3", floor: tileTex("#e8ecee", "#c4cdd2", 1.0) });
    box(g, 1.1, 0.45, 2.2, "#c9d3da", -2.4, 0.42, -1.4);
    box(g, 1.0, 0.16, 2.1, "#ffffff", -2.4, 0.72, -1.4, { r: 0.06 });
    box(g, 1.02, 0.1, 1.2, "#8ec5e8", -2.4, 0.82, -1.0, { r: 0.04 });
    box(g, 0.7, 0.14, 0.4, "#ffffff", -2.4, 0.86, -2.25, { r: 0.06 });
    for (const sx of [-1, 1]) box(g, 0.05, 0.3, 1.4, "#9aa3ab", -2.4 + sx * 0.55, 0.95, -1.3, { outline: false });
    box(g, 0.05, 1.9, 0.05, "#9aa3ab", -1.6, 0.95, -2.2, { outline: false });
    box(g, 0.22, 0.32, 0.06, "#d7f0ff", -1.6, 1.85, -2.2, { outline: false });
    const mon = canvasTexture(96, 64, (c) => { c.fillStyle = "#0b2a2a"; c.fillRect(0, 0, 96, 64); c.strokeStyle = "#3dff9a"; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 34); for (let x = 0; x < 96; x += 6) c.lineTo(x, x % 24 === 12 ? 12 : 34); c.stroke(); });
    box(g, 0.6, 0.45, 0.08, "#3a3a3a", -0.9, 1.6, -2.62);
    flat(g, 0.52, 0.37, null, mon, -0.9, 1.6, -2.57);
    for (let i = 0; i < 6; i++) box(g, 0.45, 2.4, 0.06, i % 2 ? "#9fd0e6" : "#b5dcec", 1.4 + i * 0.42, 1.25, -2.2 + (i % 2) * 0.08, { outline: false });
    const cross = canvasTexture(64, 64, (c) => { c.fillStyle = "#ffffff"; c.fillRect(0, 0, 64, 64); c.fillStyle = "#e0272f"; c.fillRect(24, 8, 16, 48); c.fillRect(8, 24, 48, 16); });
    flat(g, 0.6, 0.6, null, cross, 0.2, 2.3, -2.72);
    return { slots: [{ x: -0.5, z: -0.3, rot: 0.25 }, { x: 0.7, z: -0.3, rot: -0.2 }, { x: -1.5, z: 0.25, rot: 0.6 }, { x: 1.6, z: 0.3, rot: -0.5 }], light: "day" };
  },

  // Indonesian bathroom: tiled walls, a tiled water tub (bak mandi) with a dipper, toilet, sink and mirror.
  kamar_mandi(g) {
    room(g, { lower: "#79bfd4", upper: "#e3f2f6", band: "#2f7f99", floor: tileTex("#dde8eb", "#9cb1b8", 0.55) });
    const wallTiles = canvasTexture(64, 64, (c) => { c.fillStyle = "#8fd0e2"; c.fillRect(0, 0, 64, 64); c.fillStyle = "#5fa9c0"; c.fillRect(0, 0, 64, 3); c.fillRect(0, 0, 3, 64); }, { repeat: [16, 4] });
    flat(g, 16, 1.6, null, wallTiles, 0, 0.8, -2.73);
    // bak mandi with water and a dipper
    box(g, 1.5, 0.85, 0.9, "#5fa9c0", -2.35, 0.425, -2.1, { r: 0.05 });
    flat(g, 1.3, 0.7, "#9fe3f6", null, -2.35, 0.8, -2.1, -Math.PI / 2);
    const dip = mesh(cyl(0.11, 0.09, 0.12, 12), "#f07a3a");
    dip.position.set(-1.85, 0.9, -1.8);
    g.add(dip);
    box(g, 0.04, 0.04, 0.3, "#f07a3a", -1.85, 0.93, -1.6, { outline: false });
    fitKit(g, "furniture/toilet", 0.95, { x: 2.35, z: -2.25, ry: 0 });
    fitKit(g, "furniture/bathroomSink", 1.0, { x: 0.6, z: -2.45 });
    box(g, 0.75, 0.9, 0.05, "#d9e6ea", 0.6, 1.75, -2.7);
    flat(g, 0.62, 0.76, "#bfe6f4", null, 0.6, 1.75, -2.67);
    box(g, 0.08, 0.5, 0.18, "#f2c14e", -0.7, 1.55, -2.66, { outline: false });
    box(g, 0.5, 0.04, 0.04, "#8a8a8a", -0.7, 1.82, -2.68, { outline: false });
    shadowAt(g, [1.7, 1.1, 0.25], [-2.35, 0.006, -2.1]);
    return { slots: STAND.map((s) => ({ ...s })), light: "day" };
  },

  // A cosy coffee shop: wood-panelled walls, a chalkboard menu, a glass entrance door with an OPEN sign, a bar counter
  // with an espresso machine and cups, pendant lamps, and a round table for two in the corner.
  kafe(g) {
    room(g, { lower: "#7a5236", upper: "#f1e6d2", band: "#3b2a20", floor: plankTex("#a8774e") });
    const board = canvasTexture(256, 320, (c, W, H) => {
      c.fillStyle = "#24332d"; c.fillRect(0, 0, W, H);
      c.strokeStyle = "#c9a36a"; c.lineWidth = 10; c.strokeRect(5, 5, W - 10, H - 10);
      c.fillStyle = "#fff8e8"; c.textAlign = "center"; c.font = "bold 44px Anton, sans-serif"; c.fillText("MENU", W / 2, 62);
      c.font = "26px Montserrat, sans-serif"; c.textAlign = "left";
      [["Kopi susu", "18"], ["Latte", "22"], ["Cappuccino", "22"], ["Teh manis", "10"], ["Croissant", "15"]].forEach(([a, b], i) => {
        c.fillText(a, 24, 120 + i * 40); c.textAlign = "right"; c.fillText(b + "K", W - 24, 120 + i * 40); c.textAlign = "left";
      });
    });
    box(g, 1.15, 1.45, 0.06, "#3b2a20", -2.55, 1.85, -2.7);
    flat(g, 1.05, 1.32, null, board, -2.55, 1.85, -2.66);
    // entrance door (glass) with an OPEN sign: "dari arah pintu masuk kafe"
    box(g, 1.2, 2.35, 0.1, "#3b2a20", -1.0, 1.17, -2.7);
    flat(g, 0.98, 2.12, "#bfe3ef", null, -1.0, 1.12, -2.64);
    box(g, 0.05, 0.5, 0.05, "#d9b36a", -0.62, 1.1, -2.6, { outline: false });
    const open = canvasTexture(128, 48, (c, W, H) => { c.fillStyle = "#c0392b"; c.fillRect(0, 0, W, H); c.fillStyle = "#fff"; c.font = "bold 30px Anton, sans-serif"; c.textAlign = "center"; c.fillText("BUKA", W / 2, 36); });
    flat(g, 0.42, 0.16, null, open, -1.0, 1.75, -2.62);
    const sign = canvasTexture(256, 64, (c, W, H) => { c.fillStyle = "#3b2a20"; c.fillRect(0, 0, W, H); c.fillStyle = "#f4d79b"; c.font = "bold 40px Anton, sans-serif"; c.textAlign = "center"; c.fillText("☕ KAFE", W / 2, 48); });
    flat(g, 1.6, 0.4, null, sign, 0.9, 2.6, -2.69);
    // bar counter with the espresso machine, cups and a shelf of jars
    box(g, 2.6, 1.0, 0.7, "#6b4226", 2.2, 0.5, -2.2, { r: 0.04 });
    box(g, 2.7, 0.07, 0.8, "#e8dcc6", 2.2, 1.03, -2.2);
    fitKit(g, "furniture/kitchenCoffeeMachine", 0.5, { x: 2.9, y: 1.06, z: -2.3 });
    for (const [x, col] of [[1.4, "#f2f2f2"], [1.62, "#d0612f"], [1.84, "#f2f2f2"]]) {
      const cup = mesh(cyl(0.07, 0.055, 0.12), col);
      cup.position.set(x, 1.13, -2.05);
      g.add(cup);
    }
    box(g, 2.4, 0.06, 0.3, "#5a3a22", 2.2, 1.95, -2.55);
    for (let i = 0; i < 7; i++) {
      const jar = mesh(cyl(0.09, 0.09, 0.24), ["#d9b36a", "#8a5a32", "#f2e6c8"][i % 3]);
      jar.position.set(1.2 + i * 0.32, 2.1, -2.55);
      g.add(jar);
    }
    // pendant lamps over the counter
    const lamps = [];
    for (const x of [1.4, 2.9]) {
      box(g, 0.02, 0.9, 0.02, "#222222", x, 2.95, -1.9, { outline: false });
      const shade = mesh(new THREE.ConeGeometry(0.22, 0.24, 16), "#2b2b2b");
      shade.position.set(x, 2.4, -1.9);
      g.add(shade);
      const bulb = mesh(sphere(0.07, 10), "#fff1c4", { outline: false });
      bulb.position.set(x, 2.27, -1.9);
      bulb.userData.glow = { color: "#ffd98a", k: 1.2 };
      g.add(bulb);
      lamps.push([x, 2.25, -1.9]);
    }
    // a round table for two in the corner
    box(g, 0.9, 0.06, 0.9, "#8b5a32", -2.7, 0.76, -1.3, { r: 0.2 });
    box(g, 0.1, 0.74, 0.1, "#3b2a20", -2.7, 0.37, -1.3, { outline: false });
    for (const dx of [-0.65, 0.65]) {
      box(g, 0.45, 0.06, 0.45, "#6b4226", -2.7 + dx, 0.47, -1.3);
      box(g, 0.45, 0.5, 0.06, "#6b4226", -2.7 + dx * 1.45, 0.75, -1.3, { ry: Math.PI / 2 });
    }
    const mug = mesh(cyl(0.06, 0.05, 0.1), "#f2f2f2");
    mug.position.set(-2.55, 0.84, -1.25);
    g.add(mug);
    plant(g, 3.5, -1.3, 0.8);
    shadowAt(g, [2.9, 1.1, 0.25], [2.2, 0.006, -2.2]);
    return { slots: STAND.map((s) => ({ ...s })), light: "warm", lamps };
  },

  // Big-city downtown: the street layout of "jalan" (same lanes for cars), but glass towers behind, a zebra crossing,
  // a traffic light, a lit billboard and modern street lamps.
  kota(g) {
    flat(g, 40, 5.0, null, tileTex("#c9c4bd", "#aaa49b", 1.0, 40, 5.0, 3), 0, 0, -0.55, -Math.PI / 2);
    box(g, 40, 0.18, 0.24, "#b9b3a9", 0, 0.09, 1.98, { outline: false });
    const road = canvasTexture(256, 128, (c, W, H) => {
      c.fillStyle = "#3f4348"; c.fillRect(0, 0, W, H);
      c.fillStyle = "#ecebe4"; for (let x = 0; x < W; x += 128) c.fillRect(x + 16, H / 2 - 3, 70, 6);
    }, { repeat: [8, 1] });
    flat(g, 40, 8, null, road, 0, 0, 6.4, -Math.PI / 2);
    for (let i = 0; i < 7; i++) box(g, 0.45, 0.02, 3.2, "#f2f2f2", -4.2 + i * 0.75, 0.012, 6.4, { outline: false });
    const towers = ["city-commercial/building-skyscraper-a", "city-commercial/building-skyscraper-b", "city-commercial/building-skyscraper-c",
      "city-commercial/building-skyscraper-d", "city-commercial/building-skyscraper-e"];
    towers.forEach((m, i) => fitKit(g, m, 24 + (i * 7) % 12, { x: -13 + i * 6.5, z: -9.5 - (i % 2) * 2.5 }));
    // modern glass shopfronts along the sidewalk (bank, mall, coffee chain...), towers rising right behind them
    const glassTex = canvasTexture(128, 128, (c, W, H) => {
      const gr = c.createLinearGradient(0, 0, W, H); gr.addColorStop(0, "#bfe3f2"); gr.addColorStop(0.5, "#7fb6d2"); gr.addColorStop(1, "#a9d3e8");
      c.fillStyle = gr; c.fillRect(0, 0, W, H); c.fillStyle = "rgba(255,255,255,0.35)"; c.fillRect(10, 0, 18, H); c.fillRect(70, 0, 8, H);
    });
    const floors = canvasTexture(128, 256, (c, W, H) => {
      c.fillStyle = "#2f3b46"; c.fillRect(0, 0, W, H);
      for (let y = 6; y < H; y += 32) for (let x = 6; x < W; x += 30) { c.fillStyle = (x + y) % 3 ? "#8ec3dd" : "#b8e0f0"; c.fillRect(x, y, 24, 24); }
    }, { repeat: [1, 1] });
    const names = [["BANK", "#1f4e8c"], ["MALL", "#c0392b"], ["KOPI", "#3b2a20"], ["APOTEK", "#1e8e5a"], ["BOOKS", "#8e44ad"], ["GYM", "#222222"]];
    for (let x = -18, k = 0; x < 18; x += 4, k++) {
      const cx = x + 2;
      box(g, 4, 8, 1.4, "#3a4550", cx, 4, -3.7, { outline: false });
      flat(g, 3.8, 4.6, null, floors, cx, 5.6, -2.99);
      flat(g, 3.3, 2.3, null, glassTex, cx, 1.25, -2.98);
      box(g, 0.12, 2.6, 0.12, "#c8ccd0", cx - 1.7, 1.3, -2.95, { outline: false });
      const [nm, col] = names[k % names.length];
      glow(flat(g, 3.0, 0.5, null, signTex(nm, col, "#ffffff"), cx, 2.85, -2.96), "#ffffff", 0.8);
    }
    const ad = canvasTexture(256, 128, (c, W, H) => {
      const gr = c.createLinearGradient(0, 0, W, H); gr.addColorStop(0, "#ff4d8d"); gr.addColorStop(1, "#7b5cff");
      c.fillStyle = gr; c.fillRect(0, 0, W, H); c.fillStyle = "#fff"; c.textAlign = "center";
      c.font = "bold 44px Anton, sans-serif"; c.fillText("DISKON 50%", W / 2, 64); c.font = "24px Montserrat, sans-serif"; c.fillText("hanya hari ini!", W / 2, 100);
    });
    box(g, 4.2, 2.2, 0.2, "#222222", 3.6, 5.2, -4.2);
    box(g, 0.2, 1.4, 0.2, "#444444", 3.6, 3.7, -4.2, { outline: false });
    glow(flat(g, 4.0, 2.0, null, ad, 3.6, 5.2, -4.08), "#ffffff", 0.9);
    place(g, "retro-urban/detail-light-traffic", { x: 4.6, z: 1.7, s: 2.2 });
    for (const x of [-5.5, 6.5]) place(g, "city-roads/light-square", { x, z: -1.9, s: 6, ry: Math.PI });
    for (const x of [-3.4, 2.6]) place(g, "nature/plant_bushLarge", { x, z: -2.6, s: 1.1 });
    place(g, "car/taxi", { x: -9, z: 7.8, ry: -Math.PI / 2, s: 1.6 });
    return { slots: STAND.map((s) => ({ ...s })), light: "outdoor", sky: "#9fd3f2", lamps: [[-5.5, 3.9, -1.9], [6.5, 3.9, -1.9]] };
  },

  // Traditional market: rows of stalls under striped tarps with fruit, vegetables, bread and crates.
  pasar(g) {
    flat(g, 30, 20, null, tileTex("#c2ad8c", "#a8936f", 1.6, 30, 20, 4), 0, 0, 3, -Math.PI / 2);
    const tarps = ["#e0473c", "#2e86ab", "#f2b134", "#3fa34d", "#8e6cc8"];
    const goods = ["mini-market/display-fruit", "mini-market/display-bread", "food/apple", "food/banana", "food/carrot", "food/cabbage"];
    const stall = (x, z, k) => {
      box(g, 2.2, 0.8, 0.9, "#8b5a32", x, 0.4, z);
      for (const sx of [-1, 1]) box(g, 0.08, 2.3, 0.08, "#5a3a22", x + sx * 1.05, 1.15, z - 0.4, { outline: false });
      const t = canvasTexture(64, 64, (c) => { c.fillStyle = tarps[k % 5]; c.fillRect(0, 0, 64, 64); c.fillStyle = "#ffffff"; for (let i = 0; i < 64; i += 16) c.fillRect(i, 0, 8, 64); });
      const tarp = flat(g, 2.5, 1.2, null, t, x, 2.35, z - 0.1, -1.2);
      tarp.material.side = THREE.DoubleSide;
      for (let i = 0; i < 3; i++) fitKit(g, goods[(k + i) % goods.length], 0.35, { x: x - 0.6 + i * 0.6, y: 0.8, z: z + 0.1 });
    };
    [-5, -2.5, 0, 2.5, 5].forEach((x, k) => stall(x, -3.0, k));
    stall(-4.6, -0.2, 7); stall(4.8, -0.2, 8);
    for (const [x, z] of [[-3.3, -1.6], [3.4, -1.8]]) place(g, "survival/box", { x, z, s: 1.4 });
    const sign = canvasTexture(256, 64, (c, W) => { c.fillStyle = "#c0392b"; c.fillRect(0, 0, W, 64); c.fillStyle = "#fff"; c.font = "bold 42px Anton, sans-serif"; c.textAlign = "center"; c.fillText("PASAR RAKYAT", W / 2, 48); });
    box(g, 0.15, 4.2, 0.15, "#444444", -3.5, 2.1, -4.5, { outline: false }); box(g, 0.15, 4.2, 0.15, "#444444", 3.5, 2.1, -4.5, { outline: false });
    glow(flat(g, 7.0, 1.0, null, sign, 0, 4.0, -4.45), "#ffffff", 0.7);
    rukoRow(g, -6.5, 3);
    return { slots: STAND.map((s) => ({ ...s })), light: "outdoor", sky: "#a6dcf7", lamps: [[0, 3.6, -3.2]] };
  },

  // Office: desks with monitors and office chairs, a whiteboard with a chart, a city view through big windows.
  kantor(g) {
    room(g, { lower: "#c9d3dc", upper: "#eef2f5", band: "#7f95a8", floor: tileTex("#d7d9dc", "#bfc3c8", 1.2) });
    const view = canvasTexture(256, 128, (c, W, H) => {
      c.fillStyle = "#9fd3f2"; c.fillRect(0, 0, W, H);
      for (let i = 0; i < 12; i++) { const w = 14 + (i * 7) % 18, h = 40 + (i * 37) % 70; c.fillStyle = ["#6f8fa8", "#8aa4b8", "#5d7890"][i % 3]; c.fillRect(i * 22, H - h, w, h); }
    });
    for (const x of [-1.2, 1.2]) { box(g, 2.0, 1.5, 0.08, "#4a5a68", x, 1.85, -2.7); flat(g, 1.86, 1.36, null, view, x, 1.85, -2.65); }
    const wb = canvasTexture(192, 128, (c, W, H) => {
      c.fillStyle = "#ffffff"; c.fillRect(0, 0, W, H); c.strokeStyle = "#2e86ab"; c.lineWidth = 5; c.beginPath(); c.moveTo(14, 104);
      [[50, 80], [86, 88], [122, 48], [170, 20]].forEach(([x, y]) => c.lineTo(x, y)); c.stroke();
      c.fillStyle = "#e0473c"; c.font = "bold 20px Montserrat, sans-serif"; c.fillText("TARGET Q4", 14, 26);
    });
    box(g, 1.3, 0.9, 0.05, "#9aa3ab", -3.1, 1.7, -2.68); flat(g, 1.2, 0.8, null, wb, -3.1, 1.7, -2.64);
    for (const [x, z] of [[-2.6, -1.9], [2.7, -1.9]]) {
      fitKit(g, "furniture/desk", 0.78, { x, z });
      fitKit(g, "furniture/computerScreen", 0.45, { x: x - 0.15, y: 0.78, z: z - 0.1 });
      fitKit(g, "furniture/chairDesk", 0.95, { x, z: z + 0.75, ry: Math.PI });
    }
    const cooler = mesh(cyl(0.18, 0.18, 0.4), "#9fd3f2"); cooler.position.set(3.6, 1.3, -2.3); g.add(cooler);
    box(g, 0.45, 1.1, 0.4, "#e8eaec", 3.6, 0.55, -2.3);
    plant(g, -3.8, -1.2, 0.9);
    return { slots: STAND.map((s) => ({ ...s })), light: "day" };
  },

  // Train station platform: yellow safety line, a commuter train at the platform, canopy pillars, station sign, benches.
  stasiun(g) {
    flat(g, 40, 14, null, tileTex("#d9d4ca", "#bdb6aa", 1.0, 40, 14, 3), 0, 0, 4.6, -Math.PI / 2);
    box(g, 40, 0.02, 0.3, "#f2c14e", 0, 0.011, -1.9, { outline: false });
    box(g, 40, 0.5, 0.3, "#8a8478", 0, -0.25, -2.4, { outline: false });
    flat(g, 40, 4, "#6b6358", null, 0, -0.5, -4.4, -Math.PI / 2);
    for (let x = -18; x < 18; x += 0.8) box(g, 0.18, 0.06, 2.4, "#5a4636", x, -0.46, -4.4, { outline: false });
    for (const dz of [-0.55, 0.55]) box(g, 40, 0.08, 0.08, "#9aa3ab", 0, -0.4, -4.4 + dz, { outline: false });
    ["train/train-electric-city-a", "train/train-electric-city-b", "train/train-electric-city-c"].forEach((m, i) => {
      const t = kit(m, { x: -8 + i * 8.2, y: -0.45, z: -4.4, ry: Math.PI / 2 });
      const sz = new THREE.Box3().setFromObject(t).getSize(new THREE.Vector3());
      t.scale.multiplyScalar(3.4 / Math.max(0.01, sz.y));
      g.add(t);
    });
    for (const x of [-7, -3.5, 3.5, 7]) box(g, 0.25, 3.6, 0.25, "#4a5a68", x, 1.8, -1.5, { outline: false });
    box(g, 40, 0.15, 3.4, "#d0d6dc", 0, 3.65, -0.8, { outline: false });
    const sign = canvasTexture(256, 64, (c, W) => { c.fillStyle = "#1f4e8c"; c.fillRect(0, 0, W, 64); c.fillStyle = "#fff"; c.font = "bold 40px Anton, sans-serif"; c.textAlign = "center"; c.fillText("STASIUN KOTA", W / 2, 46); });
    box(g, 3.4, 0.9, 0.08, "#1f4e8c", 0, 3.1, -1.52, { outline: false });
    glow(flat(g, 3.2, 0.8, null, sign, 0, 3.1, -1.47), "#ffffff", 0.6);
    const clock = canvasTexture(64, 64, (c) => { c.fillStyle = "#fff"; c.beginPath(); c.arc(32, 32, 30, 0, 7); c.fill(); c.strokeStyle = "#222"; c.lineWidth = 4; c.beginPath(); c.moveTo(32, 32); c.lineTo(32, 10); c.moveTo(32, 32); c.lineTo(46, 38); c.stroke(); });
    flat(g, 0.6, 0.6, null, clock, 3.5, 2.9, -1.36);
    for (const x of [-3.6, 3.8]) { box(g, 1.5, 0.08, 0.45, "#a36a3c", x, SEAT_H, -1.0); box(g, 1.5, 0.35, 0.06, "#a36a3c", x, SEAT_H + 0.25, -1.22); }
    return { slots: STAND.map((s) => ({ ...s })), light: "outdoor", sky: "#a6dcf7", lamps: [[-4, 3.4, -0.8], [4, 3.4, -0.8]] };
  },

  // Village: terraced rice fields, a wooden stilt house, coconut palms, a bamboo fence and a dirt path.
  desa(g) {
    flat(g, 30, 20, null, tileTex("#8fc46b", "#7fb55c", 2.2, 30, 20, 5), 0, 0, 3, -Math.PI / 2);
    flat(g, 2.6, 20, null, tileTex("#c9a878", "#b49364", 0.8, 2.6, 20, 3), 0, 0.01, 3, -Math.PI / 2);
    const rice = canvasTexture(128, 128, (c, W, H) => {
      c.fillStyle = "#8fd0e0"; c.fillRect(0, 0, W, H);
      c.fillStyle = "#5fb84a"; for (let y = 4; y < H; y += 12) for (let x = (y / 12) % 2 * 6; x < W; x += 12) c.fillRect(x, y, 5, 8);
    }, { repeat: [10, 3] });
    flat(g, 36, 9, null, rice, 0, 0.02, -9, -Math.PI / 2);
    for (let i = 0; i < 4; i++) box(g, 36, 0.12, 0.3, "#7a9a4a", 0, 0.06, -4.6 - i * 2.4, { outline: false });
    const house = (x, z, wall) => {
      for (const [dx, dz] of [[-1.1, -0.8], [1.1, -0.8], [-1.1, 0.8], [1.1, 0.8]]) box(g, 0.14, 0.9, 0.14, "#5a3a22", x + dx, 0.45, z + dz, { outline: false });
      box(g, 2.6, 1.6, 2.0, wall, x, 1.7, z);
      box(g, 0.6, 1.0, 0.06, "#5a3a22", x + 0.5, 1.5, z + 1.03);
      windowFrame(g, x - 0.6, 1.8, z + 1.03, 0.6, 0.5, "#ffe7b0");
      const roof = mesh(new THREE.ConeGeometry(2.1, 1.3, 4), "#8a4b2a"); roof.position.set(x, 3.15, z); roof.rotation.y = Math.PI / 4; roof.scale.set(1.2, 1, 0.9); g.add(roof);
      for (let i = 0; i < 4; i++) box(g, 0.5, 0.06, 0.2, "#8b5a32", x + 0.5, 0.2 + i * 0.22, z + 1.3 + i * 0.05, { outline: false });
    };
    house(-3.6, -3.2, "#c99a5e"); house(4.2, -4.0, "#d8b37a");
    for (const [x, z] of [[-6.2, -1.5], [1.8, -6.5], [6.8, -1.6], [-1.5, -7]]) place(g, "nature/tree_palmTall", { x, z, s: 2.6 });
    for (let x = -8; x < 8; x += 0.5) if (Math.abs(x) > 1.6) box(g, 0.07, 0.8, 0.07, "#c9b27a", x, 0.4, -1.9, { outline: false });
    for (const y of [0.35, 0.65]) for (const s of [-1, 1]) box(g, 6.4, 0.05, 0.05, "#b49a62", s * 4.8, y, -1.9, { outline: false });
    place(g, "graveyard/hay-bale", { x: 2.8, z: -1.3, s: 1.2 });
    return { slots: STAND.map((s) => ({ ...s })), light: "outdoor", sky: "#aee0f5" };
  },

  // Forest: dense trees in layers, rocks, logs, mushrooms and a dirt trail.
  hutan(g) {
    flat(g, 30, 20, null, tileTex("#6e9e4e", "#628f43", 2.0, 30, 20, 5), 0, 0, 3, -Math.PI / 2);
    flat(g, 2.0, 20, null, tileTex("#9c7a52", "#8a6a44", 0.7, 2.0, 20, 3), 0.3, 0.01, 3, -Math.PI / 2);
    const trees = ["nature/tree_pineTallA_detailed", "nature/tree_pineRoundC", "nature/tree_tall_dark", "nature/tree_oak_dark", "nature/tree_detailed_dark", "nature/tree_pineTallC_detailed"];
    let k = 0;
    for (const z of [-2.6, -4.8, -7.2, -10]) for (let x = -12; x <= 12; x += 2.4) {
      if (z > -3 && Math.abs(x) < 3) continue;
      place(g, trees[k++ % trees.length], { x: x + ((k * 37) % 10) / 10 - 0.5, z: z - ((k * 13) % 7) / 10, s: 2.4 + (k % 3) * 0.4, ry: k });
    }
    for (const [m, x, z, s] of [["nature/log_large", -2.6, -1.4, 1.6], ["nature/rock_largeB", 3.0, -1.6, 1.5], ["nature/stump_oldTall", -3.8, -0.4, 1.4],
      ["nature/mushroom_redGroup", 2.2, -0.6, 1.6], ["nature/mushroom_tanGroup", -1.8, -0.9, 1.4], ["nature/plant_bushLarge", 4.2, -0.8, 1.3]]) place(g, m, { x, z, s });
    return { slots: STAND.map((s) => ({ ...s })), light: "outdoor", sky: "#b8d8c8" };
  },

  // Library: tall bookcases along the walls, a reading table with lamps, a rug and a quiet sign.
  perpustakaan(g) {
    room(g, { lower: "#a9805a", upper: "#efe4cf", band: "#5a3a22", floor: plankTex("#9c6b44") });
    for (const x of [-3.0, -1.6, 1.6, 3.0]) fitKit(g, "furniture/bookcaseOpen", 2.2, { x, z: -2.45 });
    for (const x of [-3.0, -1.6, 1.6, 3.0]) for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++)
      box(g, 0.12, 0.3, 0.22, ["#c0392b", "#2e86ab", "#f2b134", "#3fa34d", "#8e6cc8", "#e27fa8"][(i + r + Math.round(x)) % 6], x - 0.45 + i * 0.18, 0.35 + r * 0.5, -2.4, { outline: false });
    const sign = canvasTexture(256, 64, (c, W) => { c.fillStyle = "#3b2a20"; c.fillRect(0, 0, W, 64); c.fillStyle = "#f4d79b"; c.font = "bold 34px Anton, sans-serif"; c.textAlign = "center"; c.fillText("PERPUSTAKAAN", W / 2, 44); });
    flat(g, 2.2, 0.55, null, sign, 0, 2.55, -2.68);
    const quiet = canvasTexture(128, 64, (c, W) => { c.fillStyle = "#fff"; c.fillRect(0, 0, W, 64); c.fillStyle = "#c0392b"; c.font = "bold 24px Montserrat, sans-serif"; c.textAlign = "center"; c.fillText("HARAP TENANG", W / 2, 40); });
    flat(g, 0.9, 0.45, null, quiet, 0, 1.6, -2.68);
    box(g, 2.2, 0.07, 0.9, "#8b5a32", -2.8, 0.76, -0.9);
    for (const [lx, lz] of [[-0.95, -0.35], [0.95, -0.35], [-0.95, 0.35], [0.95, 0.35]]) box(g, 0.07, 0.74, 0.07, "#5a3a22", -2.8 + lx, 0.37, -0.9 + lz, { outline: false });
    fitKit(g, "furniture/lampSquareTable", 0.45, { x: -3.4, y: 0.8, z: -0.95 });
    fitKit(g, "furniture/books", 0.2, { x: -2.4, y: 0.8, z: -0.85 });
    flat(g, 2.6, 1.8, "#7a3b3b", null, 0, 0.005, 0.3, -Math.PI / 2);
    return { slots: STAND.map((s) => ({ ...s })), light: "warm" };
  },

  studio(g) {
    flat(g, 30, 20, "#f1d3b8", null, 0, 0, 3, -Math.PI / 2);
    flat(g, 30, 10, "#f6dcc4", null, 0, 5, -3);
    return { slots: STAND.map((s) => ({ ...s })), light: "warm", sky: "#f6dcc4" };
  },
};

// Extra CC0 dressing per location, kept clear of the cast slots (|x| < 2.5, z > -1).
const DRESS = {
  teras(g) {
    place(g, "city-suburban/building-type-b", { x: -10.5, z: -5.5, s: 4.6, palette: "peach" });
    place(g, "city-suburban/building-type-n", { x: 10.5, z: -5.8, s: 4.6, palette: "kuning" });
    for (const x of [-7.4, 7.4]) place(g, "city-suburban/fence-1x3", { x, z: -2.2, s: 3.2 });
    for (const [x, m] of [[-3.6, "nature/flower_redA"], [-3.2, "nature/flower_yellowB"], [3.4, "nature/flower_purpleA"], [3.9, "nature/flower_redA"]]) place(g, m, { x, z: -2.2, s: 2.2 });
    place(g, "nature/plant_bushDetailed", { x: -4.6, z: -2.4, s: 2.6 });
  },
  taman(g) {
    for (const [x, z, m] of [[-1.6, -2.2, "nature/flower_redA"], [-1.2, -2.5, "nature/flower_yellowB"], [1.4, -2.3, "nature/flower_purpleA"], [4.2, -1.6, "nature/flower_yellowB"], [-4.4, -1.2, "nature/flower_redA"]]) place(g, m, { x, z, s: 2.2 });
    for (const [x, z] of [[-6.8, -2.6], [7.2, -2.8], [2.6, -4.0]]) place(g, "nature/plant_bushDetailed", { x, z, s: 3.0 });
    for (const [x, z] of [[-3.2, -1.4], [5.0, -1.0]]) place(g, "nature/grass_large", { x, z, s: 2.4 });
  },
  warung(g) {
    rukoRow(g, -3.0, 2, { from: -20.25, to: -3.25 });
    rukoRow(g, -3.0, 6, { from: 3.25, to: 20.25 });
    place(g, "mini-market/display-fruit", { x: -2.55, z: -1.7, s: 1.5 });
    place(g, "mini-market/freezer", { x: 2.6, z: -2.35, s: 1.6 });
  },
  halaman_sekolah(g) {
    for (const x of [-6.5, -3.0, 3.6, 6.8]) place(g, "nature/plant_bush", { x, z: -4.9, s: 2.6 });
    for (const x of [-1.6, 2.0]) place(g, "nature/flower_redA", { x, z: -5.0, s: 2.0 });
  },
  pantai(g) {
    for (const [x, z] of [[-6.2, 0.6], [7.2, 1.2]]) place(g, "nature/grass_large", { x, z, s: 2.0 });
  },
  ruang_tamu(g) {
    place(g, "furniture/bookcaseOpen", { x: -3.7, z: -2.5, s: 2.4 });
    place(g, "furniture/books", { x: -3.7, y: 1.05, z: -2.45, s: 2.0 });
  },
  kamar(g) {
    place(g, "furniture/laptop", { x: 2.25, y: 0.82, z: -2.15, s: 0.55 });
    place(g, "furniture/pottedPlant", { x: 3.55, z: -2.3, s: 2.2 });
    place(g, "furniture/bookcaseOpen", { x: -0.95, z: -2.55, s: 2.0 });
  },
  dapur(g) {
    place(g, "furniture/kitchenCoffeeMachine", { x: 2.0, y: 0.98, z: -2.4, s: 1.3 });
    place(g, "furniture/plantSmall2", { x: -2.2, y: 0.98, z: -2.4, s: 1.6 });
  },
  ruang_makan(g) {
    place(g, "furniture/pottedPlant", { x: 3.5, z: -2.2, s: 2.4 });
  },
};

const LIGHTS = {
  warm: { sky: "#fff4e6", ground: "#a07a5a", hemi: 1.55, dir: 1.6, dirColor: "#fff1dc", bg: "#9d978d" },
  day: { sky: "#ffffff", ground: "#9a9a8a", hemi: 1.6, dir: 1.5, dirColor: "#ffffff", bg: "#f6f0de" },
  outdoor: { sky: "#e8f6ff", ground: "#7aa060", hemi: 1.5, dir: 1.9, dirColor: "#fff6e0", bg: "#9ed8f5" },
};

// Background lane where vehicles, objects and extras (figuran) live, per location. Indoor rooms have none.
const BACKDROP = {
  jalan: { z: 0.2, xs: [-6, 6], walkZ: -2.2, road: true },
  lapangan: { z: -3.2, xs: [-6, 6], walkZ: -2.6 },
  taman: { z: -2.6, xs: [-6, 6], walkZ: -1.6 },
  pantai: { z: -2.2, xs: [-6, 6], walkZ: -1.8 },
  halaman_sekolah: { z: -3.6, xs: [-6, 6], walkZ: -2.9 },
  // Lanes are always behind the cast (negative z) so passers-by never block the camera.
  warung: { z: -0.9, xs: [-6, 6], walkZ: -1.05 },
  teras: { z: -2.0, xs: [-6, 6], walkZ: -2.05 },
  kota: { z: 0.2, xs: [-6, 6], walkZ: -2.2, road: true },
  pasar: { z: -1.6, xs: [-6, 6], walkZ: -1.55 },
  stasiun: { z: -1.3, xs: [-6, 6], walkZ: -1.4 },
  desa: { z: -2.4, xs: [-6, 6], walkZ: -1.2 },
  hutan: { z: -2.2, xs: [-5, 5], walkZ: -1.6 },
};
const OUTDOOR = new Set(Object.keys(BACKDROP));

const TIMES = {
  pagi: { sky: "#ffd7a6", hemiSky: "#fff0d8", ground: "#9a8a6a", hemi: 1.35, dir: 1.5, dirColor: "#ffd9a0", dirPos: [-5, 3, 4] },
  sore: { sky: "#f39a5b", hemiSky: "#ffcf9e", ground: "#7a5a4a", hemi: 1.2, dir: 1.7, dirColor: "#ff9a50", dirPos: [-6, 2.2, 3] },
  malam: { sky: "#16203a", hemiSky: "#5a6fa8", ground: "#1c1c2a", hemi: 0.75, dir: 0.45, dirColor: "#9fb2ff", dirPos: [3, 6, 4] },
};

function vehicleMotor(g, x, z, ry, color) {
  const m = new THREE.Group();
  box(m, 0.22, 0.5, 1.3, color, 0, 0.55, 0, { r: 0.08 });
  box(m, 0.26, 0.12, 0.6, "#222222", 0, 0.86, -0.15, { r: 0.05 });
  box(m, 0.5, 0.06, 0.06, "#333333", 0, 1.08, 0.55, { outline: false });
  box(m, 0.08, 0.35, 0.08, "#444444", 0, 0.9, 0.55, { outline: false });
  for (const wz of [-0.5, 0.55]) {
    const w = mesh(cyl(0.26, 0.26, 0.12, 14), "#1f1f1f");
    w.rotation.z = Math.PI / 2;
    w.position.set(0, 0.26, wz);
    m.add(w);
  }
  const lamp = mesh(sphere(0.08, 8), "#fff3c4", { outline: false });
  lamp.position.set(0, 0.95, 0.68);
  m.add(lamp);
  m.position.set(x, 0, z);
  m.rotation.y = ry;
  g.add(m);
  shadowAt(g, [0.6, 1.5, 0.3], [x, 0.006, z]);
  return m;
}

function vehicleCar(g, x, z, ry, color) {
  const m = new THREE.Group();
  box(m, 1.6, 0.6, 3.2, color, 0, 0.6, 0, { r: 0.18 });
  box(m, 1.4, 0.55, 1.7, color, 0, 1.15, -0.2, { r: 0.15 });
  box(m, 1.42, 0.38, 1.5, "#bfe6f7", 0, 1.17, -0.2, { outline: false, r: 0.1 });
  for (const [wx, wz] of [[-0.78, 1.0], [0.78, 1.0], [-0.78, -1.0], [0.78, -1.0]]) {
    const w = mesh(cyl(0.32, 0.32, 0.22, 14), "#1f1f1f");
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, 0.32, wz);
    m.add(w);
  }
  for (const sx of [-0.5, 0.5]) { const l = mesh(sphere(0.1, 8), "#fff3c4", { outline: false }); l.position.set(sx, 0.7, 1.6); m.add(l); }
  m.position.set(x, 0, z);
  m.rotation.y = ry;
  g.add(m);
  shadowAt(g, [2.0, 3.6, 0.3], [x, 0.006, z]);
  return m;
}

function vehicleHeli(g, x, z) {
  const m = new THREE.Group();
  const body = mesh(sphere(0.9, 16), "#e84a4a");
  body.scale.set(1, 0.85, 1.45);
  m.add(body);
  const glass = mesh(sphere(0.62, 14), "#bfe6f7", { outline: false });
  glass.scale.set(1, 0.8, 1);
  glass.position.set(0, 0.12, 0.75);
  m.add(glass);
  box(m, 0.22, 0.22, 2.4, "#e84a4a", 0, 0.15, -2.0, { r: 0.08 });
  box(m, 0.06, 0.6, 0.35, "#333333", 0.12, 0.35, -3.1, { outline: false });
  for (const sx of [-0.6, 0.6]) box(m, 0.07, 0.07, 2.2, "#333333", sx, -0.95, 0, { outline: false });
  box(m, 0.08, 0.35, 0.08, "#333333", 0, 0.95, 0, { outline: false });
  const rotor = new THREE.Group();
  box(rotor, 5.2, 0.04, 0.22, "#2a2a2a", 0, 0, 0, { outline: false });
  box(rotor, 0.22, 0.04, 5.2, "#2a2a2a", 0, 0, 0, { outline: false });
  rotor.position.y = 1.15;
  m.add(rotor);
  const tail = new THREE.Group();
  box(tail, 0.04, 1.0, 0.12, "#2a2a2a", 0, 0, 0, { outline: false });
  tail.position.set(0.2, 0.35, -3.1);
  m.add(tail);
  m.position.set(x, 3.2, z);
  m.rotation.y = 0.6;
  g.add(m);
  m.userData.anim = (t) => {
    rotor.rotation.y = t * 22;
    tail.rotation.x = t * 30;
    m.position.y = 3.2 + Math.sin(t * 1.3) * 0.15;
    m.rotation.z = Math.sin(t * 0.9) * 0.04;
  };
  return m;
}

function bicycle(g, x, z, ry) {
  const m = new THREE.Group();
  for (const wz of [-0.45, 0.45]) {
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 8, 20), toonMat("#222222"));
    w.rotation.y = Math.PI / 2;
    w.position.set(0, 0.32, wz);
    m.add(w);
  }
  box(m, 0.05, 0.05, 0.9, "#2e86ab", 0, 0.55, 0, { outline: false, rx: 0.15 });
  box(m, 0.05, 0.45, 0.05, "#2e86ab", 0, 0.5, -0.2, { outline: false });
  box(m, 0.2, 0.05, 0.12, "#222222", 0, 0.75, -0.22, { outline: false });
  box(m, 0.42, 0.04, 0.04, "#333333", 0, 0.85, 0.42, { outline: false });
  m.position.set(x, 0, z);
  m.rotation.y = ry;
  g.add(m);
  return m;
}

function cart(g, x, z, ry) {
  const m = new THREE.Group();
  box(m, 1.6, 0.9, 0.8, "#f2c14e", 0, 0.85, 0, { r: 0.06 });
  box(m, 1.7, 0.08, 0.9, "#8b5a32", 0, 1.32, 0);
  for (const sx of [-0.75, 0.75]) box(m, 0.06, 0.9, 0.06, "#8b5a32", sx, 1.75, 0.35, { outline: false });
  box(m, 1.8, 0.1, 1.0, "#d1453b", 0, 2.2, 0.1, { rx: -0.1 });
  const w = mesh(cyl(0.3, 0.3, 0.1, 14), "#333333");
  w.rotation.z = Math.PI / 2;
  w.position.set(0.82, 0.3, 0);
  m.add(w);
  m.position.set(x, 0, z);
  m.rotation.y = ry;
  g.add(m);
  shadowAt(g, [1.9, 1.1, 0.3], [x, 0.006, z]);
  return m;
}

function streetLamp(g, x, z) {
  box(g, 0.12, 3.6, 0.12, "#4a4a4a", x, 1.8, z, { outline: false });
  box(g, 0.7, 0.08, 0.1, "#4a4a4a", x + 0.3, 3.55, z, { outline: false });
  const b = mesh(sphere(0.16, 10), "#fff1b8", { outline: false });
  b.position.set(x + 0.6, 3.45, z);
  g.add(b);
}

// A school / house gate: brick pillars and a sliding iron gate, half open, behind the cast where it reads in a wide shot.
function gate(g, location) {
  const bd = BACKDROP[location];
  const grp = new THREE.Group();
  const z = bd ? Math.min(bd.walkZ - 0.55, -1.9) : -2.05;
  const x0 = bd ? -1.2 : 1.6;
  for (const px of [-1.35, 1.35]) {
    box(grp, 0.5, 2.5, 0.5, "#b5553a", px, 1.25, 0);
    box(grp, 0.62, 0.14, 0.62, "#e7dccb", px, 2.56, 0, { outline: false });
  }
  const iron = "#2f5d50";
  const leaf = new THREE.Group();
  for (const y of [0.25, 1.05, 1.85]) box(leaf, 2.2, 0.08, 0.06, iron, 0, y, 0, { outline: false });
  for (let i = 0; i < 11; i++) box(leaf, 0.05, 1.9, 0.05, iron, -1.05 + i * 0.21, 1.0, 0, { outline: false });
  leaf.position.set(0.55, 0, 0.12);
  grp.add(leaf);
  box(grp, 4.6, 0.1, 0.12, "#555555", 1.0, 0.04, 0.14, { outline: false });
  grp.position.set(x0, 0, z);
  // The iron leaf slides on its rail: x 0 = shut between the pillars, 2.5 = wide open (anim3d moves it on "ditutup").
  grp.userData.leaf = leaf;
  g.add(grp);
  return grp;
}

function placeObjects(g, location, objects, seed) {
  const bd = BACKDROP[location] || { z: -2.2, xs: [-4, 4], indoor: true };
  const animated = [];
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const cols = ["#d1453b", "#2e6fd1", "#f2c14e", "#2fa36b", "#f5f5f5", "#8e6cc8", "#222222"];
  const placed = {};
  for (const o of objects) {
    if (o === "motor") {
      // Parked at the edge of the set, never between the camera and the cast.
      const n = bd.indoor ? 1 : 3;
      for (let i = 0; i < n; i++) vehicleMotor(g, bd.indoor ? 2.9 : -5.9 + i * 0.8 + (rnd() - 0.5) * 0.1, bd.z - (bd.road ? 2.0 : 0.4), 1.25 + (rnd() - 0.5) * 0.2, cols[Math.floor(rnd() * cols.length)]);
    } else if (o === "mobil" && !bd.indoor) {
      if (bd.road) place(g, ["car/taxi", "car/suv", "car/hatchback-sports"][Math.floor(rnd() * 3)], { x: -5.5, z: 3.6, ry: Math.PI / 2, s: 1.6 });
      else vehicleCar(g, 3.8, bd.z - 0.6, Math.PI / 2, cols[Math.floor(rnd() * cols.length)]);
    } else if (o === "helikopter" && !bd.indoor) {
      animated.push(vehicleHeli(g, -2.6, bd.z - 2.5));
    } else if (o === "sepeda") {
      bicycle(g, bd.indoor ? -2.6 : 2.4, bd.z + (bd.road ? -1.9 : 0.4), 1.4);
    } else if (o === "gerobak") {
      cart(g, bd.indoor ? -2.6 : -3.2, bd.z + (bd.road ? -2.0 : 0.3), 0.15);
    } else if (o === "lampu" && !bd.indoor) {
      streetLamp(g, 3.1, bd.z - (bd.road ? 2.0 : 0.5));
    } else if (o === "gerbang") {
      placed.gerbang = gate(g, location);
    }
  }
  return { animated, placed };
}

const LEGACY = new Set(["motor", "helikopter", "sepeda", "gerobak", "lampu", "gerbang"]);

// Library objects (player/objects.json) chosen by the story: each kind has its own zone so nothing covers the cast.
function placeLibrary(g, location, ids, lib, seed) {
  const bd = BACKDROP[location] || null;
  const indoor = !bd;
  const animated = [];
  const backZ = indoor ? -2.2 : location === "jalan" ? -2.55 : location === "warung" ? -1.25 : Math.min(-1.9, bd.walkZ - 0.45);
  const ANIMAL = [[1.95, 0.95, -0.5], [-1.95, 1.0, 0.5], [2.9, 0.3, -0.7], [-2.9, 0.35, 0.7]];
  const BIG = indoor ? [] : location === "jalan" ? [[-5.6, 3.9], [6.8, 4.1], [-10, 3.9], [11, 4.0]]
    : [[-5.4, bd.z - 1.6], [5.6, bd.z - 1.7], [-8.6, bd.z - 2.2], [8.8, bd.z - 2.3]];
  let ai = 0, bi = 0;
  const smalls = [], mids = [];
  const placed = {};
  for (const id of ids) {
    const o = lib[id];
    if (!o || !o.model) continue;
    const obj = kit(o.model);
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    const ref = o.fit === "len" ? Math.max(size.x, size.z) : size.y;
    const f = o.size / Math.max(0.01, ref);
    obj.scale.multiplyScalar(f);
    let x = 0, z = 0, ry = 0;
    if (id === "halte" && !indoor) {
      placed[id] = busStop(g);
      continue;
    }
    if (o.kind === "big") {
      if (o.size > 9) { x = (seed % 2 ? 1 : -1) * 3; z = (bd ? bd.z : -6) - 9; ry = Math.PI / 2; }
      else if (bi < BIG.length) { [x, z] = BIG[bi++]; ry = Math.PI / 2 * (bi % 2 ? 1 : -1); }
      else continue;
    } else if (o.kind === "animal") {
      if (ai >= ANIMAL.length) continue;
      let yaw;
      [x, z, yaw] = ANIMAL[ai++];
      ry = yaw;
      const base = new THREE.Group();
      base.add(obj);
      base.position.set(x, 0, z);
      base.rotation.y = ry;
      const ph = ai * 1.7;
      base.userData.anim = (t) => {
        obj.position.y = Math.abs(Math.sin(t * 2.2 + ph)) * 0.06 * o.size;
        base.rotation.y = ry + Math.sin(t * 0.6 + ph) * 0.35;
      };
      g.add(base);
      shadowAt(g, [o.size * 0.9, o.size * 0.6, 0.25], [x, 0.006, z]);
      animated.push(base);
      placed[id] = base;
      continue;
    } else if (o.kind === "small") {
      smalls.push({ obj, o, id });
      continue;
    } else {
      // Wide or deep things (a boulder, a log pile) shrink to the back row's width and stay behind the cast.
      const fit = Math.min(1, 3.2 / Math.max(0.01, size.x * f));
      if (fit < 1) obj.scale.multiplyScalar(fit);
      mids.push({ obj, id, w: Math.max(size.x, size.z) * f * fit, d: size.z * f * fit });
      continue;
    }
    obj.position.set(x, 0, z);
    obj.rotation.y = ry;
    g.add(obj);
    placed[id] = obj;
  }
  // Mid-size objects are packed side by side behind the cast, alternating right/left from the middle by their
  // real width, so none hides another; when the back row is full they line the side walls.
  const maxX = indoor ? 5.4 : 9;
  let left = -1.1, right = 1.1, side = 0;
  mids.forEach(({ obj, id, w, d = 0 }, k) => {
    const width = Math.min(w, 3.2) + 0.35;
    const goRight = k % 2 === 0;
    let x, z = backZ, ry = 0;
    if (goRight && right + width <= maxX) { x = right + width / 2; right += width; }
    else if (!goRight && left - width >= -maxX) { x = left - width / 2; left -= width; }
    else if (right + width <= maxX) { x = right + width / 2; right += width; }
    else if (left - width >= -maxX) { x = left - width / 2; left -= width; }
    else {
      if (side >= 4) return;
      const sgn = side % 2 ? -1 : 1;
      x = sgn * (maxX - 0.4);
      z = backZ + 1.2 + Math.floor(side / 2) * (width + 0.2);
      ry = -sgn * Math.PI / 2;
      side++;
    }
    // its front face stays on the back row, never reaching into the cast's space
    if (!ry) z -= Math.max(0, d / 2 - 0.45);
    obj.position.set(x, 0, z);
    obj.rotation.y = ry || (x < 0 ? 0.18 : -0.18);
    g.add(obj);
    placed[id] = obj;
  });
  if (smalls.length) {
    // A little side table carries the small items (food, tools, gadgets).
    const tx = indoor ? 2.9 : -2.75, tz = indoor ? -1.55 : -1.15, top = 0.78;
    box(g, 1.15, 0.06, 0.62, "#a36a3c", tx, top, tz);
    for (const [lx, lz] of [[-0.5, -0.24], [0.5, -0.24], [-0.5, 0.24], [0.5, 0.24]]) box(g, 0.06, top, 0.06, "#7a4a2a", tx + lx, top / 2, tz + lz, { outline: false });
    shadowAt(g, [1.4, 0.8, 0.22], [tx, 0.006, tz]);
    smalls.slice(0, 4).forEach(({ obj, o, id }, i) => {
      placed[id] = obj;
      const n = Math.min(4, smalls.length);
      // Tiny food items are shown a little larger than life so they read on screen.
      obj.scale.multiplyScalar(Math.max(1, 0.22 / o.size));
      obj.position.set(tx - 0.38 + (n === 1 ? 0.38 : (i * 0.76) / (n - 1)), top + 0.03, tz + (i % 2 ? 0.08 : -0.08));
      obj.rotation.y = 0.4 - i * 0.25;
      g.add(obj);
    });
  }
  return { animated, placed };
}

export function buildSet(name, opts = {}) {
  const g = new THREE.Group();
  const builder = BUILDERS[name] || BUILDERS.studio;
  const info = builder(g);
  if (DRESS[name]) DRESS[name](g);
  const L = LIGHTS[info.light] || LIGHTS.warm;
  const T = TIMES[opts.time] || null;
  const outdoor = OUTDOOR.has(name);
  const hemi = new THREE.HemisphereLight(T ? T.hemiSky : L.sky, T ? T.ground : L.ground, T ? (outdoor ? T.hemi : Math.max(1.1, T.hemi + 0.35)) : L.hemi);
  const dir = new THREE.DirectionalLight(T ? T.dirColor : L.dirColor, T ? (outdoor ? T.dir : 0.9) : L.dir);
  dir.position.set(...(T ? T.dirPos : [2.5, 6, 5])).normalize().multiplyScalar(30);
  dir.target.position.set(0, 0, -1);
  dir.castShadow = true;
  dir.shadow.mapSize.set(QUALITY.smooth ? 2048 : 1024, QUALITY.smooth ? 2048 : 1024);
  Object.assign(dir.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 70 });
  if (QUALITY.smooth) {
    // Soft PBR shading needs a stronger key and less flat fill, so faces get a shaded side and furniture casts shadows.
    // A coloured time-of-day key (sunset orange, night blue) is boosted less and kept nearer white, or faces burn.
    hemi.intensity *= 0.7;
    dir.intensity *= T ? 1.2 : 1.6;
    if (T) dir.color.lerp(new THREE.Color("#ffffff"), 0.4);
  }
  dir.shadow.bias = -0.0006;
  dir.shadow.normalBias = 0.02;
  g.add(hemi, dir, dir.target);
  if (opts.time === "malam") {
    g.traverse((m) => {
      const gl = m.userData && m.userData.glow;
      if (!gl || !gl.k || !m.material) return;
      m.material = m.material.clone();
      m.material.emissive = new THREE.Color(gl.color);
      m.material.emissiveIntensity = gl.k;
      if (m.material.map) m.material.emissiveMap = m.material.map;
    });
    for (const [x, y, z] of info.lamps || []) {
      const pl = new THREE.PointLight("#ffc77a", 22, 11, 1.4);
      pl.position.set(x, y, z);
      const bulb = mesh(sphere(0.18, 10), "#fff1c4", { outline: false });
      bulb.material.emissive = new THREE.Color("#ffe2a0");
      bulb.position.set(x, y + 0.05, z);
      g.add(pl, bulb);
    }
    // Warm practical light near the cast so faces stay readable at night.
    const key = new THREE.PointLight("#ffd08a", outdoor ? 14 : 9, 9, 1.6);
    key.position.set(0.8, 3.2, 1.8);
    g.add(key);
    if (outdoor && !(opts.objects || []).includes("lampu")) streetLamp(g, 3.1, (BACKDROP[name] || { z: -2 }).z - 0.5);
  }
  const objs = opts.objects || [];
  const lib = opts.lib || {};
  const legacy = placeObjects(g, name, objs.filter((o) => LEGACY.has(o) || (o === "mobil" && !lib.mobil)), 7 + (opts.seed || 0));
  const animated = legacy.animated;
  const libPlaced = placeLibrary(g, name, objs.filter((o) => !LEGACY.has(o)), lib, opts.seed || 0);
  animated.push(...libPlaced.animated);
  const slots = info.slots.map((x) => ({ ...x }));
  // Fifth and sixth positions on the flanks, so up to six characters can share a scene.
  slots.push({ x: -2.7, z: 0.75, rot: 0.75 }, { x: 2.7, z: 0.75, rot: -0.75 });
  let background = info.sky || L.bg;
  if (T && (outdoor || name === "studio")) background = T.sky;
  else if (T && opts.time === "malam") background = "#3a3442";
  return { group: g, slots, background, props: info.props || null, animated, backdrop: BACKDROP[name] || null, outdoor, placed: { ...legacy.placed, ...libPlaced.placed } };
}

export const LOCATION_NAMES = Object.keys(BUILDERS);

// Every Kenney model a builder may place; preloaded once per player (≈ a few MB from the local server).
export const KIT_MANIFEST = [
  ...TREES, "nature/tree_palmTall", "nature/tree_palmBend", "nature/tree_palmDetailedTall", "nature/rock_largeA", "nature/rock_largeC", "nature/rock_smallC",
  "nature/flower_redA", "nature/flower_yellowB", "nature/flower_purpleA", "nature/plant_bush", "nature/plant_bushDetailed", "nature/grass_large",
  "city-suburban/building-type-b", "city-suburban/building-type-n", "city-suburban/building-type-f", "city-suburban/building-type-t", "city-suburban/fence-1x3",
  "mini-market/freezer", "mini-market/display-fruit", "mini-market/shelf-boxes",
  "furniture/bookcaseOpen", "furniture/pottedPlant", "furniture/laptop", "furniture/books", "furniture/plantSmall2", "furniture/kitchenCoffeeMachine",
  "retro-urban/road-asphalt-pavement", "retro-urban/road-asphalt-center", "retro-urban/wall-a-garage", "retro-urban/wall-a-door",
  "retro-urban/wall-a-window", "retro-urban/wall-a-painted", "retro-urban/detail-dumpster-closed",
  "city-commercial/building-a", "city-commercial/building-i", "city-commercial/building-l", "city-commercial/building-c", "city-commercial/building-m", "city-commercial/building-j",
  "city-commercial/building-skyscraper-a", "city-commercial/building-skyscraper-b", "city-commercial/building-skyscraper-c",
  "city-commercial/building-skyscraper-d", "city-commercial/building-skyscraper-e", "retro-urban/detail-light-traffic", "city-roads/light-square",
  "mini-market/display-bread", "food/apple", "food/banana", "food/carrot", "food/cabbage", "survival/box",
  "furniture/desk", "furniture/computerScreen", "furniture/chairDesk", "furniture/lampSquareTable",
  "train/train-electric-city-a", "train/train-electric-city-b", "train/train-electric-city-c", "nature/tree_palmTall", "graveyard/hay-bale",
  "nature/tree_pineTallA_detailed", "nature/tree_pineRoundC", "nature/tree_tall_dark", "nature/tree_oak_dark", "nature/tree_detailed_dark",
  "nature/tree_pineTallC_detailed", "nature/log_large", "nature/rock_largeB", "nature/stump_oldTall", "nature/mushroom_redGroup", "nature/mushroom_tanGroup",
  "city-roads/light-curved", "furniture/toilet", "furniture/bathroomSink", "car/sedan", "car/van", "car/taxi", "car/suv", "car/hatchback-sports", "nature/plant_bushLarge", "nature/tree_default",
];
