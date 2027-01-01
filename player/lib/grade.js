// Colour grading of the 3D picture (exposure, white balance, contrast, saturation, lift/gamma/gain) as an SVG filter on the
// WebGL canvas: the browser applies it when the frame is captured, so it costs almost nothing and captions stay untouched.
const NS = "http://www.w3.org/2000/svg";

// Looks as grades. lift/gamma/gain: one number or [r, g, b]; 0/1 means unchanged.
export const LOOK_GRADES = {
  normal: { temperature: 0.08, contrast: 0.06, saturation: 0.1, lift: 0.015 },
  sinematik: { temperature: 0.04, contrast: 0.14, saturation: 0.04, lift: [0.0, 0.015, 0.045], gain: [1.03, 1.0, 0.96] },
  hangat: { temperature: 0.3, tint: 0.03, contrast: 0.05, saturation: 0.08, lift: [0.045, 0.025, 0.0] },
  film_jadul: { temperature: 0.2, contrast: -0.08, saturation: -0.25, lift: [0.075, 0.065, 0.045], gain: 0.95 },
  dramatis: { temperature: -0.08, contrast: 0.22, saturation: -0.08, exposure: -0.08, gain: 1.02 },
};

const rgb3 = (v, d) => (Array.isArray(v) ? v : [v ?? d, v ?? d, v ?? d]);

function hexRGB(hex) {
  const n = parseInt(String(hex).slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => x / 255);
}

// A video-style recipe's signature colour, as white balance: warm colours warm the picture, cool ones cool it.
export function styleGrade(direction) {
  const g = direction?.grade;
  if (!g || !/^#[0-9a-f]{6}$/i.test(g.warna || "")) return {};
  const [r, gg, b] = hexRGB(g.warna);
  const k = Math.min(0.3, g.kuat || 0) / 0.3;
  return { temperature: (r - b) * 0.35 * k, tint: (gg - (r + b) / 2) * -0.25 * k, contrast: g.mode === "multiply" ? 0.08 * k : 0.04 * k };
}

export function combine(...grades) {
  const out = { exposure: 0, temperature: 0, tint: 0, contrast: 0, saturation: 0, lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1] };
  for (const g of grades) {
    if (!g) continue;
    for (const k of ["exposure", "temperature", "tint", "contrast", "saturation"]) out[k] += g[k] || 0;
    const l = rgb3(g.lift, 0), ga = rgb3(g.gamma, 1), gn = rgb3(g.gain, 1);
    for (let i = 0; i < 3; i++) { out.lift[i] += l[i]; out.gamma[i] *= ga[i]; out.gain[i] *= gn[i]; }
  }
  return out;
}

// Matrix part: exposure and white balance (per-channel gains), contrast round mid-grey, then saturation.
function matrix(g) {
  const e = Math.pow(2, g.exposure);
  const wb = [e * Math.pow(2, g.temperature * 0.4), e * Math.pow(2, -g.tint * 0.3), e * Math.pow(2, -g.temperature * 0.4)];
  const c = 1 + g.contrast, off = 0.5 * (1 - c);
  const s = 1 + g.saturation, L = [0.2126, 0.7152, 0.0722];
  const rows = [];
  for (let i = 0; i < 3; i++) {
    const row = [];
    for (let j = 0; j < 3; j++) row.push(((i === j ? s : 0) + (1 - s) * L[j]) * c * wb[j]);
    rows.push(...row, 0, off);
  }
  rows.push(0, 0, 0, 1, 0);
  return rows.map((x) => x.toFixed(4)).join(" ");
}

export function createGrader(canvas) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("width", "0"); svg.setAttribute("height", "0");
  svg.style.position = "absolute";
  const id = "aw-grade-" + Math.random().toString(36).slice(2, 7);
  svg.innerHTML = `<filter id="${id}" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">
    <feColorMatrix type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0"/>
    <feComponentTransfer><feFuncR type="linear"/><feFuncG type="linear"/><feFuncB type="linear"/></feComponentTransfer>
    <feComponentTransfer><feFuncR type="gamma"/><feFuncG type="gamma"/><feFuncB type="gamma"/></feComponentTransfer>
  </filter>`;
  document.body.appendChild(svg);
  const [cm, lin, gam] = svg.querySelectorAll("feColorMatrix, feComponentTransfer");
  let key = "";
  return function set(g) {
    const k = JSON.stringify(g);
    if (k === key) return;
    key = k;
    cm.setAttribute("values", matrix(g));
    // lift/gain: out = c * (gain - lift) + lift; then gamma on the result
    [...lin.children].forEach((f, i) => { f.setAttribute("slope", (g.gain[i] - g.lift[i]).toFixed(4)); f.setAttribute("intercept", g.lift[i].toFixed(4)); });
    [...gam.children].forEach((f, i) => { f.setAttribute("amplitude", "1"); f.setAttribute("exponent", (1 / g.gamma[i]).toFixed(4)); f.setAttribute("offset", "0"); });
    canvas.style.filter = `url(#${id})`;
  };
}
