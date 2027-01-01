// 3D visual effects. Everything is a pure function of the timeline time t (seeded randoms), so the parallel
// renderer gets identical frames from every worker.
//
//   scene effects (sc.effects, the whole scene): hujan, salju, daun, kunang, kabut, gelembung, asap
//   line effects  (l.vfx, around the actor at the line):  konfeti, uang, hati, bintang, poof, ledakan, kilat,
//                                                          api, zzz, musik, kilau, debu, cipratan
import * as THREE from "three";

export const SCENE_EFFECTS = ["hujan", "salju", "daun", "kunang", "kabut", "gelembung", "asap"];
export const LINE_EFFECTS = ["konfeti", "uang", "hati", "bintang", "poof", "ledakan", "kilat", "api", "zzz", "musik", "kilau", "debu", "cipratan"];
const ONE_SHOT = { konfeti: 2.6, uang: 3.0, hati: 2.2, poof: 1.3, ledakan: 1.5, kilat: 0.7, kilau: 1.6, debu: 1.1, cipratan: 1.1 };

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

function spriteTex(draw, w = 128, h = 128) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const emojiTex = (ch, size = 100) => spriteTex((x, w, h) => {
  x.font = `${size}px "Noto Color Emoji", "Apple Color Emoji", sans-serif`;
  x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(ch, w / 2, h / 2 + 6);
});
const glowTex = (inner, outer) => spriteTex((x, w, h) => {
  const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  g.addColorStop(0, inner); g.addColorStop(0.35, outer); g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g; x.fillRect(0, 0, w, h);
});
const puffTex = () => spriteTex((x, w, h) => {
  const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  g.addColorStop(0, "rgba(255,255,255,0.95)"); g.addColorStop(0.6, "rgba(235,235,235,0.6)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, w, h);
});
const noteTex = (value, color) => spriteTex((x, w, h) => {
  x.fillStyle = color; x.fillRect(0, 0, w, h);
  x.strokeStyle = "rgba(0,0,0,0.25)"; x.lineWidth = 6; x.strokeRect(6, 6, w - 12, h - 12);
  x.fillStyle = "rgba(255,255,255,0.9)"; x.font = "bold 46px Anton, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
  x.fillText(value, w / 2, h / 2 + 2);
}, 256, 120);

function sprites(n, tex, { additive = false, size = 0.3 } = {}) {
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(mat.clone());
    s.scale.setScalar(size);
    g.add(s);
  }
  return g;
}

function quads(n, colors, w, h, map = null) {
  const geo = new THREE.PlaneGeometry(w, h);
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, map, transparent: !!map });
  const m = new THREE.InstancedMesh(geo, mat, n);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) m.setColorAt(i, c.set(colors[i % colors.length]));
  m.frustumCulled = false;
  return m;
}

