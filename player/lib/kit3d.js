// CC0 Kenney model kits (assets/models, see LICENSE-Kenney-CC0.txt). Everything is preloaded before the
// player reports READY so set builders can place clones synchronously and every frame stays deterministic.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { QUALITY } from "./toon.js";

const BASE = "/models/";
const cache = new Map();
const paletteCache = new Map();

// Kenney city kits share a 512px colormap of gradient swatches: 8 columns x 64px, rows at y=128/256/384.
const SWATCH = {
  white: [3, 2], gray: [0, 2], lightgray: [2, 2], darkgray: [1, 2], green: [0, 1], red: [3, 1], blue: [4, 1],
  cream: [7, 2], tan: [6, 2], salmon: [4, 2], terracotta: [2, 3], peach: [3, 3],
};
export const PALETTES = {
  krem: { white: "#f3e2bd", green: "#b2462e" },
  peach: { white: "#f6c9a8", green: "#8a3b2a" },
  kuning: { white: "#f5dc8a", green: "#3f7f8c" },
  hijau: { white: "#cfe3b8", green: "#7a4a2a" },
  biru: { white: "#c9def0", green: "#a3502e" },
  putih: { white: "#f4f1ea", green: "#c0563c" },
  ruko: { white: "#ead8b8", gray: "#8f8a80", darkgray: "#5f5a52", green: "#6b5a4a" },
};

function prep(root) {
  root.traverse((m) => {
    if (!m.isMesh) return;
    m.castShadow = true;
    m.receiveShadow = true;
    const old = m.material;
    // Lambert is much cheaper than PBR in the software (SwiftShader) renderer; on the GPU the soft PBR look matches the cast.
    const Mat = QUALITY.smooth ? THREE.MeshStandardMaterial : THREE.MeshLambertMaterial;
    m.material = new Mat({ map: old.map || null, color: old.color ? old.color.clone() : 0xffffff,
      transparent: !!old.transparent, alphaTest: old.alphaTest || 0, side: old.side, ...(QUALITY.smooth ? { roughness: 0.8, metalness: 0 } : {}) });
  });
}

export async function preloadKit(names) {
  const L = new GLTFLoader();
  const todo = [...new Set(names)].filter((n) => !cache.has(n));
  await Promise.all(todo.map((n) => new Promise((res) => {
    L.load(BASE + n + ".glb", (g) => { prep(g.scene); cache.set(n, g); res(); }, undefined, () => { console.warn("kit missing: " + n); res(); });
  })));
}

export const hasKit = (name) => cache.has(name);

function recolored(tex, palette) {
  const key = tex.uuid + "|" + palette;
  if (paletteCache.has(key)) return paletteCache.get(key);
  const img = tex.image;
  const W = img.width, H = img.height;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const cw = W / 8, rh = H / 4;
  for (const [sw, hex] of Object.entries(PALETTES[palette] || {})) {
    const [col, row] = SWATCH[sw] || [];
    if (col === undefined) continue;
    const d = ctx.getImageData(col * cw, row * rh, cw, rh);
    const t = new THREE.Color(hex);
    let sum = 0;
    for (let i = 0; i < d.data.length; i += 4) sum += d.data[i] * 0.3 + d.data[i + 1] * 0.59 + d.data[i + 2] * 0.11;
    const avg = sum / (d.data.length / 4) || 1;
    for (let i = 0; i < d.data.length; i += 4) {
      const k = (d.data[i] * 0.3 + d.data[i + 1] * 0.59 + d.data[i + 2] * 0.11) / avg;
      d.data[i] = Math.min(255, t.r * 255 * k);
      d.data[i + 1] = Math.min(255, t.g * 255 * k);
      d.data[i + 2] = Math.min(255, t.b * 255 * k);
    }
    ctx.putImageData(d, col * cw, row * rh);
  }
  const nt = new THREE.CanvasTexture(c);
  nt.colorSpace = tex.colorSpace;
  nt.flipY = tex.flipY;
  nt.magFilter = tex.magFilter;
  nt.minFilter = tex.minFilter;
  paletteCache.set(key, nt);
  return nt;
}

/** A placed clone of a preloaded model. s = uniform scale; palette = key of PALETTES (city kits only). */
export function kit(name, { x = 0, y = 0, z = 0, ry = 0, s = 1, palette = null, shadow = true } = {}) {
  const g = cache.get(name);
  if (!g) return new THREE.Group();
  const o = g.scene.clone(true);
  if (palette || !shadow) {
    o.traverse((m) => {
      if (!m.isMesh) return;
      if (!shadow) m.castShadow = false;
      if (palette && m.material.map) {
        m.material = m.material.clone();
        m.material.map = recolored(m.material.map, palette);
      }
    });
  }
  o.position.set(x, y, z);
  o.rotation.y = ry;
  o.scale.setScalar(s);
  return o;
}

export function place(g, name, opts) {
  const o = kit(name, opts);
  g.add(o);
  return o;
}

// Animated Kenney blocky character (node animation, no skin): deterministic via mixer.setTime().
export const BLOCKY = "abcdefghijklmnopqr".split("").map((l) => `blocky-characters/character-${l}`);
export function blockyCharacter(letter, height = 2.0) {
  const name = `blocky-characters/character-${letter}`;
  const g = cache.get(name);
  const root = new THREE.Group();
  if (!g) return { root, play() {}, setTime() {} };
  const o = g.scene.clone(true);
  o.scale.setScalar(height / 2.7);
  root.add(o);
  const mixer = new THREE.AnimationMixer(o);
  let action = null;
  return {
    root,
    play(clip) {
      if (action && action._clip.name === clip) return;
      const c = g.animations.find((a) => a.name === clip) || g.animations.find((a) => a.name === "idle");
      if (!c) return;
      mixer.stopAllAction();
      action = mixer.clipAction(c);
      action.play();
    },
    setTime(t) { mixer.setTime(t); },
  };
}
