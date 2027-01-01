// 3D story director: builds the world from a timeline and renders any time t deterministically.
import * as THREE from "three";
import { clamp, lerp, Easing, noise2D } from "/engine/runtime/motion.js";
import { createCharacter } from "./chars3d.js";
import { buildSet, benchFor, bedFor, BED_TOP, KIT_MANIFEST } from "./sets3d.js";
import { preloadKit, blockyCharacter } from "./kit3d.js";
import { createSky, TIME_TO_SKY } from "./sky3d.js";
import { createVFX } from "./vfx3d.js";
import { OUTLINE, QUALITY } from "./toon.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { drawOverlay } from "./overlay.js";
import { createGrader, combine, LOOK_GRADES, styleGrade } from "./grade.js";
import { createProp, gripFor, PROP_NAMES } from "./props3d.js";

const ease = Easing.easeInOutCubic;
const STRONG = new Set(["kaget", "marah", "sedih", "takut", "tertawa"]);
const FX_EMOTIONS = new Set(["kaget", "marah", "sedih", "bingung", "takut", "malu", "tertawa", "senang", "curiga"]);
const REACT = { kaget: "kaget", marah: "takut", tertawa: "senang", sedih: "sedih", takut: "takut", bangga: "curiga", curiga: "bingung" };
const WALK = new Set(["masuk", "keluar"]);
const CARRIED = new Set(["payung", "tas"]);
// Gestures that move the held thing themselves (a cup to the mouth, a book in front of the eyes): no fixed grip.
const OWN_GRIP = new Set(["minum", "makan", "baca", "ketik", "foto", "tulis", "lempar", "angkat", "kasih", "pungut", "sapu", "masak"]);
// When a word is said: heard word timings when they exist, otherwise its share of the line.
function actTime(l, w) {
  if (l.words && l.words[w]) return l.words[w][1];
  const n = Math.max(1, String(l.text || "").split(/\s+/).length);
  return l.start + (l.end - l.start) * Math.min(1, w / n);
}
const MOVE_ACT = { lari: "lari", jalan: "mendekat" };
// Hand actions on a thing in the set: the person walks over to it first.
const HANDS = new Set(["tekan", "dorong", "cari", "endus", "ketuk", "pungut", "angkat", "masak", "sapu"]);

// ---------- poses ----------
function jumpArc(tau, len, h) {
  if (tau < 0 || tau > len) return 0;
  return Math.sin((tau / len) * Math.PI) * h;
}

// v picks a variant, so talking and listening look different from line to line (KACAURUS acting rules:
// nod and tilt while talking, weight on the pelvis, never a frozen listener).
function poseFor(action, t, tau, seed, v = 0) {
  const s = seed * 0.37;
  const breath = Math.sin(t * 2.2 + s) * 0.014;
  const p = { bY: breath, aLz: -0.08, aRz: 0.08 };
  const beat = Math.max(0, Math.sin(t * 3.3 + s));
  // talking: head nods and tilts, a small bounce of the pelvis
  const talkHead = () => {
    p.hX = 0.05 * Math.sin(t * 7 + s);
    p.hZ = 0.04 * Math.sin(t * 3.3 + s);
    p.bY += Math.abs(Math.sin(t * 6.75 + s)) * 0.012;
  };
  switch (action) {
    case "bicara":
      talkHead();
      if (v % 4 === 1) { // both hands open, alternating
        p.aLx = -0.75 - 0.3 * Math.max(0, Math.sin(t * 3.1 + s)); p.aLz = -0.35;
        p.aRx = -0.75 - 0.3 * Math.max(0, Math.sin(t * 3.1 + s + Math.PI)); p.aRz = 0.35;
      } else if (v % 4 === 2) { // left hand talks, right hand on the hip
        p.aLx = -0.5 - 0.4 * Math.max(0, Math.sin(t * 2.9 + s)); p.aLz = -0.22 - 0.1 * Math.sin(t * 2 + s);
        p.aRz = 0.7; p.aRx = 0.3;
      } else if (v % 4 === 3) { // hands together in front, lean in
        p.aLx = -0.95; p.aRx = -0.95; p.aLz = 0.42; p.aRz = -0.42; p.tX = 0.06 + 0.03 * beat;
      } else {
        p.aRx = -0.45 - 0.35 * beat;
        p.aRz = 0.22 + 0.1 * Math.sin(t * 2.1 + s);
        p.aLx = -0.2 - 0.25 * Math.max(0, Math.sin(t * 2.7 + s + 1.7));
        p.aLz = -0.18;
      }
      p.tZ = 0.025 * Math.sin(t * 1.4 + s);
      break;
    case "jelaskan":
      talkHead();
      p.aLx = -0.9 - 0.35 * Math.max(0, Math.sin(t * 3.6 + s)); p.aLz = -0.45 - 0.15 * Math.sin(t * 1.8 + s);
      p.aRx = -0.9 - 0.35 * Math.max(0, Math.sin(t * 3.6 + s + 1.4)); p.aRz = 0.45 + 0.15 * Math.sin(t * 1.8 + s + 1);
      p.tX = 0.05;
      break;
    case "hitung": {
      talkHead();
      const tick = (tau % 0.5) / 0.5;
      p.aRx = -1.65 - 0.18 * Math.sin(tick * Math.PI); p.aRz = 0.28;
      p.aLx = -1.05; p.aLz = 0.42;
      break;
    }
    case "peluk": {
      // Arms open on the way, then wrap round the other person; a slow sway while holding on.
      const k = Easing.easeOutBack(clamp(tau / 0.45), 1.2);
      p.aLx = -1.45 * k; p.aRx = -1.45 * k; p.aLz = 0.55 - 0.25 * k; p.aRz = -0.55 + 0.25 * k;
      p.tX = 0.1 * k; p.hX = 0.06 * k; p.tZ = 0.04 * Math.sin(t * 1.6 + s) * k;
      break;
    }
    case "dada":
      talkHead();
      p.aRx = -1.05; p.aRz = -0.62; p.aLx = -0.25 - 0.25 * beat; p.aLz = -0.3; p.tX = -0.04;
      break;
    case "angkat_bahu": {
      const sh = Math.max(0, Math.sin(tau * 4.2));
      p.aLz = -0.55 - 0.25 * sh; p.aRz = 0.55 + 0.25 * sh; p.aLx = -0.75; p.aRx = -0.75;
      p.bY += 0.03 * sh; p.hZ = 0.14 * Math.sin(tau * 2.1); p.hX = -0.06;
      break;
    }
    case "garuk":
      p.aRx = -2.45; p.aRz = 0.85 + 0.09 * Math.sin(t * 22 + s); p.aLz = -0.12;
      p.hZ = 0.14; p.hX = 0.04 * Math.sin(t * 3 + s);
      break;
    case "silang":
      p.aLx = -1.3; p.aRx = -1.3; p.aLz = 0.78; p.aRz = -0.78; p.tX = -0.04;
      p.hZ = 0.06 * Math.sin(t * 0.9 + s); p.hX = 0.05 * Math.pow(Math.max(0, Math.sin(t * 1.7 + s)), 8);
      break;
    case "tepuk_jidat": {
      const hit = clamp(tau / 0.22);
      p.aRx = -3.05 * Easing.easeOutBack(hit, 1.3); p.aRz = -0.32;
      p.hX = 0.16 * hit; p.tX = 0.08 * hit; p.aLz = -0.25;
      p.hZ = 0.05 * Math.sin(t * 5 + s) * hit;
      break;
    }
    case "pinggang":
      talkHead();
      p.aLz = -0.75; p.aRz = 0.75; p.aLx = 0.32; p.aRx = 0.32; p.tX = -0.05;
      break;
    case "telepon":
      p.aRx = -2.05; p.aRz = 1.05; p.hZ = -0.12; p.hX = 0.05 * Math.sin(t * 6 + s);
      p.aLx = -0.25 - 0.3 * beat; p.aLz = -0.3;
      p.bY += Math.abs(Math.sin(t * 6 + s)) * 0.01;
      break;
    case "intip":
      p.aRx = -2.3; p.aRz = 0.35; p.tX = 0.12;
      p.hY = 0.65 * Math.sin(tau * 1.6); p.hX = 0.06;
      break;
    case "lambai":
      p.aRz = 2.55 + 0.35 * Math.sin(t * 10 + s);
      p.aRx = -0.15;
      p.hZ = 0.08;
      break;
    case "angguk":
      p.hX = 0.24 * Math.max(0, Math.sin(t * 6.5 + s));
      break;
    case "geleng":
      p.hY = 0.38 * Math.sin(t * 7.5 + s);
      p.aLz = -0.25; p.aRz = 0.25;
      break;
    case "tunjuk":
      p.aRx = -1.5; p.aRz = 0.12; p.tX = 0.06;
      break;
    case "pikir":
      p.aRx = -2.2; p.aRz = -0.45; p.hZ = 0.14; p.hX = -0.08; p.aLx = -0.5; p.aLz = 0.6;
      break;
    case "kaget": {
      const pre = tau < 0.12 ? tau / 0.12 : 0;
      p.bY = jumpArc(tau - 0.12, 0.42, 0.2);
      p.sq = tau < 0.12 ? 1 - 0.12 * pre : tau < 0.54 ? 1.08 : tau < 0.7 ? 0.9 : 1;
      p.aLz = -1.2; p.aRz = 1.2; p.aLx = -0.6; p.aRx = -0.6;
      p.tX = -0.12; p.hX = -0.12;
      break;
    }
    case "sedih":
      p.hX = 0.2; p.tX = 0.06; p.aLz = 0.02; p.aRz = -0.02;
      p.hZ = 0.05 * Math.sin(t * 1.3 + s);
      break;
    case "nangis":
      p.aLx = -2.5; p.aRx = -2.5; p.aLz = 0.5; p.aRz = -0.5;
      p.hX = 0.22; p.tX = 0.12;
      p.tZ = 0.04 * Math.sin(t * 16 + s);
      p.bY = Math.abs(Math.sin(t * 8 + s)) * 0.02;
      break;
    case "tertawa":
      p.bY = Math.abs(Math.sin(t * 9 + s)) * 0.05;
      p.hX = -0.2; p.tX = -0.08; p.aLz = -0.4; p.aRz = 0.4; p.aLx = -0.5; p.aRx = -0.5;
      p.tZ = 0.06 * Math.sin(t * 9 + s);
      break;
    case "tertawa_perut": // "ketawa sampai megang perut": both hands on the belly, doubled over, shaking
      p.bY = Math.abs(Math.sin(t * 10 + s)) * 0.04;
      p.aLx = -0.75; p.aRx = -0.75; p.aLz = 0.62; p.aRz = -0.62;
      p.tX = 0.2 + 0.06 * Math.abs(Math.sin(t * 10 + s)); p.hX = -0.25;
      p.tZ = 0.05 * Math.sin(t * 5 + s);
      break;
    case "lompat":
    case "sorak": {
      const cyc = (tau % 0.62) / 0.62;
      p.bY = Math.sin(cyc * Math.PI) * 0.22;
      p.sq = cyc < 0.08 || cyc > 0.92 ? 0.88 : 1.07;
      p.aLz = -2.6 - 0.2 * Math.sin(t * 10); p.aRz = 2.6 + 0.2 * Math.sin(t * 10 + 1);
      p.hX = -0.15;
      break;
    }
    case "joget": {
      const b = t * 6.2 + s;
      p.tZ = 0.16 * Math.sin(b);
      p.aLz = -1.1 - 0.7 * Math.sin(b); p.aRz = 1.1 - 0.7 * Math.sin(b);
      p.aLx = -0.4; p.aRx = -0.4;
      p.lLx = -0.35 * Math.max(0, Math.sin(b)); p.lRx = -0.35 * Math.max(0, -Math.sin(b));
      p.hZ = -0.12 * Math.sin(b); p.hX = 0.08 * Math.abs(Math.sin(b * 2));
      p.bY = Math.abs(Math.sin(b)) * 0.05;
      break;
    }
    case "tepuk": {
      const c = 0.5 + 0.5 * Math.sin(t * 15 + s);
      p.aLx = -1.25; p.aRx = -1.25; p.aLz = 0.15 + 0.3 * c; p.aRz = -0.15 - 0.3 * c;
      p.bY = Math.abs(Math.sin(t * 7.5)) * 0.03; p.hX = -0.06;
      break;
    }
    case "marah":
      p.aLz = -0.7; p.aRz = 0.7; p.aLx = 0.25; p.aRx = 0.25;
      p.tX = 0.1; p.hX = 0.06;
      p.tZ = 0.035 * Math.sin(t * 18 + s);
      p.bY = Math.abs(Math.sin(t * 9)) * 0.02;
      break;
    case "tendang": {
      // anticipation (leg back), strike at 0.42 s, follow-through, settle
      const k = tau;
      if (k < 0.3) { const a = ease(k / 0.3); p.lRx = 0.85 * a; p.tX = -0.05 * a; p.aLz = -0.3 * a - 0.08; p.aRz = 0.5 * a; }
      else if (k < 0.48) { const a = Easing.easeOutCubic((k - 0.3) / 0.18); p.lRx = lerp(0.85, -1.4, a); p.tX = lerp(-0.05, -0.15, a); p.aLz = -0.6; p.aRz = 0.9; p.aRx = 0.5; }
      else { const a = ease(clamp((k - 0.48) / 0.6)); p.lRx = lerp(-1.4, 0, a); p.tX = lerp(-0.15, 0, a); p.aLz = lerp(-0.6, -0.08, a); p.aRz = lerp(0.9, 0.08, a); }
      break;
    }
    case "lari":
    case "jalan": {
      const f = action === "lari" ? 13 : 8.5, amp = action === "lari" ? 0.85 : 0.55;
      p.lLx = amp * Math.sin(t * f); p.lRx = -amp * Math.sin(t * f);
      p.aLx = -amp * 0.9 * Math.sin(t * f); p.aRx = amp * 0.9 * Math.sin(t * f);
      p.bY = Math.abs(Math.sin(t * f)) * (action === "lari" ? 0.08 : 0.04);
      p.tX = action === "lari" ? 0.18 : 0.03;
      break;
    }
    case "jatuh": {
      const a = Easing.easeOutBack(clamp(tau / 0.38), 1.2);
      p.drop = 0.33 * a; p.legFwd = -1.45 * clamp(tau / 0.3);
      p.tX = -0.28 * a; p.aLx = 0.6 * a; p.aRx = 0.6 * a; p.aLz = -0.5 * a; p.aRz = 0.5 * a;
      p.sq = tau > 0.32 && tau < 0.5 ? 0.86 : 1;
      p.hZ = 0.12 * Math.sin(t * 5) * a;
      break;
    }
    // ---- everyday actions said in the lines (each starts on the word that says it) ----
    case "cek_jam": // left wrist up in front of the chest, head down to read the watch
      p.aLx = -1.55; p.aLz = 0.78; p.aRx = -0.9 - 0.1 * Math.max(0, Math.sin(tau * 6)); p.aRz = -0.45;
      p.hX = 0.24; p.hY = 0.22; p.tX = 0.04;
      break;
    case "tatap":
      p.hX = -0.03; p.tX = 0.06; p.hY = 0.25 * Math.sin(Math.min(tau, 0.6) * 2.6);
      p.aLz = -0.12; p.aRz = 0.12;
      break;
    case "makan": { // hand to the mouth again and again, chewing nod
      const bite = Math.max(0, Math.sin(tau * 4.2));
      p.aRx = -1.35 - 0.95 * bite; p.aRz = -0.48; p.aLx = -0.9; p.aLz = 0.42;
      p.hX = 0.06 * Math.sin(t * 9 + s); p.tX = 0.05;
      break;
    }
    case "minum": { // cup to the mouth, head tips back
      const k = Easing.easeOutCubic(clamp(tau / 0.45));
      p.aRx = -1.3 - 1.0 * k; p.aRz = -0.5; p.hX = -0.22 * k; p.tX = -0.04 * k; p.aLz = -0.12;
      break;
    }
    case "baca":
      p.aLx = -1.15; p.aRx = -1.15; p.aLz = 0.36; p.aRz = -0.36; p.hX = 0.26; p.hY = 0.12 * Math.sin(t * 0.9 + s); p.tX = 0.05;
      break;
    case "ketik":
      p.aLx = -0.95 + 0.05 * Math.sin(t * 24 + s); p.aRx = -0.95 + 0.05 * Math.sin(t * 27 + s + 1);
      p.aLz = 0.42; p.aRz = -0.42; p.hX = 0.3; p.tX = 0.07;
      break;
    case "tulis":
      p.aRx = -1.0 + 0.07 * Math.sin(t * 9 + s); p.aRz = -0.3 + 0.06 * Math.cos(t * 9 + s);
      p.aLx = -0.9; p.aLz = 0.42; p.hX = 0.32; p.tX = 0.1;
      break;
    case "ketuk": { // knock-knock-knock in bursts
      const burst = Math.sin(tau * 2.4) > 0 ? Math.max(0, Math.sin(t * 15 + s)) : 0;
      p.aRx = -1.75 + 0.22 * burst; p.aRz = -0.12; p.tX = 0.06 + 0.03 * burst; p.hX = -0.03;
      break;
    }
    case "teriak": // hands cupped at the mouth, leaning in, head up
      p.aLx = -2.25; p.aRx = -2.25; p.aLz = 0.48; p.aRz = -0.48;
      p.tX = 0.12; p.hX = -0.18; p.bY += Math.abs(Math.sin(t * 7 + s)) * 0.025;
      break;
    case "bisik":
      p.aRx = -2.15; p.aRz = -0.72; p.tZ = 0.12; p.hZ = 0.14; p.tX = 0.08; p.aLz = -0.15;
      break;
    case "menguap": { // arms stretch overhead, then sag
      const up = clamp(tau / 0.8) * (1 - clamp((tau - 1.9) / 0.7));
      p.aLz = -2.6 * up - 0.1; p.aRz = 2.6 * up + 0.1; p.aLx = -0.3 * up; p.aRx = -0.3 * up;
      p.hX = -0.28 * up + 0.12 * (1 - up); p.tX = -0.06 * up; p.bY += 0.03 * up;
      break;
    }
    case "gigil": // hugging themselves and shaking
      p.aLx = -1.3; p.aRx = -1.3; p.aLz = 0.85; p.aRz = -0.85; p.hX = 0.14; p.tX = 0.06;
      p.tZ = 0.035 * Math.sin(t * 38 + s); p.hZ = 0.04 * Math.sin(t * 33 + s); p.bY = -0.02;
      break;
    case "jongkok": { // crouch down, arms over the head
      const k = Easing.easeOutBack(clamp(tau / 0.35), 1.1);
      p.drop = 0.28 * k; p.legFwd = -0.7 * k; p.tX = 0.3 * k; p.hX = 0.2 * k;
      p.aLx = -2.6 * k; p.aRx = -2.6 * k; p.aLz = 0.55; p.aRz = -0.55;
      break;
    }
    case "salaman":
      p.aRx = -1.3 + 0.13 * Math.sin(t * 11 + s); p.aRz = -0.22; p.tX = 0.07; p.hX = 0.05; p.aLz = -0.12;
      break;
    case "lempar": { // wind up behind, then throw forward
      if (tau < 0.32) { const a = ease(tau / 0.32); p.aRx = 0.95 * a; p.aRz = 0.35 * a; p.tX = -0.08 * a; p.tZ = 0.06 * a; }
      else { const a = Easing.easeOutCubic(clamp((tau - 0.32) / 0.2)); p.aRx = lerp(0.95, -2.3, a); p.aRz = lerp(0.35, -0.1, a); p.tX = lerp(-0.08, 0.18, a); }
      p.aLx = -0.7; p.aLz = -0.3;
      break;
    }
    case "angkat": { // lift something up with effort
      const k = Easing.easeOutBack(clamp(tau / 0.5), 1.2);
      p.aLx = -2.7 * k; p.aRx = -2.7 * k; p.aLz = 0.2; p.aRz = -0.2; p.hX = -0.12 * k;
      p.sq = 1 - 0.04 * k + 0.02 * Math.sin(t * 20 + s); p.tZ = 0.02 * Math.sin(t * 13 + s);
      break;
    }
    case "dorong": // arms straight out, leaning in, feet braced
      p.aLx = -1.55; p.aRx = -1.55; p.aLz = 0.15; p.aRz = -0.15; p.tX = 0.24 + 0.03 * Math.sin(t * 4 + s);
      p.lLx = -0.3; p.lRx = 0.3; p.hX = -0.05;
      break;
    case "doa": // hands together in front of the face, head bowed
      p.aLx = -1.8; p.aRx = -1.8; p.aLz = 0.75; p.aRz = -0.75; p.hX = 0.2; p.tX = 0.03;
      break;
    case "foto": // hands up framing the face (a phone held up)
      p.aLx = -1.95; p.aRx = -1.95; p.aLz = 0.32; p.aRz = -0.32; p.hZ = 0.1; p.hX = -0.04;
      break;
    case "endus": // sniffing the air, fanning the nose
      p.hX = -0.12 + 0.06 * Math.sin(t * 9 + s); p.tX = 0.1; p.hY = 0.2 * Math.sin(tau * 1.5);
      p.aRx = -2.15 + 0.15 * Math.sin(t * 8 + s); p.aRz = -0.62; p.aLz = -0.12;
      break;
    case "cari": // hand over the eyes, looking round, leaning forward
      p.aRx = -2.6; p.aRz = 0.22; p.tX = 0.16; p.hY = 0.55 * Math.sin(tau * 1.4); p.hX = 0.08;
      p.aLx = -0.4; p.aLz = -0.2;
      break;
    case "kasih": { // hand something over
      const k = Easing.easeOutBack(clamp(tau / 0.4), 1.4);
      p.aRx = -1.4 * k; p.aRz = -0.15; p.tX = 0.08 * k; p.hX = 0.05 * k; p.aLz = -0.15;
      break;
    }
    case "masak": // stirring
      p.aRx = -1.2 + 0.1 * Math.cos(t * 5 + s); p.aRz = -0.3 + 0.2 * Math.sin(t * 5 + s);
      p.aLx = -0.8; p.aLz = 0.35; p.hX = 0.2; p.tX = 0.06;
      break;
    case "tutup_telinga":
      p.aLx = -2.05; p.aLz = -1.05; p.aRx = -2.05; p.aRz = 1.05; p.hX = 0.12; p.hY = 0.2 * Math.sin(t * 6 + s);
      p.tX = 0.05;
      break;
    case "tekan": { // poke a button or switch
      const poke = Math.max(0, Math.sin(tau * 5));
      p.aRx = -1.6 - 0.05 * poke; p.aRz = 0.05; p.tX = 0.06 + 0.05 * poke; p.aLz = -0.15;
      break;
    }
    case "pukul": { // punch forward
      const hit = Math.pow(Math.max(0, Math.sin(tau * 6)), 3);
      p.aRx = -1.1 - 0.5 * hit; p.aRz = -0.1; p.aLx = -1.2; p.aLz = 0.5; p.tX = 0.05 + 0.12 * hit; p.tZ = -0.06 * hit;
      break;
    }
    case "sapu": // sweeping side to side
      p.aLx = -0.75; p.aRx = -0.75; p.aLz = 0.3 + 0.3 * Math.sin(t * 4 + s); p.aRz = -0.3 + 0.3 * Math.sin(t * 4 + s);
      p.tZ = 0.08 * Math.sin(t * 4 + s); p.tX = 0.12; p.hX = 0.12;
      break;
    case "pungut": { // bend down and pick something up, then straighten
      const k = Math.sin(clamp(tau / 1.2) * Math.PI);
      p.tX = 0.55 * k; p.drop = 0.12 * k; p.aRx = -0.6 - 0.4 * k; p.aRz = -0.2; p.hX = 0.15 * k; p.aLz = -0.2;
      break;
    }
    case "dengar":
    default:
      // A listener is never frozen: weight shifts, occasional nods, and a variant stance per line.
      p.hX = 0.07 * Math.pow(Math.max(0, Math.sin(t * 1.6 + s * 3)), 12);
      p.hZ = 0.035 * Math.sin(t * 0.8 + s);
      p.tZ = 0.02 * Math.sin(t * 0.55 + s);
      if (v % 5 === 1) { p.aLx = -1.3; p.aRx = -1.3; p.aLz = 0.78; p.aRz = -0.78; }
      else if (v % 5 === 2) { p.aLz = -0.75; p.aRz = 0.75; p.aLx = 0.32; p.aRx = 0.32; }
      else if (v % 5 === 3) p.hX = 0.12 * Math.pow(Math.max(0, Math.sin(t * 2.6 + s)), 4);
      else if (v % 5 === 4) { p.aRx = -2.0; p.aRz = -0.45; p.hZ = 0.1; p.aLx = -0.9; p.aLz = 0.55; }
  }
  return p;
}

