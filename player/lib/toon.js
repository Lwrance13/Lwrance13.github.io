// Shared lightweight toon materials, cached geometry and outline hulls.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

let gradient = null;
function gradientMap() {
  if (!gradient) {
    gradient = new THREE.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, THREE.RedFormat);
    gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
    gradient.generateMipmaps = false;
    gradient.needsUpdate = true;
  }
  return gradient;
}

// smooth: soft PBR shading like the reference shorts (GPU render); off = 3-step toon bands (cheap on SwiftShader).
export const QUALITY = { smooth: true };
const matCache = new Map();
export function toonMat(color, map = null) {
  const key = `${QUALITY.smooth ? "s" : "t"}|${color}|${map ? map.uuid : ""}`;
  let m = matCache.get(key);
  if (!m) {
    m = QUALITY.smooth
      ? new THREE.MeshStandardMaterial({ color: new THREE.Color(color), map, roughness: 0.82, metalness: 0 })
      : new THREE.MeshToonMaterial({ color: new THREE.Color(color), gradientMap: gradientMap(), map });
    matCache.set(key, m);
  }
  return m;
}

const geoCache = new Map();
export function rbox(w, h, d, r = null) {
  const radius = r ?? Math.min(w, h, d) * 0.18;
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}|${radius.toFixed(3)}`;
  let g = geoCache.get(key);
  if (!g) {
    g = new RoundedBoxGeometry(w, h, d, radius >= 0.1 ? 2 : 1, radius);
    geoCache.set(key, g);
  }
  return g;
}

export function cyl(rt, rb, h, seg = 14) {
  const key = `c|${rt}|${rb}|${h}|${seg}`;
  let g = geoCache.get(key);
  if (!g) {
    g = new THREE.CylinderGeometry(rt, rb, h, seg);
    geoCache.set(key, g);
  }
  return g;
}

export function sphere(r, seg = 14) {
  const key = `s|${r}|${seg}`;
  let g = geoCache.get(key);
  if (!g) {
    g = new THREE.SphereGeometry(r, seg, Math.max(8, Math.round(seg * 0.7)));
    geoCache.set(key, g);
  }
  return g;
}

let outlineMat = null;
export const OUTLINE = { enabled: true, thickness: 0.018, color: "#1d1410" };
function getOutlineMat() {
  if (!outlineMat) {
    outlineMat = new THREE.ShaderMaterial({
      uniforms: { thickness: { value: OUTLINE.thickness }, color: { value: new THREE.Color(OUTLINE.color) } },
      vertexShader: `uniform float thickness;
        void main(){ vec3 p = position + normal * thickness;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform vec3 color; void main(){ gl_FragColor = vec4(color, 1.0); }`,
      side: THREE.BackSide,
    });
  }
  return outlineMat;
}

export function mesh(geo, color, { outline = true, map = null } = {}) {
  const m = new THREE.Mesh(geo, toonMat(color, map));
  if (outline && OUTLINE.enabled) m.add(new THREE.Mesh(geo, getOutlineMat()));
  return m;
}

export function place(obj, x = 0, y = 0, z = 0, ry = 0) {
  obj.position.set(x, y, z);
  if (ry) obj.rotation.y = ry;
  return obj;
}

const blobTex = { t: null };
export function blobShadow(w = 1, d = 0.8, opacity = 0.32) {
  if (!blobTex.t) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    const grd = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    grd.addColorStop(0, "rgba(0,0,0,1)");
    grd.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    blobTex.t = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ map: blobTex.t, transparent: true, opacity, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.006;
  m.renderOrder = 1;
  return m;
}

export function canvasTexture(w, h, draw, { repeat = null } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.anisotropy = 2;
  return t;
}
