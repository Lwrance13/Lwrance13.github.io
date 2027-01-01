// Blocky chibi character: rounded boxes, toon shading, canvas face with expressions & lip flap.
import * as THREE from "three";
import { rbox, sphere, mesh, blobShadow, canvasTexture } from "./toon.js";

const LEG_H = 0.48;
const AGE_SCALE = { anak: 0.78, remaja: 0.9, dewasa: 1, lansia: 0.95 };
export const SEAT_H = 0.47;

function shade(hex, f) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  return `#${c.getHexString()}`;
}

function motifTexture(base, motif) {
  if (!motif || motif === "polos") return null;
  const dark = shade(base, 0.72);
  const light = shade(base, 1.18);
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    if (motif === "batik") {
      g.strokeStyle = dark;
      g.lineWidth = 4;
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++) {
          const cx = x * 32 + (y % 2 ? 16 : 0) + 8, cy = y * 32 + 16;
          g.beginPath(); g.ellipse(cx, cy, 11, 8, 0, 0, Math.PI * 2); g.stroke();
          g.fillStyle = light; g.beginPath(); g.arc(cx, cy, 3, 0, Math.PI * 2); g.fill();
        }
    } else if (motif === "bunga") {
      for (let i = 0; i < 9; i++) {
        const cx = (i % 3) * 43 + 20 + (Math.floor(i / 3) % 2) * 12, cy = Math.floor(i / 3) * 43 + 20;
        g.fillStyle = light;
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          g.beginPath(); g.arc(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6, 5, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = "#f6d55c"; g.beginPath(); g.arc(cx, cy, 3.5, 0, Math.PI * 2); g.fill();
      }
    } else if (motif === "garis") {
      g.fillStyle = dark;
      for (let y = 0; y < h; y += 24) g.fillRect(0, y, w, 10);
    } else if (motif === "polkadot") {
      g.fillStyle = light;
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++) { g.beginPath(); g.arc(x * 32 + (y % 2 ? 24 : 8), y * 32 + 16, 6, 0, Math.PI * 2); g.fill(); }
    } else if (motif === "kotak") {
      g.fillStyle = dark; g.globalAlpha = 0.45;
      for (let i = 0; i < w; i += 32) { g.fillRect(i, 0, 12, h); g.fillRect(0, i, w, 12); }
      g.globalAlpha = 1;
    }
  });
}