const KEYS = ["bY", "aLx", "aLz", "aRx", "aRz", "lLx", "lRx", "tX", "tZ", "hX", "hY", "hZ", "drop", "legFwd", "sq"];
const DEF = { aLz: -0.08, aRz: 0.08, sq: 1 };
function mixPose(a, b, k) {
  const o = {};
  for (const key of KEYS) o[key] = lerp(a[key] ?? DEF[key] ?? 0, b[key] ?? DEF[key] ?? 0, k);
  return o;
}

const EYE_SIGN = -1;
const TIME_GRADES3 = { malam: { temperature: -0.16, exposure: -0.05 }, sore: { temperature: 0.12 }, pagi: { temperature: 0.03, exposure: 0.03 } };
function hashStr(str) {
  let h = 7;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export async function createAnim3D(stage, tl, { preview = false } = {}) {
  // Animation style pack (a skill's look: lens, depth of field, ink lines, grade, camera moves); see app/styles.py PACKS.
  const PK = tl.options?.direction?.paket || {};
  OUTLINE.enabled = tl.options?.outline !== false && PK.garis !== false;
  if (PK.garisWarna) OUTLINE.color = PK.garisWarna;
  const qp = new URLSearchParams(location.search);
  // hq (default): soft PBR shading, Khronos PBR Neutral tone mapping, soft shadows, ambient occlusion and depth of field,
  // the look of the reference shorts. The server turns it off (hq=0) only when rendering falls back to the CPU.
  const HQ = qp.get("hq") !== "0";
  QUALITY.smooth = HQ;
  if (HQ) OUTLINE.thickness = 0.012;
  OUTLINE.thickness *= PK.garisTebal || 1;
  const aa = qp.get("aa") !== "0";
  const renderer = new THREE.WebGLRenderer({ antialias: aa && !HQ, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(preview ? Math.min(window.devicePixelRatio || 1, 0.6) : window.devicePixelRatio || 1);
  renderer.setSize(stage.W, stage.H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = qp.get("shadow") !== "0";
  renderer.shadowMap.type = HQ ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  if (HQ) {
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
  }
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  stage.glContainer.appendChild(renderer.domElement);
  // Real colour grading of the 3D layer (look + video-style recipe + time of day); the 2D tint is not needed then.
  const grader = qp.get("grade") === "0" ? () => {} : createGrader(renderer.domElement);
  tl._gradedGL = true;

  const scene = new THREE.Scene();
  const portrait = stage.isPortrait;
  // A narrow lens (fov < 1) is the telephoto "miniature" look; the framing code keeps the same shot sizes.
  const vfov = (portrait ? 50 : 32) * clamp(PK.lensa || 1, 0.6, 1.2);
  const camera = new THREE.PerspectiveCamera(vfov, stage.W / stage.H, 0.1, 120);
  const tanV = Math.tan(THREE.MathUtils.degToRad(vfov / 2));
  const tanH = tanV * (stage.W / stage.H);

  // Ordinary townspeople only (Kenney d = crash-test dummy, g/h = robots, l = zombie, o = orc, p = pirate, r = ninja).
  const EXTRA_LETTERS = ["b", "e", "k", "f", "c", "i", "q", "j"];
  // Scene-object library: only the models this story uses are loaded.
  const LIB = (await (await fetch("/player/objects.json")).json()).objects;
  const libModels = [...new Set(tl.scenes.flatMap((sc) => sc.objects || []).concat(tl.lines.map((l) => l.prop)).map((id) => LIB[id]?.model).filter(Boolean))];
  await preloadKit([...KIT_MANIFEST, ...libModels, ...EXTRA_LETTERS.map((l) => `blocky-characters/character-${l}`)]);
  const sets = new Map();
  const setKey = (sc) => `${sc.location}|${sc.time || "siang"}|${(sc.objects || []).join(",")}`;
  tl.scenes.forEach((sc, i) => {
    const key = setKey(sc);
    if (!sets.has(key)) {
      const s = buildSet(sc.location, { time: sc.time, objects: sc.objects || [], seed: i, lib: LIB });
      s.group.visible = false;
      scene.add(s.group);
      sets.set(key, s);
    }
  });

  // Extras (figuran): a shared pool of background passers-by, re-placed in every outdoor scene.
  const maxExtras = Math.min(8, Math.max(0, ...tl.scenes.map((sc) => (sc.extras >= 0 ? sc.extras : 3))));
  // Passers-by are animated CC0 Kenney blocky characters (real walk cycles), distinct from the speaking cast.
  const extras = EXTRA_LETTERS.slice(0, Math.min(8, maxExtras)).map((letter, i) => {
    const ch = blockyCharacter(letter, 1.95);
    ch.root.visible = false;
    scene.add(ch.root);
    return ch;
  });
  const chars = new Map();
  let seedN = 1;
  for (const [id, c] of Object.entries(tl.characters || {})) {
    const ch = createCharacter(c.look || {}, c.seed || seedN * 97);
    ch.id = id;
    ch.seed = seedN++;
    ch.root.visible = false;
    scene.add(ch.root);
    chars.set(id, ch);
  }

  // Real shadows: every solid mesh casts and receives; outlines (shader) and transparent decals do not.
  // Only small things cast (people, props, cars, trees); walls/buildings just receive, keeping the shadow pass cheap.
  scene.updateMatrixWorld(true);
  const ws = new THREE.Vector3();
  scene.traverse((m) => {
    if (!m.isMesh || m.material.isShaderMaterial || m.material.transparent) return;
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    m.getWorldScale(ws);
    m.castShadow = m.geometry.boundingSphere.radius * Math.max(ws.x, ws.y, ws.z) < 2.2;
    m.receiveShadow = true;
  });

  // Outdoor scenes get a real sky (gradient, clouds, stars, moon) instead of a flat colour.
  const sky = tl.scenes.some((sc) => sets.get(setKey(sc))?.outdoor) ? createSky({ seed: 3 + (tl.title || "").length }) : null;
  if (sky) scene.add(sky.root);
  // Visual effects: weather per scene and one-shots per line; the camera joins the scene for screen flashes.
  scene.add(camera);
  const vfx = createVFX(scene, camera);
  const fogObj = new THREE.Fog("#888888", 7, 26);

  // Post-processing (hq): ambient occlusion grounds people and props (contact shadows under cups, feet, chairs) and a
  // gentle depth of field keeps the speaker sharp against a softly blurred background.
  const lastLook = new THREE.Vector3(0, 1.2, 0);
  const lookAt0 = camera.lookAt.bind(camera);
  camera.lookAt = (x, y, z) => { if (x.isVector3) lastLook.copy(x); else lastLook.set(x, y, z); lookAt0(x, y, z); };
  let composer = null, bokeh = null;
  if (HQ) {
    const pr = renderer.getPixelRatio();
    const pw = Math.round(stage.W * pr), ph = Math.round(stage.H * pr);
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(pw, ph, { type: THREE.HalfFloatType, samples: aa ? 4 : 0 }));
    composer.addPass(new RenderPass(scene, camera));
    const ao = new GTAOPass(scene, camera, preview ? pw >> 1 : pw, preview ? ph >> 1 : ph);
    ao.blendIntensity = 1;
    if (qp.get("ao") === "dbg") ao.output = GTAOPass.OUTPUT.Denoise;
    ao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.6, thickness: 2, scale: 1.6, samples: preview ? 8 : 16 });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: preview ? 8 : 16 });
    // Sprites, particles and see-through decals (fireflies, rain, face planes) would show up as solid squares in the
    // depth/normal passes of AO and depth of field (black boxes in the picture): hide them while those passes draw.
    const hidden = [];
    const hideFx = () => scene.traverse((o) => {
      if (o.visible && (o.isSprite || o.isPoints || (o.isMesh && o.material && o.material.transparent && !o.material.depthWrite))) { hidden.push(o); o.visible = false; }
    });
    const showFx = () => { for (const o of hidden) o.visible = true; hidden.length = 0; };
    const ov = ao.overrideVisibility.bind(ao), rv = ao.restoreVisibility.bind(ao);
    ao.overrideVisibility = () => { ov(); hideFx(); };
    ao.restoreVisibility = () => { showFx(); rv(); };
    composer.addPass(ao);
    bokeh = new BokehPass(scene, camera, { focus: 4, aperture: 0.0022, maxblur: 0.0075 });
    const bokehRender = bokeh.render.bind(bokeh);
    bokeh.render = (...a) => { hideFx(); try { bokehRender(...a); } finally { showFx(); } };
    composer.addPass(bokeh);
    composer.addPass(new OutputPass());
  }

  // hand props, one object per prop + label text
  const propObjs = new Map();
  for (const l of tl.lines) {
    if (!l.prop) continue;
    const key = `${l.prop}|${l.propText || ""}`;
    if (!propObjs.has(key)) {
      const o = createProp(l.prop, l.propText || "", LIB);
      if (!o) continue;
      o.visible = false;
      scene.add(o);
      propObjs.set(key, o);
    }
    l._propKey = key;
  }
  // A line heard over the phone is staged on the listener (holding the phone), not on the absent caller.
  const who = (l) => (l.remote ? l.actor : l.char || l.actor) || null;

  // ---------- precompute per scene ----------
  const scenes = tl.scenes.map((sc, si) => {
    const set = sets.get(setKey(sc));
    const cast = (sc.cast || []).filter((id) => chars.has(id)).slice(0, set.slots.length);
    const slots = {};
    const lines = tl.lines.filter((l) => l.scene === si).sort((a, b) => a.start - b.start);
    // A slot deep in the set (behind a counter or table) goes to whoever moves and handles things least
    // (the shopkeeper), never to someone who walks in, crosses the room or holds a prop up to the camera.
    const busy = (id) => lines.reduce((n, l) => n + (who(l) === id ? 1 + (l.move || ["masuk", "keluar", "lari", "jalan"].includes(l.action) ? 4 : 0) + (l.prop ? 3 : 0) : 0), 0);
    const order = [...cast];
    set.slots.slice(0, cast.length).forEach((sl, i) => {
      if (sl.z > -1.5 || sl.seated) return;
      let best = i;
      for (let j = 0; j < order.length; j++) {
        if (set.slots[j].z > -1.5 && busy(order[j]) < busy(order[best])) best = j;
      }
      [order[i], order[best]] = [order[best], order[i]];
    });
    order.forEach((id, i) => (slots[id] = set.slots[i]));
    // Someone who walks up to another person in this scene ("segera menuju Aleh") starts across the room, so the walk
    // is a real one; standing next to them already only made them shuffle on the spot.
    for (const l of lines) {
      const id = who(l), tg = l.target && slots[l.target] ? l.target : null;
      const walks = l.move === "mendekat" || (l.acts || []).some((a) => a.a === "jalan") || l.action === "jalan";
      if (!walks || !id || !slots[id] || slots[id].seated) continue;
      const other = tg || order.find((o) => o !== id);
      if (!other || Math.abs(slots[other].x - slots[id].x) > 1.9) continue;
      const side = slots[id].x >= slots[other].x ? 1 : -1;
      slots[id] = { ...slots[id], x: slots[other].x + side * 2.3, z: slots[id].z + 0.35, rot: -side * 0.6 };
      break;
    }
    // Sitting down outdoors: that person's slot becomes a seat with a bench under it, for this scene only.
    let benches = null;
    for (const id of sc.sit || []) {
      if (!slots[id] || slots[id].seated) continue;
      slots[id] = { ...slots[id], seated: true };
      benches = benches || new THREE.Group();
      benches.add(benchFor(slots[id]));
    }
    // Asleep in their room: a bed beside their spot, on the outer side so it does not run into the others.
    const beds = {};
    if (sc.location === "kamar" || sc.location === "rumah_sakit") {
      for (const l of lines) for (const id of l.sleep || []) {
        if (beds[id] || !slots[id]) continue;
        const side = slots[id].x < 0 ? -1 : 1;
        // beside their standing spot (out of bed they stand next to it, not inside it)
        beds[id] = { x: slots[id].x + side * 1.55, z: slots[id].z - 0.1 };
        benches = benches || new THREE.Group();
        benches.add(bedFor(beds[id].x, beds[id].z));
      }
    }
    if (benches) { benches.visible = false; scene.add(benches); }
    // Things carried for the whole scene (an umbrella in the rain, a bag), not only on the line that names them.
    const carry = {};
    for (const l of lines) if (CARRIED.has(l.prop) && who(l) && l._propKey && !carry[who(l)]) carry[who(l)] = l._propKey;
    const enter = {}, exit = {}, runIn = {};
    for (const l of lines) {
      // Narration can bring someone in too ("Lalu langkah kecil..." with the arriving person as actor).
      const w = l.char || l.actor;
      if ((l.action === "masuk" || l.arrive) && w && enter[w] === undefined) {
        enter[w] = l.start;
        if (l.action === "lari") runIn[w] = true;
      }
      if (l.action === "keluar" && w) exit[w] = l.start;
      for (const a of l.acts || []) if (a.a === "keluar" && w) exit[w] = Math.max(l.start, actTime(l, a.w) - 0.1);
    }
    const kicks = lines.filter((l) => l.action === "tendang" && slots[l.char]);
    // Weather stays outside: rain, snow, falling leaves and fog are dropped for indoor sets (a hospital ward in the rain).
    const effects = set.outdoor ? sc.effects : (sc.effects || []).filter((e) => !["hujan", "salju", "daun", "kabut"].includes(e));
    return { ...sc, effects, index: si, set, cast, slots, lines, enter, exit, runIn, kicks, benches, carry, beds };
  });

  // ---------- things the words make move: vehicles (line.drive) ----------
  // "Angkot lewat" drives past on the word, "datang" pulls in and stays, "pergi" drives off, "Gue kejar" slows down
  // near the person and speeds off while they run after it. Outside these lines the vehicle is parked where the set put it.
  const LANE_X = 15;
  for (const sc of scenes) {
    sc.drives = [];
    const bd = sc.set.backdrop;
    for (const l of sc.lines) {
      const d = l.drive, obj = d && sc.set.placed[d.o];
      if (!obj) continue;
      if (!obj.userData.base) obj.userData.base = { p: obj.position.clone(), r: obj.rotation.y };
      const tv = actTime(l, d.w);
      const spec = { obj, l, m: d.m, tv, lane: bd?.road ? 3.7 : bd ? bd.z - 1.3 : -1.4 };
      // Each move carries on from where the last one left the vehicle (a bus that pulled in drives off from there).
      const prev = [...sc.drives].reverse().find((q) => q.obj === obj);
      const at = prev ? prev.x1 : null, here = at !== null && Math.abs(at) < 9;
      const from = at === null ? -LANE_X : here ? at : at > 0 ? LANE_X : -LANE_X;
      if (d.m === "lewat") Object.assign(spec, { t0: tv - 1.5, t1: tv + 1.5, x0: here ? at : from, x1: (here ? at : from) > 0 ? -LANE_X : LANE_X });
      else if (d.m === "kejar") Object.assign(spec, here ? { t0: tv - 0.1, tm: tv + 0.15, t1: tv + 3.8, x0: at, xm: at, x1: LANE_X + 6 }
        : { t0: Math.max(l.start - 0.3, tv - 1.8), tm: tv + 0.25, t1: tv + 3.8, x0: from, xm: 1.6, x1: LANE_X + 6 });
      else if (d.m === "datang") Object.assign(spec, here ? { t0: tv, t1: tv + 0.01, x0: at, x1: at } : { t0: tv - 0.8, t1: tv + 1.6, x0: from, x1: from > 0 ? -3.2 : 3.2 });
      else Object.assign(spec, { t0: tv, t1: tv + 2.6, x0: at, x1: (at ?? 0) < 0 ? -LANE_X - 4 : LANE_X + 4 });
      spec.dir = spec.x1 !== spec.x0 && spec.x0 !== null ? Math.sign(spec.x1 - spec.x0) : prev?.dir ?? 1;
      sc.drives.push(spec);
      // The camera shows the road with the person watching: the vehicle crosses that frame (pulls in / drives off in it).
      if (d.m !== "kejar") {
        const id = who(l);
        const subj = id && (sc.cast || []).includes(id) ? [id] : [];
        l._follow = { t0: Math.max(l.start, spec.t0 - 0.3), subjects: subj, yaw: -0.55, elev: 0.36, vehicle: true,
          extra: [(t, pts) => new THREE.Vector3(pts[0] ? pts[0].x + 1.2 : 0, 1.0, spec.lane),
            ...(d.m === "lewat" ? [] : [(t, pts) => new THREE.Vector3(clamp(obj.position.x, (pts[0]?.x ?? 0) - 4, (pts[0]?.x ?? 0) + 4), 1.4, obj.position.z)])] };
      }
    }
  }
  function vehicleX(d, t) {
    const from = d.x0 ?? d.obj.userData.base.p.x;
    if (t <= d.t0) return { x: from, moving: false };
    if (t >= d.t1) return { x: d.x1, moving: false };
    if (d.m === "kejar") {
      if (t < d.tm) return { x: lerp(from, d.xm, Easing.easeOutQuad(clamp((t - d.t0) / (d.tm - d.t0)))), moving: true };
      return { x: lerp(d.xm, d.x1, clamp((t - d.tm) / (d.t1 - d.tm)) ** 2), moving: true };
    }
    const u = clamp((t - d.t0) / (d.t1 - d.t0));
    const k = d.m === "datang" ? Easing.easeOutQuad(u) : d.m === "pergi" ? u * u : u;
    return { x: lerp(from, d.x1, k), moving: true };
  }
  const movedObjs = new Set();
  function updateMovers(sc, t) {
    for (const o of movedObjs) { o.position.copy(o.userData.base.p); o.rotation.y = o.userData.base.r; }
    movedObjs.clear();
    const now = new Map();
    for (const d of sc.drives) if (!now.has(d.obj) || d.t0 <= t) now.set(d.obj, d);
    for (const [obj, d] of now) {
      movedObjs.add(obj);
      const { x } = vehicleX(d, t);
      const parked = d.m === "pergi" && d.x0 === null && t <= d.t0;
      obj.position.set(x, obj.position.y, parked ? obj.userData.base.p.z : d.lane);
      obj.rotation.y = parked ? obj.userData.base.r : d.dir * Math.PI / 2;
      // a little body bounce while driving
      obj.position.y = obj.userData.base.p.y + (t > d.t0 && t < d.t1 ? Math.abs(Math.sin(t * 14)) * 0.025 : 0);
    }
    for (const g of sc.gates || []) {
      let x = g.evs[0].m === "tutup" ? GATE_OPEN : 0;
      for (const e of g.evs) {
        if (t < e.t) break;
        x = lerp(x, e.m === "tutup" ? 0 : GATE_OPEN, ease(clamp((t - e.t) / GATE_SLIDE)));
      }
      g.leaf.position.x = x;
    }
  }
  const GATE_OPEN = 2.5, GATE_SLIDE = 1.3;

  // Where everyone stands in this frame (set by updateCharacters, read by the camera and the effects).
  const curPos = new Map();
  window.__CURPOS = curPos; // read by tools/audit_motion.mjs
  let curPosScene = null;
  function headPos(id, sc) {
    const ch = chars.get(id), sl = sc.slots[id];
    if (!ch || !sl) return null;
    const p = curPosScene === sc ? curPos.get(id) : null;
    if (p && p.gone) return null; // ran off: not framed any more
    if (p && p.lying) return p.lying.head.clone();
    if (p) return new THREE.Vector3(p.x, p.seated ? ch.seatedHeadCenter : ch.headCenter, p.z);
    return new THREE.Vector3(sl.x, sl.seated ? ch.seatedHeadCenter : ch.headCenter, sl.z);
  }

  // ---------- blocking: people really walk and run to a new spot (never on the spot) ----------
  const SPEED = { walk: 1.25, run: 3.0 };
  const MOVE_OF = (l) => l.move || (l.action === "lari" ? "lari" : l.action === "jalan" ? "mendekat" : "");
  function buildTracks(sc) {
    const pos = {}, tracks = {};
    for (const id of sc.cast) { pos[id] = { x: sc.slots[id].x, z: sc.slots[id].z }; tracks[id] = []; }
    // A walking lane in front of the furniture: seated people step out to it, so nobody walks through a table.
    const laneZ = Math.max(0.7, ...sc.cast.map((id) => sc.slots[id].z + 0.55));
    const halfW = portrait ? 2.1 : 2.8;
    // The camera looks along -z, so someone standing in front of another person hides them even a metre apart:
    // keep people ≥1.15 m apart sideways (the chibi head is ≈0.9 m wide) unless they are far apart in depth.
    const clash = (o, id, p) => o !== id && Math.abs(pos[o].x - p.x) < 1.15 && Math.abs(pos[o].z - p.z) < 1.6;
    // The free spot nearest to where they want to go, inside the stage; a step forward when the row is full.
    const keepApart = (id, p) => {
      const want = clamp(p.x, -halfW, halfW);
      for (const dz of [0, 0.7]) {
        let best = null;
        for (let x = -halfW; x <= halfW + 1e-6; x += 0.1) {
          const q = { x, z: p.z + dz };
          if (sc.cast.some((o) => clash(o, id, q))) continue;
          if (!best || Math.abs(x - want) < Math.abs(best.x - want)) best = q;
        }
        if (best) return best;
      }
      return { x: want, z: p.z };
    };
    const go = (id, t0, to, mode, until) => {
      const from = { ...pos[id] };
      const pts = [from];
      // The lane in front is only for getting out from behind furniture (seated) or round someone in the way;
      // otherwise people step straight across, so they do not end up with their back to the camera.
      const inWay = sc.cast.some((o) => {
        if (o === id) return false;
        const dx = to.x - from.x, dz = to.z - from.z, L2 = dx * dx + dz * dz || 1;
        const u = clamp(((pos[o].x - from.x) * dx + (pos[o].z - from.z) * dz) / L2);
        return Math.hypot(from.x + dx * u - pos[o].x, from.z + dz * u - pos[o].z) < 0.7;
      });
      const useLane = sc.slots[id].seated || inWay || Object.values(sc.slots).some((q) => q.seated && Math.abs(q.z - from.z) < 0.4);
      if (useLane && Math.abs(from.z - laneZ) > 0.25) pts.push({ x: from.x, z: laneZ });
      if (useLane && Math.abs(to.z - laneZ) > 0.25) pts.push({ x: to.x, z: laneZ });
      pts.push(to);
      let len = 0;
      for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      if (len < 0.2) return;
      const standUp = sc.slots[id].seated && from.x === sc.slots[id].x && from.z === sc.slots[id].z ? 0.35 : 0;
      let speed = SPEED[mode];
      const avail = Math.max(0.8, until - t0 - standUp - 0.1);
      if (len / speed > avail) speed = Math.min(mode === "run" ? 4.5 : 2.2, len / avail);
      tracks[id].push({ t0: t0 + standUp, t1: t0 + standUp + len / speed, pts, len, mode });
      pos[id] = { x: to.x, z: to.z };
    };
    // Every move, including the ones said mid-line ("…lalu lari"), starts on its word.
    const evs = [];
    const gate = sc.set.placed.gerbang?.userData.leaf ? sc.set.placed.gerbang : null;
    const visited = new Set();
    sc.lines.forEach((l, i) => {
      const end = i + 1 < sc.lines.length ? sc.lines[i + 1].start : sc.end;
      const id = who(l);
      if (l.gate && gate && id && sc.slots[id]) { evs.push({ l, i, start: l.start + 0.1, mv: "gerbang", end }); return; }
      // "Angkot lewat. Gue kejar.": the run starts on "kejar", after the vehicle.
      if (l.drive?.m === "kejar" && id && sc.slots[id]) { evs.push({ l, i, start: actTime(l, l.drive.w) + 0.1, mv: "lari", end, own: true, chase: true }); return; }
      const own = MOVE_OF(l);
      const acts = (l.acts || []).map((a) => ({ t: Math.max(l.start, actTime(l, a.w) - 0.1), a: a.a }));
      // the move starts on the word that says it ("... minum sambil lari" runs on "lari", not at the start of the line)
      const late = acts.find((a) => own && MOVE_ACT[a.a] === own) || (!l.move && acts.find((a) => a.a === l.action && MOVE_ACT[a.a]));
      if (own) evs.push({ l, i, start: late ? late.t : l.start, mv: own, end, own: true });
      for (const a of acts) {
        if (!MOVE_ACT[a.a] || (own && late && a === late) || (own && !late && a.a === l.action)) continue;
        evs.push({ l, i, start: a.t, mv: MOVE_ACT[a.a], end });
      }
      if (own || acts.some((a) => MOVE_ACT[a.a]) || !id || !sc.slots[id] || l.remote || sc.slots[id].seated || l.drive) return;
      // The thing this line is about (named, placed in the set): the person goes over to it instead of the picture
      // cutting to the object alone ("Gue buka kulkas" - Dimas walks to the fridge).
      const kind = LIB[l.focus]?.kind;
      // only when the line does something with it (or narrates it): a question about "telur di kulkas" stays put
      const handles = (l.acts || []).some((a) => OWN_GRIP.has(a.a) || HANDS.has(a.a)) || OWN_GRIP.has(l.action) || HANDS.has(l.action);
      if (handles && l.focus && sc.set.placed[l.focus] && (kind === "small" || kind === "mid") && !visited.has(id + l.focus)) {
        visited.add(id + l.focus);
        evs.push({ l, i, start: l.start + 0.15, mv: "benda", end });
        return;
      }
      // Talking is not standing still: every few lines (and on strong feelings) the speaker takes a step toward the
      // listener (away when scared or ashamed), like the people in the reference shorts.
      const strong = ["marah", "kaget", "senang", "bangga", "takut", "malu", "sedih"].includes(l.emotion);
      if (l.char && sc.cast.length > 1 && l.end - l.start > 1.8 && (strong || i % 3 === 1 || ["tunjuk", "jelaskan", "kasih"].includes(l.action)))
        evs.push({ l, i, start: l.start + 0.2, mv: "langkah", end });
    });
    evs.sort((a, b) => a.start - b.start);
    evs.forEach(({ l, i, start: t0, mv, end, own, chase }) => {
      const id = who(l);
      if (mv === "bareng") {
        // Walking somewhere together: everyone side by side toward the camera for the whole line, the camera backing
        // away in front of them (walk-and-talk).
        sc.cast.forEach((o, k) => go(o, t0 + 0.08 * k, { x: pos[o].x * 0.85 + 0.5, z: Math.min(pos[o].z + 2.6, laneZ + 2.4) }, "walk", end));
        l._follow = { t0, subjects: [...sc.cast], yaw: 0.18 };
        return;
      }
      if (!mv || !id || !pos[id]) return;
      const others = sc.cast.filter((o) => o !== id);
      const prev = prevSpeakerOf(sc, i);
      const tg = l.target && pos[l.target] && l.target !== id ? l.target : prev && prev !== id ? prev : others[0] || null;
      const me = pos[id];
      if (mv === "gerbang") {
        // Pushing the gate along its rail: walk to its end, then slide it with the arms out until it is shut (or open).
        const closing = l.gate.m === "tutup";
        const gx = gate.position.x, gz = gate.position.z + 0.55;
        const hx0 = closing ? gx + GATE_OPEN + 1.4 : gx - 1.4, hx1 = closing ? gx + 1.4 : gx + GATE_OPEN - 1.4;
        go(id, t0, { x: hx0, z: gz }, "walk", end);
        const last = tracks[id][tracks[id].length - 1];
        const ts = Math.max(last ? last.t1 + 0.1 : t0, actTime(l, l.gate.w));
        tracks[id].push({ t0: ts, t1: ts + GATE_SLIDE, pts: [{ x: hx0, z: gz }, { x: hx1, z: gz }], len: Math.abs(hx1 - hx0), mode: "walk", push: true });
        pos[id] = { x: hx1, z: gz };
        (sc.gates ||= [{ leaf: gate.userData.leaf, evs: [] }])[0].evs.push({ m: l.gate.m, t: ts });
        const gc = new THREE.Vector3(gx + 0.6, 1.0, gate.position.z);
        l._follow = { t0: l.start, subjects: [id], extra: [() => gc], yaw: 0.3 };
        return;
      }
      if (mv === "benda") {
        const o = sc.set.placed[l.focus];
        const wp = o.getWorldPosition(new THREE.Vector3());
        const spot = keepApart(id, { x: clamp(wp.x, -halfW, halfW) + (wp.x > 0 ? -0.5 : 0.5), z: Math.min(wp.z + 0.85, laneZ) });
        if (Math.hypot(spot.x - me.x, spot.z - me.z) < 0.8) return;
        go(id, t0, spot, "walk", end);
        const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
        // seen from the thing's side, so the face shows while they walk up to it
        l._follow = { t0: l.start, subjects: [id], extra: [() => c], yaw: wp.x > me.x ? 0.8 : -0.8 };
        return;
      }
      if (mv === "langkah") {
        if (!tg || !pos[tg]) return;
        const away = ["takut", "malu", "sedih"].includes(l.emotion);
        const dx = pos[tg].x - me.x, sgn = dx >= 0 ? 1 : -1;
        let nx = away ? me.x - sgn * 0.5 : Math.abs(dx) > 1.7 ? me.x + sgn * Math.min(0.6, Math.abs(dx) - 1.35) : me.x - sgn * 0.35;
        const nz = clamp(me.z + (away ? -0.15 : 0.25), sc.slots[id].z - 0.3, laneZ);
        go(id, t0, keepApart(id, { x: nx, z: nz }), "walk", Math.min(end, t0 + 1.4));
        return;
      }
      // A real run (narration "gue lari ...", or after a vehicle): a long dash across and out of the set, the camera
      // running alongside, instead of a one-second hop; the next shot finds them back on their spot.
      // In dialogue only when the speaker runs off for good ("Siap, Bu! ... lalu lari ke warung!").
      const leaves = l.char && !sc.lines.slice(i + 1).some((m) => who(m) === id);
      // someone arriving on this line runs in (sc.runIn), they do not dash straight out again
      if (l.arrive && !chase && (mv === "lari" || mv === "mendekat")) return;
      if (mv === "lari" && !l.target && (!l.char || chase || leaves)) {
        if (l._dashed) return; // one dash per line (the line's own move and its "lari" word are the same run)
        l._dashed = true;
        const dir = chase ? 1 : me.x > 0.1 ? -1 : 1;
        const far = sc.set.outdoor ? halfW + 4.8 : halfW + 2.6;
        const from = { x: me.x, z: me.z };
        // chasing a vehicle: out onto its lane, right behind it (never on the far side of it from the camera)
        const rz = chase ? (sc.drives.find((d) => d.l === l)?.lane ?? laneZ - 1.3) + 1.3 : laneZ;
        go(id, t0, { x: dir * far, z: rz }, "run", end);
        const last = !sc.lines.slice(i + 1).some((m) => who(m) === id);
        if (last && !chase) {
          // ran off for good: out of the scene once the line ends (never back on their spot)
          (sc.gone ||= {})[id] = end;
          pos[id] = { x: dir * far, z: rz };
        } else {
          tracks[id].push({ t0: end, t1: end + 0.001, pts: [{ x: dir * far, z: rz }, from], len: 0.001, mode: "run" });
          pos[id] = from;
        }
        const veh = chase && sc.set.placed[l.drive.o];
        l._follow = { t0: Math.max(l.start, t0 - (chase ? 1.6 : 0.2)), subjects: [id], yaw: dir * (chase ? 1.0 : 0.4), elev: chase ? 0.2 : 0.11, vehicle: !!chase,
          extra: veh ? [(t, pts) => pts[0] && new THREE.Vector3(clamp(veh.position.x, pts[0].x - 4, pts[0].x + 4.5), 1.2, veh.position.z)] : [] };
        if (own) { l._mv = mv; l._tg = null; }
        return;
      }
      if (own) { l._mv = mv; l._tg = tg; }
      if (mv === "mondar_mandir") {
        // Pacing stays clear of the neighbours so nobody walks in front of a face.
        const gap = Math.min(9, ...others.map((o) => Math.abs(pos[o].x - me.x)));
        tracks[id].push({ pace: true, t0, t1: Math.max(t0 + 2, end - 0.2), x: me.x, z: Math.max(me.z, laneZ - 0.15), amp: clamp(gap - 1.2, 0.3, 0.75) });
        return;
      }
      if (mv === "kejar" && tg) {
        const dir = pos[tg].x >= me.x ? 1 : -1;
        go(tg, t0 + 0.1, { x: dir * halfW, z: laneZ }, "run", end);
        go(id, t0 + 0.35, keepApart(id, { x: dir * (halfW - 0.85), z: laneZ }), "run", end);
        return;
      }
      let to;
      if (mv === "lari") to = { x: (me.x > 0.1 ? -1 : 1) * halfW * 0.85, z: laneZ };
      else if (mv === "ke_tengah") to = { x: 0, z: laneZ - 0.1 };
      else if (mv === "menjauh") {
        const away = tg ? (me.x >= pos[tg].x ? 1 : -1) : me.x >= 0 ? 1 : -1;
        to = { x: me.x + away * 1.25, z: me.z + 0.15 };
      } else if (tg && l.action === "peluk") {
        // A hug ends close, slightly in front of the other person, so both faces stay on camera.
        const side = me.x >= pos[tg].x ? 1 : -1;
        go(id, t0, { x: pos[tg].x + side * 0.72, z: (sc.slots[tg].seated ? laneZ : pos[tg].z) + 0.08 }, "walk", end);
        return;
      } else if (tg) {
        const side = me.x >= pos[tg].x ? 1 : -1;
        // Someone behind a counter or table is approached from the front of it (never walking through it, back to camera).
        to = { x: pos[tg].x + side * 0.95, z: sc.slots[tg].seated ? laneZ : Math.max(pos[tg].z, -0.6) };
      } else to = { x: 0, z: laneZ - 0.1 };
      go(id, t0, keepApart(id, to), mv === "lari" ? "run" : "walk", end);
    });
    for (const id of sc.cast) tracks[id].sort((a, b) => a.t0 - b.t0);
    sc.tracks = tracks;
  }
  for (const sc of scenes) buildTracks(sc);

  function posAt(id, sc, t) {
    const sl = sc.slots[id];
    const out = { x: sl.x, z: sl.z, rot: sl.rot || 0, moving: false, mode: null, moved: false, arrived: -9, moveRot: 0 };
    for (const seg of sc.tracks[id] || []) {
      if (t < seg.t0) break;
      out.moved = true;
      if (seg.pace) {
        if (t > seg.t1) { out.x = seg.x; out.z = seg.z; out.arrived = seg.t1; continue; }
        const ph = ((t - seg.t0) / 3.2) * Math.PI * 2;
        out.x = seg.x + seg.amp * Math.sin(ph);
        out.z = seg.z;
        const vx = Math.cos(ph);
        out.rot = Math.atan2(vx, 0.35);
        out.pacing = true;
        out.moving = Math.abs(vx) > 0.25;
        out.mode = "walk";
        continue;
      }
      const end = seg.pts[seg.pts.length - 1];
      if (t >= seg.t1) {
        const a = seg.pts[seg.pts.length - 2];
        out.x = end.x; out.z = end.z; out.arrived = seg.t1;
        out.moveRot = Math.atan2(end.x - a.x, end.z - a.z);
        continue;
      }
      // smoothstep: speed up, cruise, slow down (moves have weight)
      const u = clamp((t - seg.t0) / (seg.t1 - seg.t0));
      let d = seg.len * (u * u * (3 - 2 * u));
      for (let i = 1; i < seg.pts.length; i++) {
        const a = seg.pts[i - 1], b = seg.pts[i];
        const L = Math.hypot(b.x - a.x, b.z - a.z);
        if (d <= L || i === seg.pts.length - 1) {
          const k = L ? Math.min(1, d / L) : 1;
          out.x = lerp(a.x, b.x, k); out.z = lerp(a.z, b.z, k);
          out.rot = Math.atan2(b.x - a.x, b.z - a.z);
          break;
        }
        d -= L;
      }
      out.moving = true;
      out.mode = seg.mode;
      out.pushing = !!seg.push;
    }
    return out;
  }

  function prevSpeakerOf(sc, i) {
    const sp = sc.lines[i]?.char;
    for (let k = i - 1; k >= 0; k--) {
      const c = sc.lines[k].char;
      if (c && c !== sp && sc.slots[c]) return c;
    }
    return sc.cast.find((c) => c !== sp) || null;
  }

  // ---------- style direction (tempo + camera energy from the chosen video-style recipe) ----------
  const DIR = tl.options?.direction || {};
  // push: camera distance at the start and end of each shot (dorong = a slow push-in through every take, Ricks Clips).
  const CAM = { tenang: { hand: 0.5, shake: 0.5, arc: 0.02 }, dinamis: { hand: 1, shake: 1, arc: 0.09 }, hentak: { hand: 1.1, shake: 1.2, arc: 0.05 },
    dorong: { hand: 0.7, shake: 0.6, arc: 0.11, push: [1.24, 0.86] } }[DIR.kamera] || { hand: 1, shake: 1, arc: 0.03 };
  CAM.push ||= [1.06, 0.95];
  const SWAP = { medium: "close", wide: "two", two: "medium", close: "medium", ots: "close" };
  function applyDirection(list) {
    let out = list;
    {
      // No angle is held past ~3.6 s (2.6 s for fast styles): split it into a tighter follow-up angle.
      const cap = DIR.kamera === "dorong" ? 5 : DIR.tempo === "cepat" ? 3.4 : DIR.tempo === "lambat" ? 6 : 4.4;
      out = [];
      for (const sh of list) {
        const len = sh.end - sh.start;
        if (SWAP[sh.type] && len > cap && !sh.reaction) {
          const cut = sh.start + len * 0.5;
          out.push({ ...sh, end: cut });
          const subj = sh.type === "wide" || sh.type === "two" ? sh.subjects.slice(0, 1) : sh.subjects;
          out.push({ ...sh, start: cut, type: subj.length ? SWAP[sh.type] : sh.type, subjects: subj.length ? subj : sh.subjects,
            yaw: -sh.yaw * 0.8, punch: false, shake: 0 });
        } else out.push(sh);
      }
    }
    if (DIR.kamera === "hentak") {
      // Punchy styles land a short push-in on every new close or medium shot.
      for (const sh of out) if ((sh.type === "close" || sh.type === "medium") && !sh.punch) { sh.punch = true; sh.punchAmt = 0.18; sh.punchAt = sh.start; }
    }
    return out;
  }

  // ---------- shot list ----------
  // KACAURUS pacing: a prop close-up / insert at least every ~12 s keeps the picture changing.
  let lastObjShot = -4;
  for (const sc of scenes) {
    const shots = [];
    const n = sc.lines.length;
    const multi = sc.cast.length > 1;
    if (!n) shots.push({ start: sc.start, end: sc.end, type: "wide", subjects: sc.cast, yaw: 0 });
    let alt = 1;
    const lastInsert = {};
    sc.lines.forEach((l, i) => {
      const start0 = i === 0 ? sc.start : l.start;
      const end0 = i + 1 < n ? sc.lines[i + 1].start : sc.end;
      const w0 = who(l);
      // A voice heard before its owner walks in ("Aleh," called from the door): the camera is on who hears it.
      const offscreen = w0 && sc.enter[w0] !== undefined && sc.enter[w0] > l.start + 0.2;
      const w = offscreen ? sc.cast.find((o) => o !== w0 && !(sc.enter[o] > l.start + 0.2)) : w0;
      const speaker = w && sc.slots[w] ? w : null;
      // A held prop gets a point-of-view insert for the second half of the line.
      let start = start0, end = end0;
      // "The picture follows the words": the object this line mentions gets a short shot first.
      const placedList = sc.set.placed ? Object.values(sc.set.placed) : [];
      // Calm, readable staging like the reference shorts: an object only gets its own shot when the line asks for it,
      // once per scene, and briefly (random cut-aways to props read as noise).
      // l.focus is only kept on lines that name the object (story.align_script): the picture follows the words.
      // Never while something happens on screen (a run, a vehicle, a gate, someone arriving or walking to the thing):
      // the cut-away would hide the action the words describe.
      const acting = l._follow || l._mv || l.drive || l.gate || l.arrive || (l.acts || []).some((a) => MOVE_ACT[a.a] || a.a === "keluar");
      const fo = !acting && l.focus && placedList.length && sc.set.placed[l.focus] && l.start - lastObjShot > 4 ? sc.set.placed[l.focus] : null;
      if (fo) lastObjShot = l.start;
      if (fo && end0 - l.start > 2.2) {
        const cut = Math.min(end0 - 1.0, l.start + Math.min(1.6, (end0 - l.start) * 0.4));
        if (cut > start + 0.5) {
          shots.push({ start, end: cut, type: "object", obj: fo, subjects: [], yaw: (i % 2 ? 1 : -1) * 0.3 });
          start = cut;
        }
      }
      const recent = lastInsert[l._propKey];
      // Point-of-view inserts are for the drawn props with readable text (phone, money, letters), not library objects.
      // Point-of-view inserts only for things with something to read (a phone screen, a note, money, a letter).
      const readable = l.prop === "hp" || (["uang", "amplop", "kertas", "buku", "kalender"].includes(l.prop) && l.propText);
      if (readable && l._propKey && PROP_NAMES.includes(l.prop) && speaker && end0 - l.start > 1.6 && !(recent !== undefined && l.start - recent < 8)) {
        lastInsert[l._propKey] = l.start;
        const cut = l.start + (end0 - l.start) * 0.42;
        shots.push({ start: cut, end: end0, type: "insert", who: speaker, subjects: [speaker], yaw: 0, sortKey: 1 });
        end = cut;
      }
      const other = speaker ? prevSpeakerOf(sc, i) : null;
      alt = -alt;
      const yaw = speaker ? (sc.slots[speaker].rot || 0) * 0.45 + 0.1 * alt : 0;
      const push = (s, e, type, extra = {}) => shots.push({ start: s, end: e, type, subjects: extra.subjects || [speaker].filter(Boolean),
        yaw: type === "wide" ? 0.12 * alt : type === "two" ? clamp(yaw, -0.3, 0.3) : yaw, ...extra });
      // A set piece (a dash, a chase after a vehicle, a vehicle passing, a gate pushed shut, walking over to the
      // thing talked about, walking together): the camera travels with it from the moment it starts.
      if (l._follow) {
        const f = l._follow;
        const ft = clamp(f.t0, start, end);
        const lead = ft - start > 0.7;
        if (lead) push(start, ft, i === 0 || !speaker ? "wide" : "medium", i === 0 || !speaker ? { subjects: sc.cast } : {});
        shots.push({ start: lead ? ft : start, end, type: "follow", subjects: f.subjects, extra: f.extra || [], yaw: f.yaw || 0, elev: f.elev, vehicle: f.vehicle });
        return;
      }
      // Someone walks or runs: the camera follows them (a run is framed wide so the whole dash reads).
      if (l._mv && speaker) {
        const run = l._mv === "lari" || l._mv === "kejar";
        const subj = [...new Set(run ? (l._mv === "kejar" && l._tg ? [speaker, l._tg] : [speaker]) : [speaker, l._tg].filter((x) => x && sc.slots[x]))];
        push(start, end, run ? "wide" : "two", { subjects: subj.length ? subj : [speaker], yaw: run ? 0 : yaw });
        return;
      }
      if (l.action === "tendang" && speaker && sc.set.props?.ball) {
        push(start, Math.min(end, l.start + 0.25), "medium");
        push(Math.min(end, l.start + 0.25), end, "kick", { kicker: speaker });
        return;
      }
      if (i === 0 || !speaker || WALK.has(l.action) || l.arrive) {
        const cut = start + Math.max(1.6, (end - start) * 0.45);
        if (speaker && end - cut > 1.2 && !WALK.has(l.action) && !l.arrive) {
          push(start, cut, "wide", { subjects: sc.cast });
          push(cut, end, "medium");
        } else push(start, end, "wide", { subjects: sc.cast });
        return;
      }
      if (!l.char && speaker && i > 0) {
        const t2 = ["medium", "wide", "close"][i % 3];
        push(start, end, t2 === "wide" ? "wide" : t2, t2 === "wide" ? { subjects: sc.cast } : {});
        return;
      }
      if (STRONG.has(l.emotion) || l.action === "jatuh") {
        const punch = l.emotion === "kaget" || l.emotion === "marah" || l.action === "jatuh";
        const shake = l.emotion === "marah" || l.action === "jatuh" ? 1 : l.emotion === "kaget" ? 0.5 : 0;
        // Shock and anger land in an extreme close-up (the face fills the frame).
        const big = l.emotion === "kaget" ? "ecu" : "close";
        if (multi && other && end - start > 2.4) {
          const cut = l.start + (end - l.start) * 0.58;
          push(start, cut, big, { punch, shake, punchAt: l.start });
          push(cut, end, "close", { subjects: [other], yaw: -yaw, reaction: true });
        } else push(start, end, big, { punch, shake, punchAt: l.start });
        return;
      }
      // Over-the-shoulder shots put the listener's shoulder in the foreground (dialogue in the reference shorts).
      const cycle = multi ? (sc.cast.length > 2 ? ["two", "medium", "wide", "close", "two", "medium"] : ["two", "medium", "two", "close"]) : ["medium", "close", "medium", "wide"];
      let type = cycle[i % cycle.length];
      if ((type === "two" || type === "ots") && !other) type = "medium";
      if (type === "ots") push(start, end, "ots", { over: other, side: alt });
      else if (type === "two") push(start, end, "two", { subjects: [speaker, other] });
      else if (type === "wide") push(start, end, "wide", { subjects: sc.cast });
      else push(start, end, type);
    });
    shots.sort((a, b) => a.start - b.start);
    // Establishing shot of the location before the first line.
    if (sc.lines.length) {
      const estEnd = Math.min(sc.lines[0].start + 0.35, sc.end);
      if (estEnd - sc.start > 0.6) {
        for (const sh of shots) if (sh.start < estEnd) sh.start = Math.min(estEnd, sh.end);
        shots.unshift({ start: sc.start, end: estEnd, type: "establish", subjects: sc.cast, yaw: (sc.index % 2 ? 1 : -1) * 0.35 });
      }
    }
    sc.shots = applyDirection(shots.filter((sh) => sh.end - sh.start > 0.05));
  }
  window.__SHOTS = scenes.map((sc) => sc.shots.map((sh) => [+sh.start.toFixed(2), sh.type, (sh.subjects || []).join("+")]));

  // ---------- per-character action boundaries ----------
  const timelineFor = new Map();
  for (const [id] of chars) {
    const b = [{ t: -1, action: "dengar", expr: "normal", line: null }];
    for (const l of tl.lines) {
      if (who(l) !== id) continue;
      const speaks = l.char === id;
      // Legs only move while the blocking track really moves the person (no running on the spot).
      const asAct = (a) => {
        const x = WALK.has(a) || a === "lari" || a === "jalan" ? "bicara" : a === "diam" ? "dengar" : a || "bicara";
        return !speaks && x === "bicara" ? "dengar" : x;
      };
      let act = l.remote ? "telepon" : asAct(l.action);
      // Each action the line says starts on its word; until then the person talks (or listens).
      const acts = (l.acts || []).map((a) => ({ t: Math.max(l.start, actTime(l, a.w) - 0.12), a: a.a === "tertawa" && /perut/i.test(l.text) ? "tertawa_perut" : a.a }));
      if (act === "tertawa" && /perut/i.test(l.text)) act = "tertawa_perut";
      if (acts.length && acts[0].a === l.action && acts[0].t > l.start + 0.6) act = asAct("bicara");
      b.push({ t: l.start, action: act, expr: l.emotion || "normal", line: l, speaks, prop: l._propKey || null, propUntil: l.end + 0.4 });
      // A long line is not one frozen gesture: the talking hands change every ~1.7 s (open palms, one hand, hand on hip...).
      if (speaks && ["bicara", "jelaskan", "teriak"].includes(act) && !acts.length)
        for (let k = 1, tt = l.start + 1.7; tt < l.end - 0.6; k++, tt += 1.7)
          b.push({ t: tt, action: act === "teriak" && k % 2 ? "bicara" : act, expr: l.emotion || "normal", line: l, speaks, vs: k, prop: l._propKey || null, propUntil: l.end + 0.4 });
      for (const a of acts) {
        if (a.t <= l.start + 0.6 && a.a === l.action) continue;
        b.push({ t: a.t, action: asAct(a.a), expr: l.emotion || "normal", line: l, speaks, prop: l._propKey || null, propUntil: l.end + 0.4 });
      }
      act = asAct(acts.length ? acts[acts.length - 1].a : l.action);
      const keep = ["jatuh", "nangis", "sedih"].includes(act);
      b.push({ t: Math.max(l.end, l.start + (act === "tendang" ? 1.1 : 0.6)), action: keep ? act : "dengar", expr: l.emotion && l.emotion !== "normal" ? l.emotion : "normal", line: null, linger: true, from: l.start, prop: l._propKey || null, propUntil: l.end + 0.4 });
    }
    b.sort((a, c) => a.t - c.t);
    timelineFor.set(id, b);
  }

  function sceneAt(t) {
    for (let i = scenes.length - 1; i >= 0; i--) if (t >= scenes[i].start) return scenes[i];
    return scenes[0];
  }

  function lineIndexAt(sc, t) {
    let idx = -1;
    sc.lines.forEach((l, i) => { if (t >= l.start) idx = i; });
    return idx;
  }

  function lookYaw(id, idx, sc, x, z, rot) {
    if (idx < 0) return 0;
    const l = sc.lines[idx];
    const speaker = who(l) && sc.slots[who(l)] ? who(l) : null;
    const target = id === speaker ? prevSpeakerOf(sc, idx) : speaker;
    if (!target || target === id || !sc.slots[target]) return 0;
    const o = (curPosScene === sc && curPos.get(target)) || sc.slots[target];
    return clamp(wrapAngle(Math.atan2(o.x - x, o.z - z) - rot), -0.75, 0.75) * (id === speaker ? 0.45 : 0.85);
  }

  // ---------- ball ----------
  const tmp = new THREE.Vector3();
  function ballAt(sc, t) {
    const props = sc.set.props;
    if (!props?.ball) return null;
    const rest = new THREE.Vector3(-0.3, 0.17, 0.25);
    let kick = null;
    for (const k of sc.kicks) if (t >= k.start - 0.3) kick = k;
    if (!kick) return { pos: rest, spin: 0 };
    const sl = sc.slots[kick.char];
    const yaw = Math.atan2(props.goal.x - sl.x, props.goal.z - sl.z);
    const foot = new THREE.Vector3(sl.x + Math.sin(yaw) * 0.5, 0.17, sl.z + Math.cos(yaw) * 0.5);
    const prevK = sc.kicks[sc.kicks.indexOf(kick) - 1];
    const from = prevK ? new THREE.Vector3(props.goal.x, 0.17, props.goal.z) : rest;
    const tc = kick.start + 0.42;
    if (t < kick.start) return { pos: from.clone().lerp(foot, ease(clamp((t - (kick.start - 0.3)) / 0.3))), spin: 0 };
    if (t < tc) return { pos: foot, spin: 0 };
    const k = clamp((t - tc) / 0.9);
    const pos = foot.clone().lerp(props.goal, Easing.easeOutQuad(k));
    pos.y = lerp(0.17, props.goal.y, k) + Math.sin(k * Math.PI) * 1.3;
    if (k >= 1) pos.y = props.goal.y - Math.min(0.43, (t - tc - 0.9) * 2);
    return { pos, spin: (t - tc) * 14 };
  }

  // ---------- characters ----------
  const fx = [];
  function updateCharacters(sc, t) {
    for (const [, ch] of chars) { ch.root.visible = false; ch.head.visible = true; ch._prop = null; }
    fx.length = 0;
    const idx = lineIndexAt(sc, t);
    const curLine = idx >= 0 ? sc.lines[idx] : null;
    const speaker = curLine && who(curLine) && sc.slots[who(curLine)] ? who(curLine) : null;
    for (const o of propObjs.values()) o.visible = false;
    const sinceLine = curLine ? t - curLine.start : 99;
    const goal = sc.set.props?.goal;

    // Everyone's spot first, so heads and the camera follow where people really are.
    curPosScene = sc;
    const P = {};
    for (const id of sc.cast) {
      const q = posAt(id, sc, t);
      P[id] = q;
      curPos.set(id, { x: q.x, z: q.z, seated: !!sc.slots[id].seated && !q.moved, rot: q.rot, moved: q.moved, moving: !!q.moving,
        gone: !!(sc.gone && sc.gone[id] !== undefined && t > sc.gone[id]) });
      // Lying in bed while asleep (not on the line they fall out of it): the camera frames the head on the pillow.
      const bed = sc.beds[id], ch = chars.get(id);
      if (bed && ch && curLine && (curLine.sleep || []).includes(id) && !(curLine.action === "jatuh" && who(curLine) === id)) {
        const half = (ch.width || ch.scale) / 2;
        curPos.get(id).lying = { x: bed.x + ch.headTop / 2 - 0.1, y: BED_TOP + half, z: bed.z + 0.05,
          head: new THREE.Vector3(bed.x + ch.headTop / 2 - 0.1 - ch.headCenter, BED_TOP + half, bed.z + 0.05) };
      }
    }
    for (const id of sc.cast) {
      const ch = chars.get(id), sl = sc.slots[id];
      const enterT = sc.enter[id], exitT = sc.exit[id];
      if (enterT !== undefined && t < enterT) continue;
      if (sc.gone && sc.gone[id] !== undefined && t > sc.gone[id]) continue;
      if (exitT !== undefined && t > exitT + 1.8) continue;
      ch.root.visible = true;
      const q = P[id];
      let x = q.x, z = q.z, rot = q.rot, walking = q.moving;
      const gait = q.mode === "run" ? "lari" : "jalan";
      const b = timelineFor.get(id);
      let bi = 0;
      for (let i = 0; i < b.length; i++) if (b[i].t <= t) bi = i;
      const cur = b[bi], prev = b[Math.max(0, bi - 1)];
      if (q.moved && !q.moving && !q.pacing) {
        // After arriving: turn toward the nearest person but stay open to the camera (stage "cheat"), so the face reads.
        let near = null, nd = 1e9;
        for (const o of sc.cast) if (o !== id) { const d = Math.hypot(P[o].x - x, P[o].z - z); if (d < nd) { nd = d; near = P[o]; } }
        const facing = near ? wrapAngle(Math.atan2(near.x - x, near.z - z)) : 0;
        // A hug faces the other person fully; otherwise half toward them, open to the camera.
        const rest = near && cur.action === "peluk" ? clamp(facing, -1.4, 1.4) : near ? clamp(facing * 0.45, -0.58, 0.58) : 0;
        const k = q.arrived > -9 ? ease(clamp((t - q.arrived) / 0.35)) : 1;
        rot = q.moveRot + wrapAngle(rest - q.moveRot) * k;
      }
      const side = sl.x < 0 ? -1 : 1;
      const off = side * (portrait ? 3.6 : 6.2);
      const enterDur = sc.runIn[id] ? 1.0 : 1.6;
      if (enterT !== undefined && t < enterT + enterDur) {
        const k = ease(clamp((t - enterT) / enterDur));
        x = lerp(off, sl.x, k); z = lerp(sl.z + 0.6, sl.z, k);
        rot = k < 0.92 ? -side * Math.PI / 2 : rot;
        walking = k < 0.97;
      }
      if (exitT !== undefined && t > exitT) {
        const k = ease(clamp((t - exitT) / 1.6));
        x = lerp(sl.x, off, k); z = lerp(sl.z, sl.z + 0.6, k);
        rot = k > 0.05 ? side * Math.PI / 2 : rot;
        walking = k > 0.03;
      }

      const tau = t - (cur.from ?? cur.t);

      // turn toward the goal while kicking
      const kickLine = cur.line && cur.line.action === "tendang" ? cur.line : prev.line && prev.line.action === "tendang" && t < cur.t + 0.4 ? prev.line : null;
      if (kickLine && goal) {
        const gy = Math.atan2(goal.x - x, goal.z - z);
        const turnIn = ease(clamp((t - kickLine.start + 0.05) / 0.25));
        const turnOut = ease(clamp((t - (kickLine.start + 1.2)) / 0.35));
        rot = rot + wrapAngle(gy - rot) * turnIn * (1 - turnOut);
      }
      const cp = curPos.get(id);
      const lying = cp && cp.lying;
      if (lying) {
        // on their side, head on the pillow (to the left), face toward the camera
        ch.root.position.set(lying.x, lying.y, lying.z);
        ch.root.rotation.set(0, 0, Math.PI / 2);
        walking = false;
      } else {
        ch.root.position.set(x, 0, z);
        ch.root.rotation.set(0, rot, 0);
      }
      if (cp) cp.rot = rot;

      let pose;
      const variant = (e, li) => (e.action === "dengar" ? hashStr(id) + Math.max(0, li) : hashStr(e.line ? e.line.id : id) + (e.vs || 0));
      if (walking) pose = poseFor(enterT !== undefined && t < enterT + enterDur ? (sc.runIn[id] ? "lari" : "jalan") : exitT !== undefined && t > exitT ? "jalan" : gait, t, tau, ch.seed);
      if (walking && q.pushing) {
        // sliding the gate: legs walk, arms straight out on the bars, leaning in
        const pd = poseFor("dorong", t, tau, ch.seed);
        Object.assign(pose, { aLx: pd.aLx, aRx: pd.aRx, aLz: pd.aLz, aRz: pd.aRz, tX: 0.2 });
      }
      else {
        // Snappy, slightly overshooting changes of pose (toy-like spring) instead of a slow blend.
        const k = Easing.easeOutBack(clamp((t - cur.t) / 0.32), 1.3);
        const pa = poseFor(prev.action, t, t - (prev.from ?? prev.t), ch.seed, variant(prev, idx - 1));
        const pb = poseFor(cur.action, t, tau, ch.seed, variant(cur, idx));
        pose = k >= 1 ? pb : mixPose(pa, pb, k);
      }
      // Beat gestures: the head dips on the loud syllables of the speaker's own audio.
      if (cur.speaks && cur.line && cur.line.env && t < cur.line.end) {
        const e = cur.line.env[Math.min(cur.line.env.length - 1, Math.max(0, Math.floor((t - cur.line.start) * 30)))] || 0;
        pose.hX = (pose.hX || 0) + e * 0.08;
        pose.bY = (pose.bY || 0) + e * 0.012;
      }

      const held = cur.prop && t < cur.propUntil ? cur.prop : sc.carry[id] || null;
      const holding = held && (!walking || CARRIED.has(propObjs.get(held)?.userData.prop)) ? propObjs.get(held) : null;
      if (holding && !OWN_GRIP.has(cur.action)) {
        const g = gripFor(holding.userData.prop);
        for (const [k, v] of Object.entries(g)) if (k !== "two") pose[k] = v + (k.startsWith("a") ? 0.04 * Math.sin(t * 2 + ch.seed) : 0);
      }
      if (!walking && !kickLine) {
        let local = lookYaw(id, idx, sc, x, z, rot);
        const prevLocal = idx > 0 ? lookYaw(id, idx - 1, sc, x, z, rot) : 0;
        local = lerp(prevLocal, local, ease(clamp(sinceLine / 0.35)));
        pose.hY = (pose.hY || 0) + local;
      }
      // Eyes closed (asleep, sleepwalking): the head droops and the body sways slowly.
      const asleep = (curLine && (curLine.sleep || []).includes(id)) || cur.expr === "tidur";
      if (lying) {
        // arms resting along the body, a slow breathing sway
        pose.aLx = 0.05; pose.aRx = -0.25; pose.aLz = 0.1; pose.aRz = -0.1; pose.hY = 0; pose.hX = 0;
        pose.tZ = 0.02 * Math.sin(t * 1.3 + ch.seed);
      } else if (asleep) {
        pose.hX = (pose.hX || 0) + 0.2;
        pose.hZ = (pose.hZ || 0) + 0.06 * Math.sin(t * 0.9 + ch.seed);
        pose.tZ = (pose.tZ || 0) + 0.025 * Math.sin(t * 0.9 + ch.seed);
      }
      if (!walking && Math.abs(rot) < 1.2) {
        // Body + head (gestures such as peeking included) never turn more than ~50° from the front: the face stays readable.
        pose.hY = clamp(pose.hY || 0, -0.88 - rot, 0.88 - rot);
      }
      ch.setPose(pose, sl.seated && !q.moved && !walking && cur.action !== "jatuh");
      if (holding) placeProp(ch, holding, rot);

      // face
      let expr = cur.expr;
      if (cur.linger && t - cur.t > 1.4) expr = "normal";
      let reacting = false;
      if (id !== speaker && curLine && REACT[curLine.emotion] && sinceLine < Math.min(2.2, curLine.end - curLine.start + 0.4)) {
        expr = REACT[curLine.emotion];
        reacting = true;
      }
      let mouth = 0;
      if (cur.line && cur.speaks && t < cur.line.end && cur.line.text) {
        const l = cur.line;
        if (l.env && l.env.length) {
          const v = l.env[Math.min(l.env.length - 1, Math.max(0, Math.floor((t - l.start) * 30)))] || 0;
          mouth = v > 0.55 ? 3 : v > 0.3 ? 2 : v > 0.1 ? 1 : 0;
        } else {
          const v = Math.abs(Math.sin((t - l.start) * 11 + ch.seed)) * (0.6 + 0.4 * Math.sin(t * 3.1));
          mouth = v > 0.7 ? 3 : v > 0.4 ? 2 : v > 0.15 ? 1 : 0;
        }
      }
      // Blink every 2.6 to 3.8 s (per person), 4 frames long.
      const bp = (t + ch.seed * 1.37) % (2.6 + (ch.seed % 3) * 0.6);
      // Eyes: listeners glance at the speaker, suspicious faces side-eye, peekers look around.
      let glance = 0;
      if (expr === "curiga") glance = Math.sin(t * 0.9 + ch.seed) > 0 ? 0.9 : -0.9;
      else if (cur.action === "intip") glance = Math.sin(tau * 1.6 + 0.6);
      else if (speaker && id !== speaker && P[speaker]) {
        const raw = wrapAngle(Math.atan2(P[speaker].x - x, P[speaker].z - z) - rot);
        glance = clamp((raw - clamp(raw, -0.64, 0.64)) * 1.4 + raw * 0.35, -1, 1) * EYE_SIGN;
      }
      const sleeping = (curLine && (curLine.sleep || []).includes(id)) || expr === "tidur";
      if (sleeping) { expr = "tidur"; glance = 0; }
      ch.setFace({ expr, mouth, blink: sleeping || (bp < 0.13 && expr !== "tertawa"), tear: expr === "sedih", look: glance });

      if (FX_EMOTIONS.has(expr) && id === speaker && expr !== "normal") {
        const age = sinceLine;
        if (age < 1.5) {
          const top = (sl.seated && !walking ? ch.seatedHeadCenter : ch.headCenter) + 0.55 * ch.scale;
          fx.push({ id, expr, age, world: new THREE.Vector3(x, top - (pose.drop || 0), z), seed: ch.seed });
        }
      }
    }
  }

  const va = new THREE.Vector3(), vb = new THREE.Vector3();
  function placeProp(ch, o, rot) {
    o.visible = true;
    ch._prop = o;
    ch.root.updateMatrixWorld(true);
    const name = o.userData.prop;
    const g = gripFor(name);
    o.scale.setScalar(ch.scale);
    if (g.two && name !== "piala") {
      ch.hands[0].getWorldPosition(va);
      ch.hands[1].getWorldPosition(vb);
      o.position.copy(va).add(vb).multiplyScalar(0.5);
      o.position.x += Math.sin(rot) * 0.07 * ch.scale;
      o.position.z += Math.cos(rot) * 0.07 * ch.scale;
      o.position.y += 0.1 * ch.scale;
      ch.head.getWorldPosition(vb);
      vb.y += 0.45 * ch.scale;
      o.lookAt(vb);
    } else {
      ch.hands[1].getWorldPosition(o.position);
      if (name === "piala") { ch.hands[0].getWorldPosition(va); o.position.add(va).multiplyScalar(0.5); o.position.y += 0.2 * ch.scale; }
      if (name === "es_krim" || name === "kopi") o.position.y += 0.1 * ch.scale;
      if (name === "tas") o.position.y -= 0.2 * ch.scale;
      if (name === "payung") {
        // head origin is its base: the top is a full head height above it; the rim clears hair by ±0.25
        ch.head.getWorldPosition(vb);
        const top = vb.y + 2 * (ch.headTop - ch.headCenter) + 0.25 * ch.scale;
        o.userData.setTop(Math.max(0.3, (top - o.position.y) / ch.scale + 0.05));
      }
      o.rotation.set(0, rot, 0);
    }
  }

  // ---------- camera ----------
  const tmpTarget = new THREE.Vector3();
  const FRAME = {
    // f = where the heads sit from the top of a portrait frame: ≈0.42-0.48 like the reference (people in the middle,
    // captions below at ≈70%), not at the top with an empty floor under them.
    wide: { h: 0, margin: portrait ? 0.85 : 1.4, elev: 0.26, f: 0.47 },
    // Looser than a talking-head framing so the location stays readable, like the reference shorts.
    two: { h: 2.7, margin: portrait ? 0.95 : 1.3, elev: 0.22, f: 0.46 },
    medium: { h: 2.3, margin: 1.3, elev: 0.15, f: 0.44 },
    close: { h: 1.5, margin: 1.05, elev: 0.1, f: 0.41 },
    ecu: { h: 0.95, margin: 0.6, elev: 0.05, f: 0.42 },
  };
  // Pick a viewing angle for an object shot whose line of sight is not blocked by walls, furniture or people.
  const ray = new THREE.Raycaster();
  function objectAngle(shot, sc) {
    const b = new THREE.Box3().setFromObject(shot.obj);
    const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
    const r = Math.max(sz.y, Math.max(sz.x, sz.z) * 0.75, 0.5);
    const dist = (r / tanV) * 1.1 + 0.6;
    const blockers = [sc.set.group, ...[...chars.values()].map((ch) => ch.root)];
    const inside = (o) => { for (let q = o; q; q = q.parent) if (q === shot.obj) return true; return false; };
    let best = null;
    for (const yaw0 of [shot.yaw, -shot.yaw, 0, 0.6, -0.6, 0.95, -0.95]) {
      for (const lift of [r * 0.35 + 0.25, r * 0.9 + 0.9]) {
        const cam = new THREE.Vector3(c.x + Math.sin(yaw0) * dist, c.y + lift, c.z + Math.cos(yaw0) * dist);
        let blocked = 0;
        // Top, middle and lower part of the object must all be visible.
        for (const ty of [b.max.y - sz.y * 0.15, c.y, b.min.y + sz.y * 0.2]) {
          const aim = new THREE.Vector3(c.x, ty, c.z);
          const dir = aim.clone().sub(cam);
          const len = dir.length();
          ray.set(cam, dir.normalize());
          ray.far = len - Math.max(sz.x, sz.z) * 0.45;
          const hit = ray.intersectObjects(blockers, true).some((h) => h.object.isMesh && h.object.visible !== false
            && !h.object.material.isShaderMaterial && !h.object.material.transparent && !inside(h.object));
          if (hit) blocked++;
        }
        if (!best || blocked < best.blocked) best = { blocked, yaw0, lift };
        if (!blocked) return { c, r, yaw0, lift };
      }
    }
    return { c, r, yaw0: best.yaw0, lift: best.lift, blocked: best.blocked };
  }

  function updateCamera(sc, t) {
    let shot = sc.shots[0];
    for (const s of sc.shots) if (t >= s.start) shot = s;
    const p = clamp((t - shot.start) / Math.max(0.1, shot.end - shot.start));
    const hand = new THREE.Vector3(noise2D(t * 0.35, 1.3, 5) * 0.03, noise2D(2.1, t * 0.33, 9) * 0.02, 0).multiplyScalar(CAM.hand);

    if (shot.type === "insert") {
      const ch = chars.get(shot.who);
      if (ch && ch._prop) {
        const pw = ch._prop.getWorldPosition(new THREE.Vector3());
        const eye = ch.head.getWorldPosition(new THREE.Vector3());
        eye.y += 0.45 * ch.scale;
        const dir = pw.clone().sub(eye).normalize();
        const k = ease(p);
        const cam = pw.clone().addScaledVector(dir, -lerp(0.5, 0.4, k) * ch.scale);
        // Counter, table or another person between the eye and the prop: a medium shot of the holder instead.
        if (shot._clear === undefined) {
          const toP = pw.clone().sub(cam), len = toP.length();
          ray.set(cam, toP.normalize());
          ray.far = Math.max(0.05, len - 0.12);
          const mine = (o) => { for (let q = o; q; q = q.parent) if (q === ch.root || q === ch._prop) return true; return false; };
          const solid = (h) => h.object.isMesh && h.object.visible !== false && !h.object.material.isShaderMaterial && !h.object.material.transparent && !mine(h.object);
          const things = [sc.set.group, ...[...chars.values()].map((c) => c.root)];
          shot._clear = !ray.intersectObjects(things, true).some(solid);
          // Also from the prop back to the lens: catches a lens that would sit inside someone else's head or a box.
          ray.set(pw, cam.clone().sub(pw).normalize());
          ray.far = len;
          if (shot._clear) shot._clear = !ray.intersectObjects(things, true).some(solid);
        }
        if (shot._clear) {
          camera.position.copy(cam).add(hand.multiplyScalar(0.3));
          camera.lookAt(pw);
          // Point of view: the holder's own blocky hands and head would cover the screen of the prop (which hangs
          // from the hand, so only the body meshes are hidden, until the next frame).
          ch.root.traverse((o) => {
            if (!o.isMesh || !o.visible) return;
            for (let q = o; q; q = q.parent) if (q === ch._prop) return;
            o.visible = false;
            povHidden.push(o);
          });
          return;
        }
        shot.type = "medium";
      }
    }
    if (shot.type === "object") {
      if (!shot._cam) shot._cam = objectAngle(shot, sc);
      // Every angle to the object is blocked (people or furniture in the way), or it is bigger than a person (a tree,
      // a car: the lens would end up inside it): show the group instead.
      if (shot._cam.blocked || shot._cam.r > 1.6) { shot.type = "wide"; shot.subjects = sc.cast; shot.yaw = 0; }
    }
    if (shot.type === "object") {
      const k = ease(p);
      const { c, r, yaw0, lift } = shot._cam;
      const dist = (r / tanV) * lerp(1.25, 1.0, k) + 0.6;
      const yaw = yaw0 * (1 - 0.25 * k);
      camera.position.set(c.x + Math.sin(yaw) * dist, c.y + lift, c.z + Math.cos(yaw) * dist).add(hand);
      camera.lookAt(c.x, c.y, c.z);
      return;
    }
    if (shot.type === "establish") {
      const k = ease(p);
      const yaw = shot.yaw * (1 - 0.4 * k);
      const dist = (portrait ? 9.5 : 8) - 2.2 * k;
      const look = new THREE.Vector3(0, 1.0, -0.6);
      camera.position.set(Math.sin(yaw) * dist, lerp(4.2, 3.0, k), -0.6 + Math.cos(yaw) * dist).add(hand);
      camera.lookAt(look);
      return;
    }
    if (shot.type === "ots") {
      // Over the shoulder: behind the listener's head, looking at the speaker's face.
      const sp = headPos(shot.subjects[0], sc), ls = headPos(shot.over, sc);
      if (sp && ls) {
        // Search round the listener for the most frontal spot where their head sits at the edge of the frame
        // (a foreground shape in one corner) while the camera looks at the speaker's face.
        const halfH = Math.atan(tanH);
        const sclL = chars.get(shot.over)?.scale || 1;
        const dist = (portrait ? 2.3 : 2.5) * sclL;
        let best = null, bestZ = -9;
        for (let a = -Math.PI; a < Math.PI; a += Math.PI / 36) {
          const u = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
          if (u.z < -0.1) continue;
          const cam = ls.clone().addScaledVector(u, dist);
          const toL = ls.clone().sub(cam).setY(0).normalize(), toS = sp.clone().sub(cam).setY(0).normalize();
          const ang = Math.acos(clamp(toL.dot(toS), -1, 1));
          // the speaker must be farther away than the listener (seen past them), the listener near the frame edge
          if (sp.distanceTo(cam) < dist + 0.3 || ang < halfH * 0.75 || ang > halfH * 1.1) continue;
          // the big chibi head must not block the line of sight to the speaker's face
          const seg = sp.clone().sub(cam), w = ls.clone().sub(cam);
          const tt = clamp(w.dot(seg) / seg.lengthSq());
          if (cam.clone().addScaledVector(seg, tt).distanceTo(ls) < 0.62 * sclL) continue;
          if (u.z > bestZ) { bestZ = u.z; best = cam; }
        }
        const k = ease(p);
        if (best) {
          camera.position.copy(best).add(new THREE.Vector3(0, 0.12 + 0.05 * (1 - k), 0)).add(hand);
          camera.lookAt(sp.x, sp.y - (portrait ? 0.12 : 0.05), sp.z);
          return;
        }
        // No clear over-the-shoulder angle (e.g. side by side on a sofa): a two-shot instead.
        shot.type = "two";
        shot.subjects = [shot.subjects[0], shot.over];
      }
    }
    if (shot.type === "kick") {
      const sl = sc.slots[shot.kicker];
      const goal = sc.set.props.goal;
      const ball = ballAt(sc, t);
      // High crane behind the kicker: clears the other players' heads and follows the ball into the net.
      const rise = ease(clamp((t - shot.start) / 1.2));
      camera.position.set(sl.x * 0.6, lerp(2.6, 3.3, rise), sl.z + (portrait ? 3.6 : 3.0) - rise * 0.6).add(hand);
      const look = new THREE.Vector3(sl.x, 0.5, sl.z).lerp(goal, 0.5);
      if (ball) look.lerp(ball.pos, 0.45 * clamp((t - shot.start) / 0.6));
      camera.lookAt(look);
      return;
    }

    if (shot.type === "follow") {
      // Travels with the action: everyone in it (and the vehicle / gate / object) framed head to toe, the lens kept in
      // front of the nearest of them, so the move itself is on screen.
      const heads = shot.subjects.map((id) => headPos(id, sc)).filter(Boolean);
      const all = heads.concat((shot.extra || []).map((f) => f(t, heads)).filter(Boolean));
      if (all.length) {
        const bb = new THREE.Box3().setFromPoints(all);
        const c = bb.getCenter(new THREE.Vector3());
        const yaw = shot.yaw || 0;
        // extent across and along the view (a chase is seen along the road, so the vehicle and the runner line up in depth)
        const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
        let a0 = Infinity, a1 = -Infinity, d0 = Infinity, d1 = -Infinity;
        for (const v of all) { const a = v.dot(right), d = v.dot(fwd); a0 = Math.min(a0, a); a1 = Math.max(a1, a); d0 = Math.min(d0, d); d1 = Math.max(d1, d); }
        const h = Math.max(bb.max.y + 0.6, 2.0);
        const w = a1 - a0 + (portrait ? 1.5 : 2.6) + (shot.vehicle ? 1.6 : 0);
        let dist = Math.max(h / 2 / tanV, w / 2 / tanH) + (d1 - d0) * 0.5;
        // wide enough that the place and the move read (a runner is never a close-up of a torso)
        dist = Math.max(dist, portrait ? 5.0 : 4.0) * lerp(1.04, 0.97, ease(p));
        const elev = shot.elev ?? 0.11;
        const aim = new THREE.Vector3(c.x, h / 2 - 0.05, c.z);
        const pos = aim.clone().addScaledVector(new THREE.Vector3(Math.sin(yaw) * Math.cos(elev), Math.sin(elev), Math.cos(yaw) * Math.cos(elev)), dist);
        if (Math.abs(yaw) < 0.6) pos.z = Math.max(pos.z, bb.max.z + 1.4);
        camera.position.copy(pos).add(hand);
        camera.lookAt(aim);
        return;
      }
      shot.type = "wide";
      shot.subjects = sc.cast;
    }
    const pts = shot.subjects.map((id) => headPos(id, sc)).filter(Boolean);
    if (!pts.length) pts.push(new THREE.Vector3(0, 1.4, -0.4));
    let minX = Infinity, maxX = -Infinity, sumY = 0, maxY = 0, sumZ = 0;
    for (const v of pts) { minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x); sumY += v.y; sumZ += v.z; maxY = Math.max(maxY, v.y); }
    const cx = (minX + maxX) / 2, cy = sumY / pts.length, cz = sumZ / pts.length;
    const type = FRAME[shot.type] ? shot.type : "medium";
    const cfg = { ...FRAME[type] };
    // Low-angle packs look up at the people (heroic, cinematic); never below eye level on close-ups.
    if (PK.sudut) cfg.elev = Math.max(type === "close" || type === "ecu" ? 0.02 : -0.06, cfg.elev + PK.sudut);
    if (type === "wide") cfg.h = maxY + 0.7;
    const centerY = type === "wide" ? cfg.h / 2 : type === "close" || type === "ecu" ? cy - 0.05 : cy - (type === "two" ? 0.3 : 0.25);
    const width = maxX - minX + cfg.margin * 2;
    let dist = Math.max(cfg.h / 2 / tanV, width / 2 / tanH);
    dist *= lerp(CAM.push[0], CAM.push[1], ease(p));
    if (shot.punch) {
      const k = clamp((t - (shot.punchAt ?? shot.start)) / 0.22);
      dist *= lerp(1 + (shot.punchAmt ?? 0.55), 1.0, Easing.easeOutExpo(k));
    }
    let baseYaw = shot.yaw;
    const solo = shot.subjects.length === 1 && curPosScene === sc ? curPos.get(shot.subjects[0]) : null;
    // A close shot of someone who walked to a new spot swings round to their face.
    if (solo && solo.moved && type !== "wide") baseYaw = clamp(solo.rot, -1.1, 1.1) * 0.7;
    const yaw = baseYaw + lerp(-CAM.arc, CAM.arc, ease(p)) * (baseYaw < 0 ? -1 : 1);
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(cfg.elev), Math.sin(cfg.elev), Math.cos(yaw) * Math.cos(cfg.elev));
    tmpTarget.set(cx, centerY, cz);
    if (portrait) {
      const visH = 2 * dist * tanV;
      tmpTarget.y = (type === "wide" ? centerY : cy) - (0.5 - cfg.f) * visH;
    }
    camera.position.copy(tmpTarget).addScaledVector(dir, dist).add(hand);
    if (shot.shake) {
      const since = t - (shot.punchAt ?? shot.start);
      const amp = shot.shake * CAM.shake * 0.06 * Math.max(0, 1 - since / 0.6);
      camera.position.x += Math.sin(t * 61) * amp;
      camera.position.y += Math.cos(t * 53) * amp;
    }
    camera.lookAt(tmpTarget);
  }

  // ---------- where the faces are on screen (captions keep off them) ----------
  function faceRects(sc) {
    const out = [];
    for (const id of sc.cast) {
      const ch = chars.get(id);
      if (!ch || !ch.root.visible) continue;
      const c = headPos(id, sc);
      if (!c) continue;
      const a = c.clone().project(camera);
      if (a.z > 1 || Math.abs(a.x) > 1.2 || Math.abs(a.y) > 1.2) continue;
      const b = c.clone().add(new THREE.Vector3(0, 0.56 * ch.scale, 0)).project(camera);
      const x = (a.x + 1) / 2 * stage.W, y = (1 - a.y) / 2 * stage.H;
      const r = Math.abs((b.y - a.y) / 2 * stage.H);
      out.push([x - r, y - r, 2 * r, 2 * r]);
    }
    return out;
  }

  // ---------- fx projection ----------
  function projectFx() {
    const out = [];
    for (const f of fx) {
      tmp.copy(f.world).project(camera);
      if (tmp.z > 1 || Math.abs(tmp.x) > 1.1 || tmp.y > 1.15 || tmp.y < -1.1) continue;
      const side = f.world.clone().add(new THREE.Vector3(0.5, 0, 0)).project(camera);
      const px = Math.abs(side.x - tmp.x) * stage.W / 2 * 2;
      out.push({ ...f, x: (tmp.x + 1) / 2 * stage.W, y: (1 - tmp.y) / 2 * stage.H, size: clamp(px, 30, 420) });
    }
    return out;
  }

  let activeSet = null, activeScene = null;
  function updateExtras(sc, t) {
    const bd = sc.set.backdrop;
    const n = !bd ? 0 : sc.extras >= 0 ? Math.min(sc.extras, extras.length) : Math.min(3, extras.length);
    extras.forEach((ch, i) => {
      ch.root.visible = i < n;
      if (i >= n) return;
      let [x0, x1] = bd.xs;
      // Someone of the cast stands behind the passers-by lane (the shopkeeper behind the counter): walkers keep to
      // the sides so they never cross in front of that face.
      if (sc.cast.some((id) => { const q = curPos.get(id); return q && q.z < bd.walkZ - 0.2 && Math.abs(q.x) < 1.6; })) {
        if (i % 2) x0 = 1.9; else x1 = -1.9;
      }
      const len = x1 - x0;
      const speed = 0.55 + (i % 3) * 0.18;
      const ph = (t * speed + i * 3.7 + sc.index * 1.3) % (2 * len);
      const fwd = ph < len;
      const x = fwd ? x0 + ph : x1 - (ph - len);
      const z = bd.walkZ - (i % 2) * 0.45;
      // Every third extra stands and chats instead of walking.
      const idle = i % 3 === 2;
      ch.root.position.set(idle ? x0 + len * (0.2 + 0.6 * ((i * 0.37) % 1)) : x, 0, z);
      ch.root.rotation.y = idle ? (i % 2 ? 0.6 : -0.6) : fwd ? Math.PI / 2 : -Math.PI / 2;
      ch.play(idle ? ["idle", "emote-yes", "interact-right"][i % 3] : "walk");
      ch.setTime(t * (idle ? 1 : 0.9 + speed * 0.6) + i * 0.37);
    });
  }

  const povHidden = [];
  function render(t) {
    for (const o of povHidden) o.visible = true;
    povHidden.length = 0;
    const sc = sceneAt(t);
    if (activeSet !== sc.set) {
      if (activeSet) activeSet.group.visible = false;
      activeSet = sc.set;
      activeSet.group.visible = true;
      scene.background = new THREE.Color(sc.set.background);
    }
    if (activeScene !== sc) {
      if (activeScene && activeScene.benches) activeScene.benches.visible = false;
      activeScene = sc;
      if (sc.benches) sc.benches.visible = true;
    }
    grader(combine(LOOK_GRADES[tl.options?.look] || LOOK_GRADES.normal, styleGrade(tl.options?.direction), PK.grade, TIME_GRADES3[sc.time]));
    updateMovers(sc, t);
    updateCharacters(sc, t);
    const ball = ballAt(sc, t);
    if (ball) {
      sc.set.props.ball.position.copy(ball.pos);
      sc.set.props.ball.rotation.set(ball.spin, ball.spin * 0.4, 0);
    }
    updateCamera(sc, t);
    if (sky) {
      sky.root.visible = !!sc.set.outdoor;
      if (sc.set.outdoor) {
        sky.setTime(TIME_TO_SKY[sc.time] || "day");
        sky.update(t, camera);
      }
    }
    for (const o of sc.set.animated || []) o.userData.anim && o.userData.anim(t);
    updateExtras(sc, t);
    // Passers-by never walk through a close cut-away to an object or a prop.
    const cut = sc.shots.findLast?.((x) => t >= x.start);
    if (cut && (cut.type === "object" || cut.type === "insert")) for (const e of extras) e.root.visible = false;
    const fxr = vfx.update(t, sc, sc.lines, (l) => {
      const id = who(l) || sc.cast[0];
      return id ? headPos(id, sc) : new THREE.Vector3(0, 1.6, -0.3);
    });
    if (fxr.fog) { fogObj.color.set(sc.set.background); scene.fog = fogObj; } else scene.fog = null;
    if (composer) {
      bokeh.uniforms.focus.value = camera.position.distanceTo(lastLook);
      const shot = sc.shots.findLast?.((x) => t >= x.start) || sc.shots[0];
      bokeh.uniforms.aperture.value = (shot && (shot.type === "wide" || shot.type === "establish") ? 0.0012 : 0.003) * (PK.dof || 1);
      composer.render();
    } else renderer.render(scene, camera);
    window.__RINFO = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
    drawOverlay(stage, tl, t, { sceneStarts: scenes.map((s) => s.start), fx: projectFx(), faces: faceRects(sc) });
  }

  return { render };
}