export function createVFX(scene, camera) {
  const root = new THREE.Group();
  root.name = "vfx";
  scene.add(root);
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpS = new THREE.Vector3(1, 1, 1), tmpP = new THREE.Vector3();

  // ---------- scene effects (built once, shown per scene)
  const R = rng(91);
  const AREA = { x: 18, y: 9, z: 14, z0: -8 };
  const rainN = 700, rainBase = [];
  const rainGeo = new THREE.BufferGeometry();
  const rainPos = new Float32Array(rainN * 6);
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
  for (let i = 0; i < rainN; i++) rainBase.push([R() * AREA.x - AREA.x / 2, R() * AREA.y, R() * AREA.z + AREA.z0, 0.8 + 0.4 * R()]);
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: "#cfe0f5", transparent: true, opacity: 0.55, depthWrite: false }));
  rain.frustumCulled = false;

  const snowN = 500, snowBase = [];
  const snowGeo = new THREE.BufferGeometry();
  const snowPos = new Float32Array(snowN * 3);
  snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
  for (let i = 0; i < snowN; i++) snowBase.push([R() * AREA.x - AREA.x / 2, R() * AREA.y, R() * AREA.z + AREA.z0, R() * 6.28, 0.6 + 0.6 * R()]);
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: "#ffffff", size: 0.09, transparent: true, opacity: 0.95, depthWrite: false }));
  snow.frustumCulled = false;

  const leafN = 70, leafBase = [];
  for (let i = 0; i < leafN; i++) leafBase.push([R() * 14 - 7, R() * 7, R() * 9 - 6, R() * 6.28, 0.5 + 0.5 * R(), R() * 6.28]);
  const leaves = quads(leafN, ["#e07a32", "#d9a42b", "#b8452f", "#8aa83a", "#c96a2a"], 0.16, 0.11);

  const flyN = 50, flyBase = [];
  for (let i = 0; i < flyN; i++) flyBase.push([R() * 12 - 6, 0.4 + R() * 2.6, R() * 7 - 5, R() * 6.28, 0.3 + 0.5 * R()]);
  const flies = sprites(flyN, glowTex("rgba(255,255,200,1)", "rgba(200,255,120,0.5)"), { additive: true, size: 0.22 });

  const bubN = 40, bubBase = [];
  for (let i = 0; i < bubN; i++) bubBase.push([R() * 10 - 5, R() * 6, R() * 6 - 4.5, R() * 6.28, 0.4 + 0.4 * R(), 0.1 + 0.15 * R()]);
  const bubbles = sprites(bubN, spriteTex((x, w, h) => {
    x.strokeStyle = "rgba(255,255,255,0.85)"; x.lineWidth = 6; x.beginPath(); x.arc(w / 2, h / 2, w / 2 - 6, 0, 6.29); x.stroke();
    x.fillStyle = "rgba(180,230,255,0.25)"; x.fill(); x.fillStyle = "rgba(255,255,255,0.9)"; x.beginPath(); x.arc(w * 0.36, h * 0.34, 9, 0, 6.29); x.fill();
  }), { size: 0.3 });

  const smokeN = 26, smokeBase = [];
  for (let i = 0; i < smokeN; i++) smokeBase.push([R() * 1.2 - 0.6, R(), R() * 1.2 - 0.6, 0.5 + 0.5 * R()]);
  const smoke = sprites(smokeN, puffTex(), { size: 1.2 });
  smoke.children.forEach((s) => s.material.color.set("#6f6f78"));

  for (const o of [rain, snow, leaves, flies, bubbles, smoke]) { o.visible = false; root.add(o); }

  function sceneEffects(effects, t, cam) {
    const on = new Set(effects || []);
    rain.visible = on.has("hujan");
    snow.visible = on.has("salju");
    leaves.visible = on.has("daun");
    flies.visible = on.has("kunang");
    bubbles.visible = on.has("gelembung");
    smoke.visible = on.has("asap");
    const cx = cam.position.x * 0.6, cz = Math.min(4, cam.position.z * 0.5);
    if (rain.visible) {
      for (let i = 0; i < rainN; i++) {
        const [x, y0, z, sp] = rainBase[i];
        const y = AREA.y - ((AREA.y - y0 + t * 13 * sp) % AREA.y);
        const xx = x + cx, zz = z + cz;
        rainPos.set([xx, y, zz, xx - 0.03, y - 0.42 * sp, zz], i * 6);
      }
      rainGeo.attributes.position.needsUpdate = true;
    }
    if (snow.visible) {
      for (let i = 0; i < snowN; i++) {
        const [x, y0, z, ph, sp] = snowBase[i];
        const y = AREA.y - ((AREA.y - y0 + t * 0.9 * sp) % AREA.y);
        snowPos.set([x + cx + Math.sin(t * 0.8 + ph) * 0.35, y, z + cz + Math.cos(t * 0.6 + ph) * 0.2], i * 3);
      }
      snowGeo.attributes.position.needsUpdate = true;
    }
    if (leaves.visible) {
      for (let i = 0; i < leafN; i++) {
        const [x, y0, z, ph, sp, rot] = leafBase[i];
        const y = 7 - ((7 - y0 + t * 0.7 * sp) % 7);
        tmpP.set(x + cx + Math.sin(t * 1.3 * sp + ph) * 0.6, y, z + cz);
        tmpQ.setFromEuler(tmpE.set(t * 2.1 * sp + rot, t * 1.4 + ph, Math.sin(t * 2 + ph)));
        leaves.setMatrixAt(i, tmpM.compose(tmpP, tmpQ, tmpS));
      }
      leaves.instanceMatrix.needsUpdate = true;
    }
    if (flies.visible) flies.children.forEach((s, i) => {
      const [x, y, z, ph, sp] = flyBase[i];
      s.position.set(x + Math.sin(t * sp + ph) * 0.8, y + Math.sin(t * sp * 1.7 + ph) * 0.3, z + Math.cos(t * sp * 0.8 + ph) * 0.6);
      s.material.opacity = 0.35 + 0.65 * Math.max(0, Math.sin(t * 3 * sp + ph));
    });
    if (bubbles.visible) bubbles.children.forEach((s, i) => {
      const [x, y0, z, ph, sp, r] = bubBase[i];
      const y = (y0 + t * 0.6 * sp) % 6;
      s.position.set(x + Math.sin(t * 1.5 + ph) * 0.3, y, z);
      s.scale.setScalar(r * 2.2);
      s.material.opacity = y > 5.2 ? (6 - y) / 0.8 : 1;
    });
    if (smoke.visible) smoke.children.forEach((s, i) => {
      const [x, ph, z, sp] = smokeBase[i];
      const k = (ph + t * 0.18 * sp) % 1;
      s.position.set(4.8 + x + k * 1.2, 0.6 + k * 6, -4 + z);
      s.scale.setScalar(0.8 + k * 3.2);
      s.material.opacity = 0.55 * Math.sin(k * Math.PI);
    });
    return on.has("kabut");
  }

  // ---------- line effects (lazy pools, one per kind)
  const pools = {};
  function pool(kind) {
    if (pools[kind]) return pools[kind];
    let o;
    const r = rng(kind.length * 977 + 3);
    switch (kind) {
      case "konfeti": o = quads(160, ["#e84a4a", "#f2c14e", "#3a7bd5", "#2fa36b", "#f08bb4", "#8e6cc8", "#ffffff"], 0.07, 0.11); break;
      case "uang": {
        const mats = [noteTex("100.000", "#d9534f"), noteTex("50.000", "#3a7bd5")];
        o = new THREE.Group();
        for (let i = 0; i < 46; i++) {
          const m = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.17), new THREE.MeshBasicMaterial({ map: mats[i % 2], side: THREE.DoubleSide }));
          o.add(m);
        }
        break;
      }
      case "hati": o = sprites(9, emojiTex("❤️"), { size: 0.34 }); break;
      case "bintang": o = sprites(5, emojiTex("⭐"), { size: 0.22 }); break;
      case "zzz": o = sprites(4, spriteTex((x, w, h) => { x.fillStyle = "#ffffff"; x.strokeStyle = "#2a3d7a"; x.lineWidth = 10; x.font = "bold 96px Anton, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.strokeText("Z", w / 2, h / 2); x.fillText("Z", w / 2, h / 2); }), { size: 0.3 }); break;
      case "musik": o = sprites(6, emojiTex("🎵"), { size: 0.3 }); break;
      case "kilau": o = sprites(14, emojiTex("✨"), { size: 0.26 }); break;
      case "poof": case "debu": o = sprites(14, puffTex(), { size: 0.5 }); break;
      case "cipratan": o = sprites(24, glowTex("rgba(220,245,255,1)", "rgba(90,170,255,0.7)"), { size: 0.12 }); break;
      case "ledakan": {
        o = new THREE.Group();
        const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: "#ffb43a", transparent: true }));
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), new THREE.MeshBasicMaterial({ color: "#fff3b0", transparent: true }));
        const puffs = sprites(16, puffTex(), { size: 0.9 });
        puffs.children.forEach((s) => s.material.color.set("#5a5a60"));
        const light = new THREE.PointLight("#ffb040", 0, 12, 1.5);
        o.add(ball, core, puffs, light);
        o.userData = { ball, core, puffs, light };
        break;
      }
      case "api": o = sprites(18, glowTex("rgba(255,240,170,1)", "rgba(255,120,30,0.85)"), { additive: true, size: 0.4 }); break;
      case "kilat": {
        o = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, depthTest: false, depthWrite: false }));
        o.renderOrder = 9999;
        break;
      }
      default: return null;
    }
    o.visible = false;
    o.userData.rand = Array.from({ length: 200 }, () => r());
    o.frustumCulled = false;
    (kind === "kilat" ? camera : root).add(o);
    pools[kind] = o;
    return o;
  }

  function lineEffect(kind, k, sec, at, R) {
    const o = pool(kind);
    if (!o) return;
    o.visible = true;
    const rr = (i) => R[i % R.length];
    switch (kind) {
      case "konfeti":
        for (let i = 0; i < 160; i++) {
          const a = rr(i) * 6.28, v = 1.2 + rr(i + 7) * 2.2, up = 3 + rr(i + 13) * 2.5;
          tmpP.set(at.x + Math.cos(a) * v * sec * 0.7, at.y + 0.6 + up * sec - 4.2 * sec * sec, at.z + Math.sin(a) * v * sec * 0.5);
          tmpQ.setFromEuler(tmpE.set(sec * 9 * rr(i + 3), sec * 7 + i, sec * 5 * rr(i + 9)));
          o.setMatrixAt(i, tmpM.compose(tmpP, tmpQ, tmpS));
        }
        o.instanceMatrix.needsUpdate = true;
        break;
      case "uang":
        o.children.forEach((m, i) => {
          const d = rr(i) * 0.9, s = Math.max(0, sec - d);
          m.visible = sec >= d;
          m.position.set(at.x + (rr(i + 5) - 0.5) * 2.6 + Math.sin(s * 3 + i) * 0.25, at.y + 1.6 - s * 1.3, at.z + (rr(i + 11) - 0.5) * 1.6);
          m.rotation.set(s * 3 + i, s * 2.2 + i * 0.7, Math.sin(s * 4 + i) * 0.6);
          if (m.position.y < 0.02) m.position.y = 0.02;
        });
        break;
      case "hati": case "musik": case "zzz":
        o.children.forEach((s, i) => {
          const per = kind === "zzz" ? 1.8 : 1.6, ph = (sec + i * (per / o.children.length)) % per, p = ph / per;
          s.position.set(at.x + 0.25 + Math.sin(p * 6 + i) * 0.25 + p * (kind === "zzz" ? 0.5 : 0), at.y + 0.35 + p * 1.1, at.z + 0.1);
          s.material.opacity = Math.sin(p * Math.PI);
          s.scale.setScalar((kind === "zzz" ? 0.18 + p * 0.25 : 0.24 + 0.1 * Math.sin(p * 3)));
        });
        break;
      case "bintang":
        o.children.forEach((s, i) => {
          const a = sec * 4 + (i / o.children.length) * 6.28;
          s.position.set(at.x + Math.cos(a) * 0.42, at.y + 0.42 + Math.sin(a * 2) * 0.04, at.z + Math.sin(a) * 0.42);
          s.material.opacity = 1;
        });
        break;
      case "kilau":
        o.children.forEach((s, i) => {
          const tw = Math.max(0, Math.sin(sec * 7 + i * 1.9));
          s.position.set(at.x + (rr(i) - 0.5) * 1.3, at.y - 0.6 + rr(i + 3) * 1.4, at.z + 0.25 + (rr(i + 5) - 0.5) * 0.5);
          s.material.opacity = tw * (1 - k);
          s.scale.setScalar(0.1 + 0.22 * tw);
        });
        break;
      case "poof": case "debu":
        o.children.forEach((s, i) => {
          const a = rr(i) * 6.28, feet = kind === "debu";
          const rad = (feet ? 0.6 : 0.9) * Math.sqrt(k) * (0.6 + rr(i + 2) * 0.6);
          // Around and behind the head, never in front of the face.
          const side = Math.cos(a) >= 0 ? 1 : -1;
          const x = feet ? at.x + Math.cos(a) * rad : at.x + side * (0.5 + Math.abs(Math.cos(a)) * rad);
          s.position.set(x, (feet ? 0.15 : at.y - 0.3) + Math.abs(Math.sin(a)) * rad * 0.6 + k * 0.4, feet ? at.z + Math.sin(a) * rad * 0.6 : at.z - 0.3 - Math.abs(Math.sin(a)) * rad * 0.4);
          s.scale.setScalar((feet ? 0.35 : 0.5) + k * (feet ? 0.6 : 0.9));
          s.material.opacity = (1 - k) * 0.9;
          s.material.color.set(feet ? "#cdb89a" : "#f2f2f2");
        });
        break;
      case "cipratan":
        o.children.forEach((s, i) => {
          const a = rr(i) * 6.28, v = 1 + rr(i + 1) * 1.5;
          s.position.set(at.x + Math.cos(a) * v * sec, 0.2 + (2.5 * rr(i + 4) + 1) * sec - 5 * sec * sec, at.z + Math.sin(a) * v * sec * 0.6);
          s.material.opacity = 1 - k;
        });
        break;
      case "ledakan": {
        const { ball, core, puffs, light } = o.userData;
        const g = clamp(k / 0.25);
        ball.position.set(at.x, at.y - 0.4, at.z); core.position.copy(ball.position);
        ball.scale.setScalar(0.2 + g * 1.4); core.scale.setScalar(0.2 + g * 1.0);
        ball.material.opacity = 1 - clamp((k - 0.15) / 0.35); core.material.opacity = 1 - clamp((k - 0.1) / 0.3);
        light.position.copy(ball.position); light.intensity = 40 * (1 - clamp(k / 0.5));
        puffs.children.forEach((s, i) => {
          const a = rr(i) * 6.28, rad = 0.4 + k * (1.4 + rr(i + 3));
          s.position.set(at.x + Math.cos(a) * rad, at.y - 0.4 + k * 1.2 + Math.sin(a) * rad * 0.5, at.z + Math.sin(a) * rad * 0.4);
          s.scale.setScalar(0.7 + k * 1.6);
          s.material.opacity = 0.85 * (1 - k) * clamp(k / 0.15);
        });
        break;
      }
      case "api":
        o.children.forEach((s, i) => {
          const per = 0.7 + rr(i) * 0.5, p = ((sec + rr(i + 9) * per) % per) / per;
          s.position.set(at.x + 0.75 + (rr(i + 2) - 0.5) * 0.5, 0.15 + p * 1.1, at.z + 0.2 + (rr(i + 4) - 0.5) * 0.3);
          s.scale.setScalar(0.5 * (1 - p) + 0.12);
          s.material.opacity = Math.sin(p * Math.PI);
        });
        break;
      case "kilat":
        o.position.set(0, 0, -0.5);
        o.material.opacity = k < 0.12 ? 0.9 : k < 0.3 ? 0.15 : k < 0.42 ? 0.75 : Math.max(0, 0.75 * (1 - (k - 0.42) / 0.58));
        break;
    }
  }

  /** t: time; sc: scene {effects}; lines: active-scene lines with {vfx,start,end}; anchor(line) -> Vector3 head pos. */
  function update(t, sc, lines, anchor) {
    const fog = sceneEffects(sc.effects, t, camera);
    for (const o of Object.values(pools)) o.visible = false;
    for (const l of lines) {
      if (!l.vfx) continue;
      const dur = ONE_SHOT[l.vfx] || Math.max(1, l.end - l.start + 0.3);
      const sec = t - l.start;
      if (sec < 0 || sec > dur) continue;
      const at = anchor(l);
      if (!at) continue;
      lineEffect(l.vfx, sec / dur, sec, at, pool(l.vfx)?.userData.rand || [0.5]);
    }
    return { fog };
  }

  return { update };
}
