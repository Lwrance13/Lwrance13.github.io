// Sky dome for outdoor sets: gradient, drifting puffy clouds, twinkling stars and a moon with a halo.
// Ported from bang-animation-roblox lib/sky.js (MIT, (c) 2026 Bang Tutorial) to this player: y is up and the
// camera's far plane is 120, so the dome and clouds are scaled down. Positions depend only on t (deterministic).
import * as THREE from "three";

const PI = Math.PI;

export const SKY_PALETTES = {
  day: { top: "#3F95EA", horizon: "#A9D9FF", cloudTop: "#FFFFFF", cloudBottom: "#D6E2F0", stars: 0, moon: 0 },
  morning: { top: "#5FA6E8", horizon: "#FFD9A8", cloudTop: "#FFF4E2", cloudBottom: "#E2C9B8", stars: 0, moon: 0 },
  dusk: { top: "#2F3E7C", horizon: "#F3A56B", cloudTop: "#FFD3A6", cloudBottom: "#7A6A99", stars: 0.35, moon: 1 },
  night: { top: "#08102A", horizon: "#243A66", cloudTop: "#7685B2", cloudBottom: "#26345A", stars: 1, moon: 1 },
};
export const TIME_TO_SKY = { pagi: "morning", siang: "day", sore: "dusk", malam: "night" };