// ---------- face ----------
const FACE = 256;
function drawFace(g, look, st) {
  g.clearRect(0, 0, FACE, FACE);
  const ex = st.expr || "normal";
  const eyeY = 120, eyeDX = 46;
  const blush = ex === "malu" ? 0.75 : 0.35;
  g.fillStyle = `rgba(240,110,110,${blush})`;
  for (const s of [-1, 1]) { g.beginPath(); g.ellipse(128 + s * 74, 162, 20, 11, 0, 0, Math.PI * 2); g.fill(); }

  // eyes
  const big = ex === "kaget" || ex === "takut" ? 1.25 : 1;
  const closedHappy = ex === "tertawa" || (ex === "malu" && !st.mouth);
  g.fillStyle = "#1b1310"; g.strokeStyle = "#1b1310"; g.lineCap = "round";
  for (const s of [-1, 1]) {
    const x = 128 + s * eyeDX;
    if (st.blink || closedHappy) {
      g.lineWidth = 7; g.beginPath();
      if (closedHappy) g.arc(x, eyeY + 6, 13, Math.PI * 1.15, Math.PI * 1.85);
      else { g.moveTo(x - 13, eyeY + 2); g.lineTo(x + 13, eyeY + 2); }
      g.stroke();
    } else {
      const ry = (ex === "sedih" ? 15 : ex === "marah" ? 14 : 19) * big;
      // st.look (-1..1) slides the pupils sideways: a glance at the other person or a suspicious side-eye.
      const lx = x + (st.look || 0) * 8;
      g.beginPath(); g.ellipse(lx, eyeY, 14 * big, ry, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#ffffff";
      g.beginPath(); g.arc(lx + 4, eyeY - ry * 0.4, 4.5 * big, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#1b1310";
      // Heavy lids (curiga, bangga): skin colour over the top of the eye and a lid line.
      const lid = ex === "curiga" ? 0.5 : ex === "bangga" ? 0.38 : 0;
      if (lid) {
        g.fillStyle = look.skin || "#e8b48a";
        g.fillRect(lx - 18 * big, eyeY - ry - 2, 36 * big, ry * 2 * lid + 2);
        g.lineWidth = 6; g.beginPath();
        g.moveTo(lx - 15, eyeY - ry + ry * 2 * lid); g.lineTo(lx + 15, eyeY - ry + ry * 2 * lid - (ex === "curiga" ? s * 3 : 0)); g.stroke();
        g.fillStyle = "#1b1310";
      }
    }
  }

  // brows
  g.lineWidth = 8; g.strokeStyle = shade(look.hairColor && look.hair !== "hijab" && look.hair !== "peci" ? look.hairColor : "#2a1a12", look.hair === "uban" || look.hair === "sanggul" ? 0.8 : 1);
  if (look.hair === "uban" || look.hair === "sanggul") g.strokeStyle = "#9b938a";
  const browY = eyeY - 38 - (ex === "kaget" ? 10 : 0);
  for (const s of [-1, 1]) {
    const x = 128 + s * eyeDX;
    let inner = 0, outer = 0;
    if (ex === "marah") { inner = 10; outer = -6; }
    else if (ex === "sedih" || ex === "takut") { inner = -9; outer = 6; }
    else if (ex === "bingung") { inner = s < 0 ? -8 : 2; outer = s < 0 ? -12 : 2; }
    else if (ex === "curiga") { inner = s < 0 ? -10 : 7; outer = s < 0 ? -14 : 1; }
    else if (ex === "bangga") { inner = -5; outer = -7; }
    g.beginPath();
    g.moveTo(x - s * 15, browY + inner);
    g.lineTo(x + s * 15, browY + outer);
    g.stroke();
  }

  // glasses
  if (look.glasses) {
    g.strokeStyle = "#3a2416"; g.lineWidth = 6;
    for (const s of [-1, 1]) { g.beginPath(); g.arc(128 + s * eyeDX, eyeY, 31, 0, Math.PI * 2); g.stroke(); }
    g.beginPath(); g.moveTo(128 - eyeDX + 31, eyeY - 4); g.quadraticCurveTo(128, eyeY - 14, 128 + eyeDX - 31, eyeY - 4); g.stroke();
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(128 + s * (eyeDX + 31), eyeY - 6); g.lineTo(128 + s * 124, eyeY - 12); g.stroke(); }
  }

  // mouth
  const my = 186;
  g.lineWidth = 6; g.strokeStyle = "#3b1410"; g.fillStyle = "#5a1d1d";
  const m = st.mouth || 0;
  if (look.mustache) {
    g.fillStyle = "#24170f";
    g.beginPath(); g.roundRect(128 - 30, my - 26, 60, 13, 6); g.fill();
    g.fillStyle = "#5a1d1d";
  }
  if (m > 0) {
    const w = [0, 13, 17, 21][m], h = [0, 7, 13, 19][m];
    const smile = ex === "senang" || ex === "tertawa";
    g.beginPath();
    if (smile) { g.moveTo(128 - w - 4, my - 4); g.quadraticCurveTo(128, my + h * 2.1, 128 + w + 4, my - 4); g.closePath(); }
    else g.ellipse(128, my, w, h, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#e07b7b";
    g.beginPath(); g.ellipse(128, my + h * 0.45, w * 0.6, h * 0.35, 0, 0, Math.PI * 2); g.fill();
  } else if (ex === "kaget") {
    g.beginPath(); g.ellipse(128, my, 10, 13, 0, 0, Math.PI * 2); g.fill();
  } else if (ex === "senang" || ex === "malu") {
    g.beginPath(); g.arc(128, my - 14, 18, Math.PI * 0.2, Math.PI * 0.8); g.stroke();
  } else if (ex === "tertawa") {
    g.beginPath(); g.moveTo(104, my - 6); g.quadraticCurveTo(128, my + 30, 152, my - 6); g.closePath(); g.fill();
  } else if (ex === "sedih" || ex === "takut") {
    g.beginPath(); g.arc(128, my + 14, 15, Math.PI * 1.2, Math.PI * 1.8); g.stroke();
  } else if (ex === "marah") {
    g.beginPath(); g.moveTo(112, my); g.lineTo(144, my - 3); g.stroke();
  } else if (ex === "curiga") {
    g.beginPath(); g.moveTo(114, my - 2); g.lineTo(142, my - 5); g.stroke();
  } else if (ex === "bangga") {
    g.beginPath(); g.moveTo(110, my - 4); g.quadraticCurveTo(130, my + 6, 148, my - 12); g.stroke();
  } else if (ex === "bingung") {
    g.beginPath(); g.moveTo(112, my); g.quadraticCurveTo(122, my - 8, 130, my); g.quadraticCurveTo(138, my + 8, 146, my - 2); g.stroke();
  } else {
    g.beginPath(); g.arc(128, my - 10, 11, Math.PI * 0.25, Math.PI * 0.75); g.stroke();
  }
  if (ex === "sedih" && st.tear) {
    g.fillStyle = "rgba(110,180,255,0.9)";
    g.beginPath(); g.ellipse(128 + eyeDX + 4, eyeY + 32, 6, 10, 0, 0, Math.PI * 2); g.fill();
  }
  if (ex === "takut" || ex === "bingung") {
    g.fillStyle = "rgba(150,205,255,0.9)";
    g.beginPath(); g.ellipse(214, 70, 8, 13, 0.3, 0, Math.PI * 2); g.fill();
  }
}

// ---------- hair ----------
function addHair(head, look, seed) {
  const hc = look.hairColor || "#1f1712";
  const add = (geo, color, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = mesh(geo, color);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    head.add(m);
    return m;
  };
  const shortHair = (c) => {
    add(rbox(1.0, 0.2, 0.88), c, 0, 0.86, -0.01);
    add(rbox(1.0, 0.5, 0.16), c, 0, 0.62, -0.38);
    add(rbox(0.94, 0.12, 0.12), c, 0, 0.8, 0.39);
  };
  switch (look.hair) {
    case "jabrik": {
      shortHair(hc);
      let s = seed;
      const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
      for (let i = 0; i < 8; i++) {
        const x = -0.34 + (i % 4) * 0.23 + (rnd() - 0.5) * 0.06;
        const z = i < 4 ? 0.12 : -0.18;
        add(rbox(0.26, 0.24, 0.3), hc, x, 0.98 + rnd() * 0.05, z, (rnd() - 0.5) * 0.5, rnd(), (rnd() - 0.5) * 0.6);
      }
      for (const x of [-0.3, 0, 0.3]) add(rbox(0.22, 0.2, 0.14), hc, x, 0.82, 0.43, -0.3, 0, x * 0.8);
      break;
    }
    case "panjang":
      shortHair(hc);
      add(rbox(1.04, 1.0, 0.18), hc, 0, 0.36, -0.4);
      for (const s of [-1, 1]) add(rbox(0.12, 0.82, 0.55), hc, s * 0.52, 0.43, -0.1);
      break;
    case "kuncir":
      shortHair(hc);
      for (const s of [-1, 1]) {
        add(rbox(0.22, 0.42, 0.22), hc, s * 0.58, 0.42, -0.2, 0, 0, s * 0.25);
        add(rbox(0.16, 0.08, 0.16), "#e85d75", s * 0.55, 0.66, -0.2);
      }
      break;
    case "sanggul":
      shortHair(hc);
      add(rbox(0.44, 0.34, 0.4), hc, 0, 0.98, -0.32);
      break;
    case "uban":
      add(rbox(1.1, 0.4, 0.98, 0.18), hc, 0, 0.84, -0.03);
      add(rbox(1.08, 0.6, 0.24, 0.1), hc, 0, 0.58, -0.38);
      for (const s of [-1, 1]) add(rbox(0.2, 0.36, 0.56, 0.09), hc, s * 0.53, 0.6, -0.08);
      if (!look.hat) for (const [x, z] of [[-0.3, 0.12], [0.05, 0.2], [0.32, 0.05], [-0.1, -0.2], [0.25, -0.25]]) {
        const puff = mesh(sphere(0.2, 10), hc);
        puff.position.set(x, 1.0, z);
        head.add(puff);
      }
      break;
    case "botak":
      for (const s of [-1, 1]) add(rbox(0.1, 0.22, 0.42), hc, s * 0.5, 0.56, -0.08);
      add(rbox(0.9, 0.2, 0.12), hc, 0, 0.52, -0.43);
      break;
    case "hijab":
      add(rbox(1.14, 1.04, 0.9, 0.3), hc, 0, 0.47, -0.08);
      add(rbox(1.0, 0.13, 0.1, 0.05), hc, 0, 0.84, 0.41);
      add(rbox(1.1, 0.3, 0.86, 0.14), hc, 0, -0.04, -0.02);
      add(rbox(1.0, 0.4, 0.72, 0.16), hc, 0, -0.2, -0.08);
      break;
    case "peci":
      shortHair("#1a1410");
      add(rbox(0.98, 0.26, 0.86, 0.05), hc, 0, 0.98, 0);
      break;
    case "topi":
      shortHair("#2a1a12");
      add(rbox(1.0, 0.28, 0.9), hc, 0, 0.95, 0);
      add(rbox(0.8, 0.05, 0.42, 0.02), hc, 0, 0.84, 0.56);
      break;
    default:
      shortHair(hc);
  }
}

export function createCharacter(look = {}, seed = 1) {
  const L = {
    skin: "#d9955c", hair: "pendek", hairColor: "#1f1712", shirt: "#3d8fb0", motif: "polos",
    pants: "#28324f", shoes: "#222222", age: "dewasa", ...look,
  };
  const scale = AGE_SCALE[L.age] || 1;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  body.scale.setScalar(scale);

  const hips = new THREE.Group();
  hips.position.y = LEG_H;
  body.add(hips);

  const legs = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(s * 0.17, 0, 0);
    const l = mesh(rbox(0.28, 0.42, 0.32), L.pants);
    l.position.y = -0.2;
    leg.add(l);
    const shoe = mesh(rbox(0.3, 0.11, 0.38), L.shoes);
    shoe.position.set(0, -0.43, 0.04);
    leg.add(shoe);
    if (L.outer !== "jas" && L.age !== "lansia") {
      // sneakers: a white sole and toe cap
      const sole = mesh(rbox(0.32, 0.045, 0.4), "#f4f4f4", { outline: false });
      sole.position.set(0, -0.467, 0.045);
      leg.add(sole);
      const toe = mesh(rbox(0.31, 0.05, 0.08), "#f4f4f4", { outline: false });
      toe.position.set(0, -0.43, 0.22);
      leg.add(toe);
    }
    hips.add(leg);
    legs.push(leg);
  }
  if (L.skirt) {
    const sk = mesh(rbox(0.74, 0.34, 0.5), L.pants);
    sk.position.y = -0.1;
    hips.add(sk);
  }

  const torso = new THREE.Group();
  hips.add(torso);
  const shirtMap = motifTexture(L.shirt, L.motif);
  const tMesh = mesh(rbox(0.7, 0.64, 0.44), shirtMap ? "#ffffff" : L.shirt, { map: shirtMap });
  tMesh.position.y = 0.32;
  torso.add(tMesh);

  const arms = [];
  const hands = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * 0.45, 0.57, 0);
    const a = mesh(rbox(0.2, 0.46, 0.22), shirtMap ? "#ffffff" : L.shirt, { map: shirtMap });
    a.position.y = -0.2;
    arm.add(a);
    const hand = mesh(rbox(0.2, 0.17, 0.22), L.skin);
    hand.position.y = -0.5;
    arm.add(hand);
    hands.push(hand);
    torso.add(arm);
    arms.push(arm);
  }

  // ---------- outfit: an outer layer over the shirt ----------
  const OUT_DEF = { hoodie: "#3b3f4a", jaket: "#4b5d3a", jaket_kulit: "#2a2624", jas: "#2c3e63", rompi: "#6b4a3a", kemeja_luar: "#b0392f" };
  const acc = new Set(Array.isArray(L.acc) ? L.acc : []);
  const front = L.outer && OUT_DEF[L.outer] ? 0.265 : 0.235;  // z of things worn on the chest
  if (L.outer && OUT_DEF[L.outer]) {
    const oc = L.outerColor || OUT_DEF[L.outer];
    const omap = L.outer === "kemeja_luar" ? motifTexture(oc, "kotak") : null;
    const ocol = omap ? "#ffffff" : oc;
    const dark = shade(oc, 0.68);
    const part = (parent, geo, color, x, y, z, rz = 0, opts = {}) => {
      const m = mesh(geo, color, opts);
      m.position.set(x, y, z);
      m.rotation.z = rz;
      parent.add(m);
      return m;
    };
    part(torso, rbox(0.76, 0.66, 0.5), ocol, 0, 0.32, 0, 0, { map: omap });
    if (L.outer !== "rompi") for (const arm of arms) part(arm, rbox(0.24, 0.44, 0.26), ocol, 0, -0.19, 0, 0, { map: omap });
    if (L.outer === "hoodie") {
      part(torso, rbox(0.66, 0.3, 0.3), oc, 0, 0.66, -0.22);
      part(torso, rbox(0.46, 0.18, 0.04), dark, 0, 0.14, 0.255);
      for (const sx of [-0.08, 0.08]) part(torso, rbox(0.03, 0.2, 0.02), "#f2f2f2", sx, 0.5, 0.26, 0, { outline: false });
    } else {
      // open front: the shirt shows between the two panels
      part(torso, rbox(0.2, 0.62, 0.04), shirtMap ? "#ffffff" : L.shirt, 0, 0.32, 0.245, 0, { map: shirtMap });
      if (L.outer === "jas") for (const sx of [-1, 1]) part(torso, rbox(0.09, 0.32, 0.03), dark, sx * 0.12, 0.47, 0.262, sx * 0.35);
      if (L.outer === "jaket" || L.outer === "jaket_kulit") {
        part(torso, rbox(0.62, 0.09, 0.5), dark, 0, 0.66, 0);
        part(torso, rbox(0.78, 0.08, 0.52), dark, 0, 0.03, 0);
        for (const sx of [-0.11, 0.11]) part(torso, rbox(0.02, 0.6, 0.02), "#c8c8c8", sx, 0.32, 0.262, 0, { outline: false });
        for (const arm of arms) part(arm, rbox(0.25, 0.06, 0.27), dark, 0, -0.4, 0);
      }
      if (L.outer === "kemeja_luar") for (const sx of [-1, 1]) part(torso, rbox(0.12, 0.08, 0.2), ocol, sx * 0.16, 0.64, 0.18, sx * 0.3, { map: omap });
    }
  }
  const wear = (parent, geo, color, x, y, z, rz = 0, outline = true) => {
    const m = mesh(geo, color, { outline });
    m.position.set(x, y, z);
    m.rotation.z = rz;
    parent.add(m);
    return m;
  };
  if (acc.has("dasi")) { wear(torso, rbox(0.1, 0.08, 0.03), "#b3262e", 0, 0.58, front); wear(torso, rbox(0.09, 0.34, 0.03), "#c0392b", 0, 0.37, front); }
  if (acc.has("kalung")) {
    for (const sx of [-1, 1]) wear(torso, rbox(0.2, 0.025, 0.02), "#e3b341", sx * 0.08, 0.56, front + 0.01, sx * -0.5, false);
    wear(torso, rbox(0.07, 0.09, 0.03), "#e3b341", 0, 0.5, front + 0.01, 0, false);
  }
  if (acc.has("ransel")) {
    const bc = L.bagColor || "#d35400";
    wear(torso, rbox(0.56, 0.58, 0.24), bc, 0, 0.32, -0.36);
    wear(torso, rbox(0.4, 0.22, 0.07), shade(bc, 0.8), 0, 0.17, -0.5);
    for (const sx of [-0.2, 0.2]) wear(torso, rbox(0.07, 0.62, 0.04), shade(bc, 0.7), sx, 0.33, front - 0.01, 0, false);
  }
  if (acc.has("jam")) { wear(arms[0], rbox(0.23, 0.07, 0.25), "#222222", 0, -0.39, 0); wear(arms[0], rbox(0.08, 0.05, 0.02), "#9fd3f2", 0, -0.39, 0.13, 0, false); }

  const head = new THREE.Group();
  head.position.y = 0.62;
  torso.add(head);
  const hScale = L.age === "anak" ? 1.08 : 1;
  head.scale.setScalar(hScale);
  const hm = mesh(rbox(0.96, 0.86, 0.84, 0.16), L.skin);
  hm.position.y = 0.45;
  head.add(hm);
  if (L.hair !== "hijab") for (const s of [-1, 1]) {
    const ear = mesh(rbox(0.1, 0.2, 0.16), L.skin);
    ear.position.set(s * 0.5, 0.43, 0.02);
    head.add(ear);
  }
  addHair(head, L, seed);
  // hats and head accessories (not over a hijab, peci or the old "topi" hair)
  const hatOk = !["hijab", "peci", "topi"].includes(L.hair);
  const hc = L.hatColor || "#1f1f1f";
  let top = 0.98;
  if (hatOk && L.hat === "cap" || hatOk && L.hat === "cap_balik") {
    wear(head, rbox(1.02, 0.3, 0.92), hc, 0, 0.98, 0);
    const back = L.hat === "cap_balik";
    const brim = wear(head, rbox(0.8, 0.05, 0.44), hc, 0, back ? 0.9 : 0.86, back ? -0.6 : 0.58);
    brim.rotation.x = back ? -0.12 : 0.08;
    if (!back) wear(head, rbox(0.22, 0.14, 0.02), "#f4f4f4", 0, 1.0, 0.465, 0, false);
    top = 1.14;
  } else if (hatOk && L.hat === "beanie") {
    wear(head, rbox(1.06, 0.4, 0.96, 0.16), hc, 0, 0.95, 0);
    wear(head, rbox(1.09, 0.14, 0.99), shade(hc, 0.75), 0, 0.79, 0);
    const pom = mesh(sphere(0.12, 10), shade(hc, 1.25)); pom.position.set(0, 1.2, 0); head.add(pom);
    top = 1.16;
  } else if (hatOk && L.hat === "bucket") {
    wear(head, rbox(0.92, 0.32, 0.86), hc, 0, 1.0, 0);
    wear(head, rbox(1.3, 0.05, 1.2), hc, 0, 0.85, 0);
    top = 1.17;
  }
  if (acc.has("kacamata_hitam")) {
    for (const sx of [-1, 1]) wear(head, rbox(0.3, 0.16, 0.05), "#111111", sx * 0.2, 0.52, 0.45, 0, false);
    wear(head, rbox(0.14, 0.035, 0.03), "#111111", 0, 0.56, 0.45, 0, false);
    for (const sx of [-1, 1]) { const arm = wear(head, rbox(0.03, 0.035, 0.42), "#111111", sx * 0.49, 0.55, 0.22, 0, false); arm.rotation.y = 0; }
  }
  if (acc.has("headphone")) {
    const pc = L.phoneColor || "#e84a5f";
    wear(head, rbox(0.9, 0.08, 0.14), "#222222", 0, top + 0.02, 0);
    for (const sx of [-1, 1]) { wear(head, rbox(0.08, 0.5, 0.14), "#222222", sx * 0.55, top - 0.24, 0); wear(head, rbox(0.16, 0.3, 0.3), pc, sx * 0.56, 0.48, 0); }
  }

  const faceCanvas = document.createElement("canvas");
  faceCanvas.width = faceCanvas.height = FACE;
  const faceCache = new Map();
  const faceMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), faceMat);
  face.position.set(0, 0.45, 0.424);
  face.renderOrder = 2;
  head.add(face);

  const shadow = blobShadow(1.1, 0.8);
  root.add(shadow);

  let faceKey = "";
  function setFace(st) {
    const glance = Math.round((st.look || 0) * 4) / 4;
    st = { ...st, look: glance };
    const key = `${st.expr || "normal"}|${st.mouth || 0}|${st.blink ? 1 : 0}|${st.tear ? 1 : 0}|${glance}`;
    if (key === faceKey) return;
    faceKey = key;
    let tex = faceCache.get(key);
    if (!tex) {
      const c = document.createElement("canvas");
      c.width = c.height = FACE;
      drawFace(c.getContext("2d"), L, st);
      tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      faceCache.set(key, tex);
    }
    faceMat.map = tex;
    faceMat.needsUpdate = true;
  }
  setFace({});

  // p.drop lowers the hips (m), p.legFwd adds leg pitch, p.sq squashes (<1) or stretches (>1) the body.
  function setPose(p, seated = false) {
    const drop = p.drop || 0;
    hips.position.y = (seated ? SEAT_H / scale : LEG_H + (p.bY || 0)) - drop / scale;
    const legBase = seated ? -1.45 : p.legFwd || 0;
    legs[0].rotation.x = legBase + (p.lLx || 0);
    legs[1].rotation.x = legBase + (p.lRx || 0);
    arms[0].rotation.set(p.aLx || 0, 0, p.aLz ?? -0.08);
    arms[1].rotation.set(p.aRx || 0, 0, p.aRz ?? 0.08);
    torso.rotation.set(p.tX || 0, 0, p.tZ || 0);
    head.rotation.set(p.hX || 0, p.hY || 0, p.hZ || 0);
    if (seated && p.bY) hips.position.y += p.bY * 0.5;
    const sq = p.sq || 1;
    body.scale.set(scale / Math.sqrt(sq), scale * sq, scale / Math.sqrt(sq));
  }

  const headTop = (LEG_H + 0.62 + 0.9 * hScale) * scale;
  const headCenter = (LEG_H + 0.62 + 0.45 * hScale) * scale;
  return {
    root, look: L, scale, setPose, setFace, headTop, headCenter, hands, head,
    seatedHeadCenter: headCenter - LEG_H * scale + SEAT_H,
    width: 1.0 * scale,
  };
}