function rng(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function createSky({ seed = 3, clouds: N = 22, drift = 0.7 } = {}) {
  const R = rng(seed);
  const DOME = 100, D0 = 62, D1 = 95, H0 = 9, H1 = 30, S0 = 13, S1 = 26;
  const root = new THREE.Group();
  root.name = "sky";
  const basic = (extra = {}) => new THREE.MeshBasicMaterial({ fog: false, toneMapped: false, ...extra });

  const domeGeo = new THREE.SphereGeometry(DOME, 40, 20);
  const domeCol = new Float32Array(domeGeo.attributes.position.count * 3);
  domeGeo.setAttribute("color", new THREE.BufferAttribute(domeCol, 3));
  const dome = new THREE.Mesh(domeGeo, basic({ vertexColors: true, side: THREE.BackSide, depthWrite: false, depthTest: false }));
  dome.renderOrder = -1000;
  dome.frustumCulled = false;
  root.add(dome);

  // Cloud = 4-8 flattened spheres merged into one mesh (built z-up like the original, then turned y-up).
  function puffCloud(w) {
    const parts = [], n = 3 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1) - 0.5, rad = w * (0.16 + 0.08 * R()) * (1 - 0.35 * Math.abs(t) * 2);
      parts.push([t * w * 0.78, (R() - 0.5) * w * 0.12, rad * 0.55, rad]);
    }
    const nTop = 1 + Math.floor(R() * 3);
    for (let i = 0; i < nTop; i++) {
      const t = (nTop === 1 ? 0 : i / (nTop - 1) - 0.5) * 0.55 + (R() - 0.5) * 0.12, rad = w * (0.2 + 0.08 * R());
      parts.push([t * w, (R() - 0.5) * w * 0.1, rad * 0.95, rad]);
    }
    const pos = [], nor = [], idx = [];
    for (const [x, y, z, rad] of parts) {
      const g = new THREE.SphereGeometry(1, 16, 10).rotateX(PI / 2);
      const p = g.attributes.position, nn = g.attributes.normal, base = pos.length / 3;
      for (let k = 0; k < p.count; k++) {
        const zz = Math.max(0, z + p.getZ(k) * rad * 0.8);
        pos.push(x + p.getX(k) * rad, y + p.getY(k) * rad * 0.7, zz);
        const flat = zz === 0;
        nor.push(flat ? 0 : nn.getX(k), flat ? 0 : nn.getY(k), flat ? -1 : nn.getZ(k));
      }
      for (let k = 0; k < g.index.count; k++) idx.push(base + g.index.getX(k));
      g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
    geo.setIndex(idx);
    geo.rotateX(-PI / 2);
    geo.userData.h = Math.max(...pos.filter((_, i) => i % 3 === 2)) || 1;
    return geo;
  }
  const cloudMat = basic({ vertexColors: true });
  const clouds = [];
  for (let i = 0; i < N; i++) {
    const mesh = new THREE.Mesh(puffCloud(S0 + (S1 - S0) * R()), cloudMat);
    mesh.frustumCulled = false;
    mesh.renderOrder = -900;
    root.add(mesh);
    clouds.push({ mesh, angle: ((i + 0.15 + 0.7 * R()) / N) * 2 * PI, dist: D0 + (D1 - D0) * R(), height: H0 + (H1 - H0) * R(),
      speed: drift * (0.6 + 0.8 * R()), turn: R() * PI });
  }

  const NS = 500, starPos = new Float32Array(NS * 3), starCol = new Float32Array(NS * 3), starSeed = [];
  for (let i = 0; i < NS; i++) {
    const az = R() * 2 * PI, el = Math.asin(0.12 + 0.88 * R()), r = DOME * 0.97;
    starPos.set([Math.cos(el) * Math.cos(az) * r, Math.sin(el) * r, Math.cos(el) * Math.sin(az) * r], i * 3);
    starSeed.push([0.35 + 0.65 * R() ** 2, R() * 6.28, 1.2 + 3 * R()]);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute("color", new THREE.BufferAttribute(starCol, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 2.4, sizeAttenuation: false, vertexColors: true,
    transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  stars.frustumCulled = false;
  stars.renderOrder = -950;
  root.add(stars);

  const glow = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,0.9)"); g.addColorStop(0.25, "rgba(255,255,255,0.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const moon = new THREE.Group();
  {
    // Up and slightly to the right of where the cameras look (-z), so it shows above the rooftops.
    const dir = new THREE.Vector3(0.38, 0.42, -1).normalize(), d = DOME * 0.9, rad = d * Math.tan((2.2 * PI) / 180);
    const disc = new THREE.Mesh(new THREE.SphereGeometry(rad, 24, 12), basic({ color: "#FFF3CF", depthWrite: false }));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: "#BFD2FF", transparent: true, depthWrite: false, fog: false,
      toneMapped: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
    halo.scale.setScalar(rad * 7);
    for (const m of [disc, halo]) { m.position.copy(dir).multiplyScalar(d); m.frustumCulled = false; m.renderOrder = -940; moon.add(m); }
    root.add(moon);
  }

  let P = null, last = null;
  function setTime(name) {
    if (name === last) return;
    last = name;
    P = SKY_PALETTES[name] || SKY_PALETTES.day;
    const top = new THREE.Color(P.top), hor = new THREE.Color(P.horizon), c = new THREE.Color();
    const p = domeGeo.attributes.position;
    for (let k = 0; k < p.count; k++) c.copy(hor).lerp(top, Math.pow(Math.max(0, p.getY(k) / DOME), 0.55)).toArray(domeCol, k * 3);
    domeGeo.attributes.color.needsUpdate = true;
    const cTop = new THREE.Color(P.cloudTop), cBot = new THREE.Color(P.cloudBottom), L = new THREE.Vector3(0.35, 0.82, 0.45).normalize();
    for (const cl of clouds) {
      const g = cl.mesh.geometry, pp = g.attributes.position, nn = g.attributes.normal, col = g.attributes.color, h = g.userData.h;
      for (let k = 0; k < pp.count; k++) {
        // flat bottoms sit at y ≈ -1e-16 after the rotation: pow(negative, 0.8) is NaN, drawn black
        const up = Math.min(1, Math.max(0, pp.getY(k) / h)), lit = Math.max(0, nn.getX(k) * L.x + nn.getY(k) * L.y + nn.getZ(k) * L.z);
        c.copy(cBot).lerp(cTop, Math.min(1, 0.15 + 0.6 * Math.pow(up, 0.8) + 0.35 * lit)).toArray(col.array, k * 3);
      }
      col.needsUpdate = true;
    }
    stars.visible = P.stars > 0;
    moon.visible = P.moon > 0;
  }
  setTime("day");

  function update(t, camera) {
    root.position.copy(camera.position);
    for (const cl of clouds) {
      const a = cl.angle + (cl.speed * t) / cl.dist;
      cl.mesh.position.set(Math.cos(a) * cl.dist, cl.height - camera.position.y, Math.sin(a) * cl.dist);
      cl.mesh.rotation.y = -(a + PI / 2 + 0.25 * Math.sin(cl.turn));
    }
    if (stars.visible) {
      for (let i = 0; i < NS; i++) {
        const [b, ph, sp] = starSeed[i];
        const v = P.stars * b * (0.75 + 0.25 * Math.sin(t * sp + ph));
        starCol[i * 3] = v; starCol[i * 3 + 1] = v; starCol[i * 3 + 2] = v * 1.05;
      }
      starGeo.attributes.color.needsUpdate = true;
    }
  }

  return { root, setTime, update };
}
