// Bruno und der Hut.
// Alles ist mit einem "Bleistift" auf Canvas gezeichnet. Die Linien zittern
// zehnmal pro Sekunde leicht (wie bei handgezeichneter Animation) und die
// Szene ist 1:1 an die Scrollposition gekoppelt.

const DW = 760;                 // Breite der Zeichnung in Zeichen-Einheiten
const ROOF = 560;
const BL = 300;                 // Gebäude links
const BR = 720;                 // Gebäude rechts
const GROUND = 6080;
const ARM_X = 282;
const HAT_GRAB_Y = GROUND - 30;
const REST_Y = 502;
const FLOOR0 = 640;
const FLOOR_H = 230;
const WIN_W = 90;
const WIN_H = 120;
const COLS = [330, 465, 600];
const FLOORS = Math.floor((GROUND - 300 - FLOOR0) / FLOOR_H) + 1;
const SPECIAL = { 2: 'zahn', 5: 'katze', 8: 'tauben', 11: 'kaktus', 14: 'trompete', 17: 'leer', 20: 'oma' };
const PAPER = '#f3efe6';
const INK = [40, 40, 46];
const RED = [192, 56, 44];
const UNITS_PER_METER = 88;

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const cv = document.getElementById('paper');
const ctx = cv.getContext('2d');
const ink = document.createElement('canvas');
const ic = ink.getContext('2d');
const paperCanvas = document.createElement('canvas');
const world = document.getElementById('world');
const hint = document.getElementById('hint');
const caps = [...document.querySelectorAll('.cap')];

let vw, vh, dpr, k, x0, lw, docH;
let sy = 0, top = 0, bottom = 0, handYd = REST_Y;
let grainPat = null;
let boil = 0, seedBase = 0, seq = 0;

// ---------------------------------------------------------------------------
// Zufall, der pro Linie und pro "Zitter-Bild" gleich bleibt

function hash(a, b, c) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul((b | 0) + 0x632be5ab, 0x165667b1) ^ Math.imul((c | 0) + 0x9e3779b1, 0x85ebca77);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function pen(seed) {
  seedBase = seed * 7919;
  seq = 0;
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

// ---------------------------------------------------------------------------
// Bleistift

function subdivide(pts, step) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1][0], ay = pts[i - 1][1], bx = pts[i][0], by = pts[i][1];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let s = 1; s <= n; s++) out.push([ax + (bx - ax) * s / n, ay + (by - ay) * s / n]);
  }
  return out;
}

function stroke(pts, o = {}) {
  if (pts.length < 2) return;
  const s = seedBase + (seq++) * 977;
  const w = (o.w ?? 1.5) * lw / k;
  const a = o.a ?? 0.85;
  const j = (o.j ?? 0.85) / k;
  const passes = o.passes ?? 2;
  const col = o.rgb ?? INK;
  let p = o.raw ? pts : subdivide(pts, 12 / k);

  const over = o.over ?? 0;
  if (over && p.length > 1) {
    p = p.slice();
    const ext = (q0, q1, amt) => {
      const dx = q0[0] - q1[0], dy = q0[1] - q1[1], L = Math.hypot(dx, dy) || 1;
      return [q0[0] + dx / L * amt, q0[1] + dy / L * amt];
    };
    p[0] = ext(p[0], p[1], hash(s, 31, boil) * over / k);
    p[p.length - 1] = ext(p[p.length - 1], p[p.length - 2], hash(s, 32, boil) * over / k);
  }

  for (let q = 0; q < passes; q++) {
    const ox = (hash(s, 9001 + q, boil) - 0.5) * 1.6 / k;
    const oy = (hash(s, 9101 + q, boil) - 0.5) * 1.6 / k;
    ic.beginPath();
    for (let i = 0; i < p.length; i++) {
      const id = o.ids ? o.ids[i] : i;
      const x = p[i][0] + ox + (hash(s, id * 2 + q * 50021, boil) - 0.5) * 2 * j;
      const y = p[i][1] + oy + (hash(s, id * 2 + 1 + q * 50021, boil) - 0.5) * 2 * j;
      if (i) ic.lineTo(x, y); else ic.moveTo(x, y);
    }
    ic.lineWidth = q ? w * 0.6 : w;
    ic.strokeStyle = rgba(col, q ? a * 0.45 : a);
    ic.stroke();
  }
}

function line(x1, y1, x2, y2, o = {}) {
  stroke([[x1, y1], [x2, y2]], { over: 3, ...o });
}

function poly(pts, o = {}) {
  stroke([...pts, pts[0]], o);
}

function rect(x, y, w, h, o = {}) {
  line(x, y, x + w, y, o);
  line(x + w, y, x + w, y + h, o);
  line(x + w, y + h, x, y + h, o);
  line(x, y + h, x, y, o);
}

function ellipse(cx, cy, rx, ry, o = {}) {
  const s = seedBase + seq * 977 + 13;
  const a0 = hash(s, 1, boil) * Math.PI * 2;
  const turn = Math.PI * 2 * (1.03 + hash(s, 2, boil) * 0.08);
  const n = Math.max(10, Math.ceil(Math.PI * (rx + ry) / (7 / k)));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = a0 + turn * i / n;
    pts.push([cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]);
  }
  if (o.fill) {
    ic.beginPath();
    ic.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ic.fillStyle = o.fill;
    ic.fill();
  }
  stroke(pts, { raw: true, ...o });
}

function dot(x, y, r, o = {}) {
  const s = seedBase + (seq++) * 977;
  ic.beginPath();
  ic.arc(x + (hash(s, 1, boil) - 0.5) / k, y + (hash(s, 2, boil) - 0.5) / k, r, 0, Math.PI * 2);
  ic.fillStyle = rgba(o.rgb ?? INK, o.a ?? 0.9);
  ic.fill();
}

function qcurve(p0, c, p1, n = 10) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]]);
  }
  return out;
}

function hatch(pathFn, bx, by, bw, bh, angle = -0.8, gap = 6, o = {}) {
  ic.save();
  ic.beginPath();
  pathFn();
  ic.clip();
  const cx = bx + bw / 2, cy = by + bh / 2, r = Math.hypot(bw, bh) / 2 + 4;
  const ca = Math.cos(angle), sa = Math.sin(angle);
  for (let d = -r; d <= r; d += gap) {
    const px = cx - sa * d, py = cy + ca * d;
    stroke([[px - ca * r, py - sa * r], [px + ca * r, py + sa * r]], { passes: 1, a: o.a ?? 0.38, w: o.w ?? 0.9, j: 0.5, rgb: o.rgb });
  }
  ic.restore();
}

function write(str, x, y, size, o = {}) {
  ic.save();
  ic.translate(x, y);
  ic.rotate((o.rot ?? 0) + (hash(seedBase + (seq++) * 977, 3, boil) - 0.5) * 0.05);
  ic.font = `${o.bold ? 700 : 400} ${size}px Caveat, "Segoe Print", "Bradley Hand", cursive`;
  ic.textAlign = o.align ?? 'left';
  ic.fillStyle = rgba(o.rgb ?? INK, o.a ?? 0.88);
  ic.fillText(str, 0, 0);
  ic.restore();
}

// Senkrechte und waagrechte Linien, deren Zittern an der Welt verankert ist,
// damit sie beim Scrollen nicht flimmern.
function vline(x, y1, y2, o = {}) {
  const a = Math.max(y1, top - 40), b = Math.min(y2, bottom + 40);
  if (b <= a) return;
  const step = 14;
  const pts = [[x, a]], ids = [Math.floor(a / step)];
  for (let y = Math.ceil(a / step) * step; y < b; y += step) { pts.push([x, y]); ids.push(y / step + 7); }
  pts.push([x, b]); ids.push(Math.floor(b / step) + 3);
  stroke(pts, { raw: true, ids, ...o });
}

function hline(x1, x2, y, o = {}) {
  const step = 14;
  const pts = [[x1, y]], ids = [Math.floor(x1 / step)];
  for (let x = Math.ceil(x1 / step) * step; x < x2; x += step) { pts.push([x, y]); ids.push(x / step + 7); }
  pts.push([x2, y]); ids.push(Math.floor(x2 / step) + 3);
  stroke(pts, { raw: true, ids, ...o });
}

const visible = (y1, y2, pad = 60) => y2 > top - pad && y1 < bottom + pad;

// ---------------------------------------------------------------------------
// Zustand

const hat = { state: 'head', t0: 0, x: 0, y: 0, rot: 0, sx: 0, sy: 0, endY: 0 };
let bloom = false;
let pointer = { x: -1, y: -1, t: -1e9 };
const doodles = [];
const bubbles = [];
let bruno = { S: [0, 0], H: [0, 0], head: [0, 0], lean: 0 };

// ---------------------------------------------------------------------------
// Papier und Körnung

function makePaper() {
  paperCanvas.width = cv.width;
  paperCanvas.height = cv.height;
  const pc = paperCanvas.getContext('2d');
  pc.fillStyle = PAPER;
  pc.fillRect(0, 0, cv.width, cv.height);

  const tile = document.createElement('canvas');
  tile.width = tile.height = 256;
  const tc = tile.getContext('2d');
  const img = tc.createImageData(256, 256);
  for (let i = 0; i < 256 * 256; i++) {
    const dark = Math.random() < 0.5;
    const v = dark ? 90 : 255;
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v - (dark ? 6 : 4);
    img.data[i * 4 + 2] = v - (dark ? 14 : 10);
    img.data[i * 4 + 3] = Math.random() * (dark ? 14 : 22);
  }
  tc.putImageData(img, 0, 0);
  pc.fillStyle = pc.createPattern(tile, 'repeat');
  pc.fillRect(0, 0, cv.width, cv.height);

  const g = pc.createRadialGradient(cv.width / 2, cv.height / 2, Math.min(cv.width, cv.height) * 0.3,
    cv.width / 2, cv.height / 2, Math.hypot(cv.width, cv.height) * 0.6);
  g.addColorStop(0, 'rgba(120,100,70,0)');
  g.addColorStop(1, 'rgba(120,100,70,0.12)');
  pc.fillStyle = g;
  pc.fillRect(0, 0, cv.width, cv.height);
}

function makeGrain() {
  const g = document.createElement('canvas');
  g.width = g.height = 192;
  const gc = g.getContext('2d');
  const img = gc.createImageData(192, 192);
  for (let i = 0; i < 192 * 192; i++) {
    img.data[i * 4 + 3] = Math.random() < 0.45 ? Math.pow(Math.random(), 1.6) * 255 : 0;
  }
  gc.putImageData(img, 0, 0);
  grainPat = ic.createPattern(g, 'repeat');
}

// ---------------------------------------------------------------------------
// Layout

function layout() {
  vw = document.documentElement.clientWidth;
  vh = innerHeight;
  dpr = Math.min(devicePixelRatio || 1, 2);
  cv.width = ink.width = Math.round(vw * dpr);
  cv.height = ink.height = Math.round(vh * dpr);
  cv.style.width = vw + 'px';
  cv.style.height = vh + 'px';

  const colW = Math.min(vw - 24, 980);
  k = colW / DW;
  x0 = (vw - colW) / 2;
  lw = clamp(k, 0.75, 1.25);
  docH = Math.ceil(HAT_GRAB_Y * k + 0.45 * vh + 6);
  world.style.height = docH + 'px';
  world.style.setProperty('--k', k.toFixed(3));

  for (const el of caps) {
    el.style.top = (Number(el.dataset.y) * k) + 'px';
    el.style.left = (x0 + 14 * k) + 'px';
    el.style.width = el.classList.contains('big') ? 'auto' : Math.max(150, 252 * k) + 'px';
    el.style.setProperty('--r', (Number(el.dataset.r || 0)) + 'deg');
  }

  makePaper();
  makeGrain();
}

// ---------------------------------------------------------------------------
// Himmel

const clouds = [
  [60, 120, 1.0], [520, 60, 0.8], [180, 900, 0.9], [-40, 1600, 1.1], [120, 2300, 0.8],
  [800, 1400, 1.0], [40, 3000, 1.0], [160, 3700, 0.7], [820, 3300, 0.9], [-20, 4400, 1.0],
  [150, 5000, 0.8], [830, 5200, 1.0], [850, 700, 0.8], [880, 2500, 0.9], [860, 4300, 0.8],
];

function cloud(cx, cy, s) {
  const pts = [];
  const n = 40;
  for (let i = 0; i <= n; i++) {
    const a = Math.PI + (i / n) * Math.PI * 2;
    const bump = 1 + 0.18 * Math.abs(Math.sin(a * 3.5));
    const ry = a > Math.PI * 2 && a < Math.PI * 3 ? 0.35 : 1;
    pts.push([cx + Math.cos(a) * 62 * s * bump, cy + Math.sin(a) * 24 * s * bump * ry]);
  }
  stroke(pts, { raw: true, a: 0.6, w: 1.2 });
}

function drawSky(t) {
  // Wolken mit Parallaxe: sie ziehen langsamer vorbei als der Rest
  clouds.forEach((c, i) => {
    const y = c[1] + (sy / k) * 0.35;
    if (!visible(y - 40, y + 40)) return;
    pen(50 + i);
    cloud(c[0] + Math.sin(t * 0.1 + i) * 10, y, c[2]);
  });

  // Ballon, der beim Scrollen mitsteigt
  const by = 1300 + (sy / k) * 0.55;
  const bx = 800 + Math.sin(t * 0.7) * 6;
  if (visible(by - 60, by + 120)) {
    pen(60);
    ellipse(bx, by, 22, 27, { fill: PAPER });
    hatch(() => ic.ellipse(bx, by, 22, 27, 0, 0, Math.PI * 2), bx - 22, by - 27, 44, 54, 0.7, 5, { a: 0.25, rgb: RED });
    stroke(qcurve([bx, by + 27], [bx - 10, by + 70], [bx + 6, by + 110], 10), { w: 0.9 });
  }

  if (!visible(0, 520)) return;

  // Sonne
  pen(70);
  ellipse(690, 140, 32, 32);
  for (let i = 0; i < 12; i++) {
    const a = t * 0.12 + i * Math.PI / 6;
    line(690 + Math.cos(a) * 42, 140 + Math.sin(a) * 42, 690 + Math.cos(a) * (56 + (i % 2) * 8), 140 + Math.sin(a) * (56 + (i % 2) * 8), { w: 1.1 });
  }

  // Vögel
  const xl = -x0 / k - 60, xr = (vw - x0) / k + 60;
  for (let i = 0; i < 4; i++) {
    pen(80 + i);
    const span = xr - xl;
    const x = xr - ((t * (28 + i * 6) + i * 260) % span);
    const y = 120 + i * 48 + Math.sin(t * 0.8 + i) * 10;
    const f = Math.sin(t * 7 + i * 2) * 5;
    stroke([[x - 9, y - 4 + f], [x - 3, y - 1], [x, y + 1], [x + 3, y - 1], [x + 9, y - 4 + f]], { w: 1.2 });
  }

  // Flugzeug mit Banner
  pen(90);
  const span = xr - xl + 400;
  const px = xr + 200 - ((t * 34) % span);
  const py = 300 + Math.sin(t * 0.5) * 8;
  ellipse(px, py, 26, 7, { fill: PAPER });
  stroke([[px - 2, py], [px + 8, py + 16], [px + 14, py + 16], [px + 8, py]]);
  stroke([[px + 18, py - 4], [px + 26, py - 16], [px + 30, py - 16], [px + 26, py - 3]]);
  dot(px - 18, py - 1, 1.4);
  line(px + 26, py, px + 70, py + 2, { w: 0.8 });
  const bw = 150;
  const wave = (u) => Math.sin(t * 4 + u * 0.06) * 4;
  const top1 = [], bot1 = [];
  for (let u = 0; u <= bw; u += 10) { top1.push([px + 70 + u, py - 14 + wave(u)]); bot1.push([px + 70 + u, py + 18 + wave(u)]); }
  stroke(top1, { w: 1.1 });
  stroke(bot1, { w: 1.1 });
  line(px + 70, py - 14 + wave(0), px + 70, py + 18 + wave(0), { w: 1.1 });
  line(px + 70 + bw, py - 14 + wave(bw), px + 70 + bw, py + 18 + wave(bw), { w: 1.1 });
  write('SEHR UNNÖTIG', px + 84, py + 9 + wave(70), 20, { bold: true });

  // Windstösse, solange der Hut fliegt
  if (hat.state === 'fly') {
    pen(95);
    for (let i = 0; i < 3; i++) {
      const wx = 360 - ((t - hat.t0) * 260 + i * 70) % 420;
      const wy = 330 + i * 40;
      stroke([[wx, wy], [wx - 40, wy - 2], [wx - 70, wy + 4], [wx - 76, wy - 6], [wx - 66, wy - 10]], { w: 1, a: 0.5 });
    }
  }
}

// ---------------------------------------------------------------------------
// Gebäude

function plainWindow(wx, wy, i) {
  rect(wx, wy, WIN_W, WIN_H);
  line(wx + WIN_W / 2, wy, wx + WIN_W / 2, wy + WIN_H, { a: 0.55, w: 1.1 });
  line(wx - 6, wy + WIN_H + 4, wx + WIN_W + 6, wy + WIN_H + 4);
  const type = Math.floor(hash(i, 77, 1) * 6);
  if (type === 0) {
    stroke(qcurve([wx + 3, wy + 4], [wx + 12, wy + 60], [wx + 6, wy + WIN_H - 4], 8), { w: 1, a: 0.6 });
    stroke(qcurve([wx + WIN_W - 3, wy + 4], [wx + WIN_W - 12, wy + 60], [wx + WIN_W - 6, wy + WIN_H - 4], 8), { w: 1, a: 0.6 });
  } else if (type === 1) {
    const px = wx + 22;
    stroke([[px - 9, wy + WIN_H - 14], [px + 9, wy + WIN_H - 14], [px + 7, wy + WIN_H], [px - 7, wy + WIN_H], [px - 9, wy + WIN_H - 14]], { w: 1.1 });
    for (let l = 0; l < 4; l++) stroke(qcurve([px, wy + WIN_H - 14], [px - 14 + l * 9, wy + WIN_H - 34], [px - 16 + l * 11, wy + WIN_H - 42], 5), { w: 1 });
  } else if (type === 2) {
    for (let l = 0; l < 6; l++) line(wx + 3, wy + 8 + l * 7, wx + WIN_W - 3, wy + 8 + l * 7, { w: 0.8, a: 0.5, passes: 1 });
  } else if (type === 3) {
    hatch(() => ic.rect(wx, wy, WIN_W, WIN_H), wx, wy, WIN_W, WIN_H, -0.8, 7, { a: 0.3 });
    hatch(() => ic.rect(wx, wy, WIN_W, WIN_H), wx, wy, WIN_W, WIN_H, 0.8, 9, { a: 0.18 });
  } else if (type === 4) {
    line(wx + 66, wy, wx + 66, wy + 30, { w: 0.8 });
    stroke([[wx + 58, wy + 38], [wx + 62, wy + 30], [wx + 70, wy + 30], [wx + 74, wy + 38], [wx + 58, wy + 38]], { w: 1 });
  }
}

function nearness(wy) {
  return clamp(1 - Math.abs(handYd - (wy + 60)) / 320, 0, 1);
}

function specialWindow(kind, wx, wy, t, n) {
  const W = WIN_W, H = WIN_H;
  rect(wx, wy, W, H);
  line(wx - 6, wy + H + 4, wx + W + 6, wy + H + 4);
  hatch(() => ic.rect(wx, wy, W, 24), wx, wy, W, 24, -0.7, 6, { a: 0.16 });

  if (kind === 'zahn') {
    const hx = wx + 52, hy = wy + 64;
    stroke(qcurve([wx + 22, wy + H], [hx, wy + 76], [wx + 84, wy + H], 10));
    ellipse(hx + 6, hy - 22, 9, 8, { fill: PAPER });
    ellipse(hx, hy, 17, 19, { fill: PAPER });
    const look = -3.5 * n;
    dot(hx - 6 + look, hy - 4, 1.8);
    dot(hx + 6 + look, hy - 4, 1.8);
    if (n > 0.55) ellipse(hx - 1, hy + 9, 3, 4);
    const bx = hx - 9 + Math.sin(t * 16) * 4 * (1 - n);
    line(bx, hy + 9, bx - 24, hy + 15, { w: 1.4 });
    rect(bx - 2, hy + 5, 7, 4, { w: 1 });
    for (let i = 0; i < 3; i++) ellipse(hx - 6 + i * 4, hy + 13 + (i % 2) * 2, 2.2, 2.2, { w: 0.9, a: 0.6 });
    if (n > 0.55) write('!', hx - 4, hy - 32, 34, { bold: true });
  }

  if (kind === 'katze') {
    const sill = wy + H;
    const bx = wx + 54, by = sill - 14;
    const sw = Math.sin(t * 2.2) * 8;
    stroke(qcurve([bx + 22, by + 4], [bx + 36, sill + 12], [bx + 26 + sw, sill + 48], 10), { w: 1.8 });
    ellipse(bx, by, 24, 14, { fill: PAPER });
    const hx = wx + 30, hy = sill - 32;
    stroke([[hx - 10, hy - 5], [hx - 8, hy - 21], [hx - 1, hy - 11]]);
    stroke([[hx + 3, hy - 11], [hx + 9, hy - 21], [hx + 11, hy - 4]]);
    ellipse(hx, hy, 12, 11, { fill: PAPER });
    const lx = -3 * n;
    line(hx - 5 + lx, hy - 3, hx - 5 + lx, hy + 2, { w: 1.7 });
    line(hx + 4 + lx, hy - 3, hx + 4 + lx, hy + 2, { w: 1.7 });
    line(hx - 4, hy + 4, hx - 19, hy + 2, { w: 0.7, a: 0.5 });
    line(hx - 4, hy + 6, hx - 18, hy + 9, { w: 0.7, a: 0.5 });
    if (n > 0.2) {
      const swipe = Math.max(0, Math.sin(t * 7)) * n;
      const px = hx - 8 - 44 * swipe, py = hy + 14 - 8 * swipe;
      stroke([[hx - 4, hy + 12], [px, py]], { w: 1.8 });
      ellipse(px - 3, py, 4.5, 3.8, { fill: PAPER });
    }
  }

  if (kind === 'tauben') {
    rect(wx + 30, wy + 12, 38, 34, { w: 1.2 });
    line(wx + 34, wy + 46, wx + 30, wy + 72, { w: 1 });
    line(wx + 64, wy + 46, wx + 68, wy + 72, { w: 1 });
    write('BROT', wx + 35, wy + 23, 11, { bold: true });
    stroke([[wx + 34, wy + 27], [wx + 44, wy + 31], [wx + 52, wy + 29], [wx + 64, wy + 43]], { w: 1.1 });
    line(wx + 6, wy + 97, wx + 84, wy + 97);
    line(wx + 14, wy + 97, wx + 14, wy + H, { w: 1.1 });
    line(wx + 76, wy + 97, wx + 76, wy + H, { w: 1.1 });
    [[20, 1], [46, 0], [70, -1]].forEach(([dx, face], i) => {
      const px = wx + dx, py = wy + 87;
      const dir = n > 0.5 ? -1 : (face || (Math.sin(t * 1.5 + i) > 0 ? 1 : -1));
      ellipse(px, py, 10, 8, { fill: PAPER });
      const hx = px + dir * 7, hy = py - 11 + (n > 0.5 ? 0 : Math.sin(t * 5 + i * 2) * 1.3);
      ellipse(hx, hy, 5, 5, { fill: PAPER });
      stroke([[hx + dir * 4, hy - 1], [hx + dir * 8, hy + 1], [hx + dir * 4, hy + 2]], { w: 1 });
      dot(hx + dir * 1.5, hy - 1, 1.1);
      if (n > 0.6) write('?', hx - 3, hy - 9, 15, { bold: true });
    });
  }

  if (kind === 'kaktus') {
    if (n > 0.7) bloom = true;
    const cx = wx + 34, base = wy + H;
    const body = [[cx - 7, base - 24], [cx - 7, base - 62], ...qcurve([cx - 7, base - 62], [cx, base - 76], [cx + 7, base - 62], 6).slice(1), [cx + 7, base - 24]];
    stroke(body);
    stroke([[cx - 7, base - 38], [cx - 19, base - 38], [cx - 19, base - 54], [cx - 14, base - 56], [cx - 14, base - 44], [cx - 7, base - 44]], { w: 1.2 });
    for (let i = 0; i < 6; i++) {
      line(cx - 8, base - 30 - i * 6, cx - 11, base - 32 - i * 6, { w: 0.7, a: 0.5, passes: 1 });
      line(cx + 8, base - 28 - i * 6, cx + 11, base - 30 - i * 6, { w: 0.7, a: 0.5, passes: 1 });
    }
    stroke([[cx - 13, base - 24], [cx + 13, base - 24], [cx + 10, base], [cx - 10, base], [cx - 13, base - 24]]);
    if (bloom) {
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2 + 0.3;
        ellipse(cx + Math.cos(a) * 5, base - 74 + Math.sin(a) * 5, 3.6, 3.6, { fill: PAPER, w: 1, rgb: RED });
      }
      dot(cx, base - 74, 1.8, { rgb: RED });
    }
    const cy = wy + 46 + Math.sin(t * 1.3) * 2;
    rect(wx + 60, cy, 22, 16, { w: 1.2 });
    line(wx + 60, cy + 6, wx + 46, cy - 3, { w: 1.2 });
    stroke(qcurve([wx + 64, cy], [wx + 71, cy - 11], [wx + 78, cy], 5), { w: 1.1 });
    line(wx + 82, cy + 8, wx + W, cy + 14, { w: 1.4 });
    for (let i = 0; i < 4; i++) {
      const ph = (t * 1.6 + i / 4) % 1;
      dot(wx + 45 - ph * 4, cy + ph * 26, 1.2, { a: 0.7 * (1 - ph) });
    }
  }

  if (kind === 'trompete') {
    const hx = wx + 62, hy = wy + 58;
    stroke(qcurve([wx + 36, wy + H], [hx, wy + 74], [wx + 90, wy + H], 10));
    ellipse(hx, hy, 16, 18, { fill: PAPER });
    ellipse(hx - 13, hy + 6, 6, 5 + Math.sin(t * 6) * 1, { fill: PAPER });
    line(hx - 8, hy - 5, hx - 3, hy - 5, { w: 1.2 });
    line(hx + 3, hy - 5, hx + 8, hy - 5, { w: 1.2 });
    line(hx - 18, hy + 7, wx + 21, hy + 7, { w: 1.6 });
    for (let i = 0; i < 3; i++) line(hx - 32 + i * 6, hy + 7, hx - 32 + i * 6, hy, { w: 1 });
    ellipse(wx + 16, hy + 7, 5, 11, { fill: PAPER });
    const bad = n > 0.45;
    for (let i = 0; i < 3; i++) {
      const ph = (t * 0.45 + i / 3) % 1;
      const nx = wx + 6 - ph * 50 + Math.sin(ph * 9 + i) * 6, ny = hy - 6 - ph * 70;
      write(bad ? '♫' : '♪', nx, ny, bad ? 20 + Math.sin(t * 20 + i) * 4 : 18,
        { a: 0.85 * (1 - ph), rot: bad ? Math.sin(t * 9 + i) * 0.8 : 0 });
    }
    if (bad) write('pfrrrt', wx + 8, wy + 22, 16, { rot: -0.2 });
  }

  if (kind === 'leer') {
    line(wx + 22, wy + 4, wx + 26, wy + 40, { w: 0.9 });
    line(wx + 68, wy + 4, wx + 64, wy + 40, { w: 0.9 });
    rect(wx + 14, wy + 40, 62, 32, { w: 1.2 });
    write('ZU', wx + 38, wy + 54, 12, { bold: true });
    write('VERMIETEN', wx + 18, wy + 68, 11, { bold: true });
    const drop = 8 + 76 * n;
    line(wx + 80, wy + 2, wx + 80, wy + drop, { w: 0.6, a: 0.6, passes: 1 });
    for (let i = 0; i < 4; i++) {
      line(wx + 80, wy + drop + 1 + i * 1.6, wx + 73, wy + drop - 2 + i * 3.5, { w: 0.6, passes: 1 });
      line(wx + 80, wy + drop + 1 + i * 1.6, wx + 87, wy + drop - 2 + i * 3.5, { w: 0.6, passes: 1 });
    }
    ellipse(wx + 80, wy + drop + 4, 3, 3.6, { fill: rgba(INK, 0.85), w: 0.8 });
  }

  if (kind === 'oma') {
    const hx = wx + 48, hy = wy + 58;
    stroke(qcurve([wx + 16, wy + H], [hx, wy + 72], [wx + 80, wy + H], 10));
    ellipse(hx, hy - 22, 10, 7, { fill: PAPER });
    ellipse(hx, hy, 17, 19, { fill: PAPER });
    for (let i = 0; i < 4; i++) ellipse(hx - 12 + i * 8, hy - 15, 3.5, 3, { w: 0.8, a: 0.6 });
    ellipse(hx - 7, hy - 2, 5, 4.5, { w: 1 });
    ellipse(hx + 7, hy - 2, 5, 4.5, { w: 1 });
    line(hx - 2, hy - 2, hx + 2, hy - 2, { w: 0.9 });
    dot(hx - 7 - 2 * n, hy - 2, 1.3);
    dot(hx + 7 - 2 * n, hy - 2, 1.3);
    stroke(qcurve([hx - 5, hy + 9], [hx, hy + 12], [hx + 5, hy + 9], 4), { w: 1.1 });
    const kn = Math.sin(t * 7) * 3;
    line(hx - 22, hy + 36 + kn, hx + 8, hy + 22 - kn, { w: 1.2 });
    line(hx + 22, hy + 36 - kn, hx - 8, hy + 22 + kn, { w: 1.2 });
    if (n > 0.5) write('Kalt heute.', hx - 4, wy - 10, 17, { rot: -0.05 });
  }
}

function drawScarf(t) {
  const wx = COLS[0], wy = FLOOR0 + 20 * FLOOR_H;
  const start = wy + WIN_H + 6, end = GROUND - 90;
  if (!visible(wy + 80, end)) return;
  pen(400);
  const x = wx + 46;
  const center = [[wx + 48, wy + 92], [x - 2, start]];
  for (let y = Math.ceil(start / 16) * 16; y <= end; y += 16) {
    if (y < top - 40 || y > bottom + 40) continue;
    const u = (y - start) / (end - start);
    center.push([x + Math.sin(y * 0.006 - t * 1.1) * 12 * u, y]);
  }
  if (center.length < 3) return;
  const L = center.map(p => [p[0] - 8, p[1]]);
  const R = center.map(p => [p[0] + 8, p[1]]);
  ic.beginPath();
  L.forEach((p, i) => i ? ic.lineTo(...p) : ic.moveTo(...p));
  for (let i = R.length - 1; i >= 0; i--) ic.lineTo(...R[i]);
  ic.fillStyle = PAPER;
  ic.fill();
  stroke(L, { raw: true, w: 1.2 });
  stroke(R, { raw: true, w: 1.2 });
  for (let i = 2; i < center.length; i += 2) {
    const [cx, cy] = center[i];
    line(cx - 8, cy, cx + 8, cy, { w: 2.2, a: 0.55, passes: 1 });
  }
  const last = center[center.length - 1];
  if (last[1] >= end - 1) {
    for (let i = 0; i < 4; i++) line(last[0] - 6 + i * 4, end, last[0] - 7 + i * 4.5, end + 12, { w: 0.9 });
  }
}

function drawBuilding(t) {
  pen(200);
  vline(BL, ROOF, GROUND, { w: 1.8 });
  vline(BL + 5, ROOF + 14, GROUND, { w: 0.8, a: 0.5 });
  vline(BR, ROOF, GROUND, { w: 1.8 });

  // Schattenstreifen an der linken Kante, an der Welt verankert
  const a = Math.max(ROOF + 14, top - 20), b = Math.min(GROUND, bottom + 20);
  for (let y = Math.ceil(a / 8) * 8; y < b; y += 8) {
    pen(10000 + y);
    stroke([[BL + 6, y + 8], [BL + 16, y]], { passes: 1, a: 0.3, w: 0.8, j: 0.4 });
  }

  // Regenrohr
  pen(210);
  vline(BR - 14, ROOF + 14, GROUND, { w: 1.1 });
  vline(BR - 8, ROOF + 14, GROUND, { w: 1.1 });
  for (let y = ROOF + 200; y < GROUND; y += 400) {
    if (!visible(y, y + 10)) continue;
    pen(220 + y);
    rect(BR - 17, y, 12, 6, { w: 0.9 });
  }

  // Dach
  if (visible(ROOF - 160, ROOF + 20)) {
    pen(230);
    line(BL - 6, ROOF, BR + 6, ROOF, { w: 1.8 });
    line(BL - 6, ROOF + 14, BR + 6, ROOF + 14, { w: 1.2 });
    line(BL - 6, ROOF, BL - 6, ROOF + 14, { w: 1.2 });
    line(BR + 6, ROOF, BR + 6, ROOF + 14, { w: 1.2 });
    rect(560, ROOF - 44, 30, 44, { w: 1.4 });
    rect(556, ROOF - 52, 38, 8, { w: 1.2 });
    for (let i = 0; i < 4; i++) {
      const ph = (t * 0.35 + i / 4) % 1;
      const r = 5 + ph * 12;
      ellipse(575 + Math.sin(ph * 6 + i) * 8 + ph * 20, ROOF - 60 - ph * 90, r, r * 0.8, { a: 0.5 * (1 - ph), w: 1 });
    }
    line(650, ROOF, 650, ROOF - 110, { w: 1.4 });
    line(632, ROOF - 92, 668, ROOF - 92, { w: 1.2 });
    line(638, ROOF - 76, 662, ROOF - 76, { w: 1.2 });
    line(626, ROOF - 108, 674, ROOF - 108, { w: 1.2 });
  }

  // Fenster
  for (let f = 0; f < FLOORS; f++) {
    const wy = FLOOR0 + f * FLOOR_H;
    if (!visible(wy - 50, wy + WIN_H + 60)) continue;
    for (let c = 0; c < 3; c++) {
      pen(1000 + f * 3 + c);
      if (c === 0 && SPECIAL[f]) specialWindow(SPECIAL[f], COLS[c], wy, t, nearness(wy));
      else plainWindow(COLS[c], wy, f * 3 + c);
    }
    pen(1500 + f);
    write(String(FLOORS - f), BR - 34, wy + 14, 13, { a: 0.5 });
  }

  // Erdgeschoss
  if (visible(GROUND - 220, GROUND)) {
    pen(300);
    rect(470, GROUND - 170, 80, 170, { w: 1.6 });
    line(510, GROUND - 170, 510, GROUND, { w: 1 });
    dot(500, GROUND - 82, 2.2);
    dot(520, GROUND - 82, 2.2);
    rect(478, GROUND - 210, 64, 26, { w: 1.2 });
    write('Nr. 7', 492, GROUND - 191, 17, { bold: true });
    rect(340, GROUND - 160, 90, 100);
    rect(600, GROUND - 160, 90, 100);
    write('Kiosk', 620, GROUND - 120, 22, { bold: true });
    write('(zu)', 628, GROUND - 98, 16);
  }
}

// ---------------------------------------------------------------------------
// Strasse

function drawStreet(t) {
  if (!visible(GROUND - 300, GROUND + 400)) return;
  const xl = -x0 / k - 20, xr = (vw - x0) / k + 20;
  pen(500);
  hline(xl, xr, GROUND, { w: 1.8 });
  hline(xl, xr, GROUND + 26, { w: 1.2 });
  for (let x = Math.floor(xl / 90) * 90; x < xr; x += 90) {
    pen(510 + Math.round(x / 90));
    line(x, GROUND + 160, x + 44, GROUND + 160, { w: 2, a: 0.6 });
  }
  for (let x = Math.floor(xl / 60) * 60; x < xr; x += 60) {
    pen(600 + Math.round(x / 60));
    line(x, GROUND, x - 3, GROUND + 26, { w: 0.8, a: 0.4, passes: 1 });
  }

  // Laterne
  pen(700);
  line(40, GROUND, 40, GROUND - 280, { w: 1.8 });
  line(46, GROUND, 46, GROUND - 276, { w: 1 });
  stroke(qcurve([43, GROUND - 278], [50, GROUND - 312], [88, GROUND - 300], 8), { w: 1.6 });
  stroke([[76, GROUND - 300], [100, GROUND - 300], [96, GROUND - 286], [80, GROUND - 286], [76, GROUND - 300]], { w: 1.2 });

  // Schnecke
  pen(720);
  const snX = 200, snY = GROUND;
  const awake = hat.state !== 'ground' && hat.state !== 'head' && hat.state !== 'fly';
  stroke([[snX - 30, snY - 2], [snX + 16, snY - 2], [snX + 20, snY - 6]], { w: 1.3 });
  stroke(qcurve([snX - 26, snY - 2], [snX - 34, snY - 12], [snX - 26, snY - 16], 5), { w: 1.3 });
  line(snX - 28, snY - 15, snX - 33, snY - 28, { w: 0.9 });
  line(snX - 24, snY - 15, snX - 24, snY - 29, { w: 0.9 });
  dot(snX - 33, snY - 29, 1.6);
  dot(snX - 24, snY - 30, 1.6);
  const sp = [];
  for (let i = 0; i <= 50; i++) {
    const a = i / 50 * Math.PI * 4.4;
    const r = 15 - i * 0.26;
    sp.push([snX + Math.cos(a) * r, snY - 16 + Math.sin(a) * r]);
  }
  stroke(sp, { raw: true, w: 1.2 });
  if (awake) {
    write('?', snX - 34, snY - 40, 22, { bold: true });
  } else {
    for (let i = 0; i < 3; i++) {
      const ph = (t * 0.4 + i / 3) % 1;
      write('z', snX - 10 + ph * 26, snY - 40 - ph * 40, 12 + ph * 10, { a: 0.7 * (1 - ph) });
    }
  }
}

// ---------------------------------------------------------------------------
// Bruno, sein Arm und der Hut

function hatPathDome(path) {
  return [...qcurve([-18, 0], [-20, -30], [0, -28], 8), ...qcurve([0, -28], [20, -30], [18, 0], 8).slice(1)];
}
const DOME = hatPathDome();

function drawHat(x, y, rot, s = 1) {
  pen(7);
  ic.save();
  ic.translate(x, y);
  ic.rotate(rot);
  ic.scale(s, s);
  ellipse(0, 0, 28, 5.5, { rgb: RED, fill: PAPER, w: 1.4 });
  ic.beginPath();
  DOME.forEach((p, i) => i ? ic.lineTo(p[0], p[1]) : ic.moveTo(p[0], p[1]));
  ic.closePath();
  ic.fillStyle = PAPER;
  ic.fill();
  hatch(() => { DOME.forEach((p, i) => i ? ic.lineTo(p[0], p[1]) : ic.moveTo(p[0], p[1])); ic.closePath(); },
    -20, -30, 40, 30, -0.9, 3.4, { rgb: RED, a: 0.5 });
  stroke(DOME, { rgb: RED, w: 1.5 });
  line(-18, -6, 18, -6, { rgb: RED, w: 3, a: 0.75 });
  ic.restore();
}

function offsetPts(pts, d) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    return [p[0] - dy / L * d, p[1] + dx / L * d];
  });
}

function computeHand() {
  const A = (sy + 0.55 * vh) / k;
  const A0 = (0.55 * vh) / k;
  const blend = Math.max(0, 1 - sy / (0.8 * vh));
  return clamp(A - Math.max(0, A0 - REST_Y) * blend, REST_Y, HAT_GRAB_Y + 4);
}

function drawBrunoAll(t, now) {
  const ext = clamp((handYd - REST_Y) / 700, 0, 1);
  const lean = -0.2 * ext;
  const fx = 352, fy = ROOF;
  const cs = Math.cos(lean), sn = Math.sin(lean);
  const rot = (px, py) => [fx + px * cs - py * sn, fy + px * sn + py * cs];
  const S = rot(-15, -106);
  const R = rot(-27, -58);
  const head = rot(0, -150);

  // Hand und Arm
  const C = [ARM_X + 4, ROOF + 8];
  const turnY = C[1] + 30;
  let H, center, ids;
  const wob = (y) => Math.sin(y * 0.011 - t * 1.6) * 6 * clamp((y - C[1]) / 200, 0, 1);
  if (handYd <= turnY) {
    const e = clamp((handYd - REST_Y) / (turnY - REST_Y), 0, 1);
    H = [lerp(R[0], ARM_X, e), lerp(R[1], turnY, e)];
    center = qcurve(S, [(S[0] + H[0]) / 2 - 8 * e, (S[1] + H[1]) / 2 - 16 * e], H, 12);
    ids = center.map((_, i) => i + 50000);
  } else {
    H = [ARM_X + wob(handYd), handYd];
    center = [];
    ids = [];
    if (C[1] > top - 80) {
      qcurve(S, [S[0] - 30, S[1] + 8], C, 12).forEach((p, i) => { center.push(p); ids.push(i + 50000); });
    }
    const step = 16;
    const y0 = Math.max(C[1] + 1, top - 40);
    for (let y = Math.ceil(y0 / step) * step; y < H[1]; y += step) {
      if (y > bottom + 40) break;
      center.push([ARM_X + wob(y), y]);
      ids.push(Math.round(y / step));
    }
    center.push(H);
    ids.push(Math.round(H[1] / step) + 99991);
  }
  bruno = { S, H, head, lean };

  // Bruno selbst (nur wenn sichtbar)
  if (visible(ROOF - 220, ROOF + 10)) drawBrunoBody(fx, fy, lean, t, ext, now);

  if (center.length >= 2) {
    pen(30);
    const Lp = offsetPts(center, -4.4), Rp = offsetPts(center, 4.4);
    ic.beginPath();
    Lp.forEach((p, i) => i ? ic.lineTo(p[0], p[1]) : ic.moveTo(p[0], p[1]));
    for (let i = Rp.length - 1; i >= 0; i--) ic.lineTo(Rp[i][0], Rp[i][1]);
    ic.closePath();
    ic.fillStyle = PAPER;
    ic.fill();
    stroke(Lp, { raw: true, ids, w: 1.4 });
    stroke(Rp, { raw: true, ids: ids.map(v => v + 333), w: 1.4 });
    if (center[0][1] < ROOF && visible(ROOF - 100, ROOF)) {
      const i = Math.min(3, center.length - 1);
      const c1 = offsetPts(center, -6.5)[i], c2 = offsetPts(center, 6.5)[i];
      line(c1[0], c1[1], c2[0], c2[1], { w: 1.4 });
    }
  }

  // Hand
  pen(40);
  const [hx, hy] = H;
  ellipse(hx, hy - 4, 8, 10, { fill: PAPER, w: 1.3 });
  ellipse(hx + 8, hy - 8, 3.4, 6, { fill: PAPER, w: 1.1 });
  for (let i = 0; i < 3; i++) line(hx - 5 + i * 4.5, hy + 3, hx - 5 + i * 4.5, hy + 9, { w: 1.1 });

  // Hut
  if (hat.state === 'head' || hat.state === 'head2') {
    const hp = rot(0, -184);
    drawHat(hp[0], hp[1], lean - 0.12, 1);
  } else if (hat.state === 'hand') {
    drawHat(hx, hy + 24, Math.sin(t * 2) * 0.08, 1);
  } else if (hat.state === 'ground') {
    if (visible(GROUND - 40, GROUND)) drawHat(ARM_X, GROUND - 2, 0.05, 1);
  } else if (hat.state === 'fly' || hat.state === 'return') {
    drawHat(hat.x, hat.y, hat.rot, 1);
  }

  // Armlänge
  if (ext > 0.04) {
    pen(45);
    const m = Math.max(0, (H[1] - REST_Y) + 50) / UNITS_PER_METER;
    const size = Math.max(19, 17 / k);
    write(`Arm: ${m.toFixed(1)} m`, hx - 16 / Math.min(1, k), hy + 2, size, { a: 0.75, align: 'right' });
  }
}

function drawBrunoBody(fx, fy, lean, t, ext, now) {
  pen(20);
  ic.save();
  ic.translate(fx, fy);
  ic.rotate(lean);

  const strained = ext > 0.05 && hat.state !== 'hand' && hat.state !== 'return' && hat.state !== 'head2';
  const happy = hat.state === 'hand' || hat.state === 'return' || hat.state === 'head2' || hat.state === 'head';

  line(-8, 0, -6, -46, { w: 1.5 });
  line(8, 0, 7, -46, { w: 1.5 });
  ellipse(-12, -2, 9, 4, { fill: PAPER, w: 1.3 });
  ellipse(12, -2, 9, 4, { fill: PAPER, w: 1.3 });

  const coat = [[-21, -44], [21, -44], [16, -116], [-16, -116]];
  ic.beginPath();
  coat.forEach((p, i) => i ? ic.lineTo(p[0], p[1]) : ic.moveTo(p[0], p[1]));
  ic.closePath();
  ic.fillStyle = PAPER;
  ic.fill();
  hatch(() => { coat.forEach((p, i) => i ? ic.lineTo(p[0], p[1]) : ic.moveTo(p[0], p[1])); ic.closePath(); },
    -22, -118, 44, 76, 0.9, 4.5, { a: 0.3 });
  poly(coat, { w: 1.5 });
  dot(0, -62, 1.8);
  dot(0, -80, 1.8);
  dot(0, -98, 1.8);
  stroke([[-8, -116], [0, -104], [8, -116]], { w: 1.1 });

  stroke(qcurve([16, -108], [28, -88], [25, -64], 6), { w: 1.4 });
  ellipse(26, -60, 5, 5, { fill: PAPER, w: 1.1 });

  ellipse(0, -150, 30, 34, { fill: PAPER, w: 1.6 });

  // Augen, die dem Zeiger, dem Hut oder der Hand folgen
  let tx = bruno.H[0], ty = bruno.H[1];
  if (now - pointer.t < 2500 && pointer.x >= 0) {
    tx = (pointer.x - x0) / k;
    ty = (pointer.y + sy) / k;
  } else if (hat.state === 'fly') {
    tx = hat.x; ty = hat.y;
  } else if (ext < 0.02 && hat.state !== 'ground') {
    tx = fx - 200; ty = fy - 160;
  }
  const hx = bruno.head[0], hy = bruno.head[1];
  const dl = Math.hypot(tx - hx, ty - hy) || 1;
  const lx = (tx - hx) / dl * 2.8, ly = (ty - hy) / dl * 2.8;
  for (const ex of [-11, 9]) {
    ellipse(ex, -156, 7, 8, { fill: PAPER, w: 1.2 });
    dot(ex + lx, -156 + ly, 2.7);
  }
  stroke([[-1, -149], [5, -140], [-2, -137]], { w: 1.2 });

  if (hat.state === 'fly') {
    ellipse(0, -128, 4, 5, { w: 1.3 });
  } else if (strained) {
    const pts = [];
    for (let i = 0; i <= 8; i++) pts.push([-10 + i * 2.5, -128 + (i % 2 ? -2.5 : 2.5)]);
    stroke(pts, { w: 1.2 });
    line(-17, -170, -6, -166, { w: 1.3 });
    line(5, -166, 16, -170, { w: 1.3 });
    const ph = (t * 0.9) % 1;
    stroke([[25, -172 + ph * 30], [22, -166 + ph * 30], [25, -162 + ph * 30], [28, -166 + ph * 30], [25, -172 + ph * 30]], { w: 1, a: 0.7 * (1 - ph) });
  } else if (happy) {
    stroke(qcurve([-10, -131], [0, -121], [10, -131], 6), { w: 1.3 });
  } else {
    line(-8, -128, 8, -129, { w: 1.3 });
    line(-17, -168, -6, -171, { w: 1.2 });
    line(5, -171, 16, -168, { w: 1.2 });
  }

  const wind = hat.state === 'fly' ? Math.sin(t * 14) * 6 - 6 : Math.sin(t * 2) * 1.5;
  for (let i = 0; i < 3; i++) {
    const bx = -8 + i * 8;
    stroke(qcurve([bx, -183], [bx - 4 + wind * 0.5, -194], [bx - 8 + wind, -199 + i * 2], 5), { w: 1.1 });
  }

  ic.restore();
}

// ---------------------------------------------------------------------------
// Hut-Geschichte

const hatte = document.getElementById('hatte');
const ende = document.getElementById('ende');

function updateHat(t) {
  const fx = 352, fy = ROOF;
  if (hat.state === 'head' && t > hat.t0) {
    if (reduce) {
      hat.state = 'ground';
    } else {
      hat.state = 'fly';
      const lean = bruno.lean || 0;
      hat.sx = fx + 184 * Math.sin(lean);
      hat.sy = fy - 184 * Math.cos(lean);
      hat.endY = bottom + 120;
    }
    hat.t0 = t;
    setTimeout(() => hatte.classList.add('on'), reduce ? 0 : 500);
  }
  if (hat.state === 'fly') {
    const u = clamp((t - hat.t0) / 2.6, 0, 1);
    hat.x = hat.sx - 190 * Math.sin(u * Math.PI / 2) + Math.sin(u * 10) * 22 * (1 - u);
    hat.y = hat.sy - 90 * Math.sin(Math.PI * Math.min(1, u * 1.6)) * (1 - u) + (hat.endY - hat.sy) * u * u;
    hat.rot = u * 7;
    if (u >= 1) hat.state = 'ground';
  }
  if (hat.state === 'ground' && handYd >= HAT_GRAB_Y - 10) {
    hat.state = 'hand';
    ende.classList.add('on');
  }
  if (hat.state === 'hand' && handYd <= REST_Y + 1 && sy < 4) {
    hat.state = 'return';
    hat.t0 = t;
    hat.sx = bruno.H[0];
    hat.sy = bruno.H[1] + 24;
  }
  if (hat.state === 'return') {
    const u = clamp((t - hat.t0) / 0.7, 0, 1);
    const e = 1 - Math.pow(1 - u, 3);
    const lean = bruno.lean || 0;
    const tx = fx + 184 * Math.sin(lean), ty = fy - 184 * Math.cos(lean);
    hat.x = lerp(hat.sx, tx, e);
    hat.y = lerp(hat.sy, ty, e) - Math.sin(u * Math.PI) * 50;
    hat.rot = (1 - e) * -6.3 + e * (lean - 0.12);
    if (u >= 1) {
      hat.state = 'head2';
      hatte.innerHTML = 'Hat wieder.';
    }
  }
}

// ---------------------------------------------------------------------------
// Kritzeleien und Sprechblasen

const SHAPES = {
  stern: () => { const p = []; for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5; const r = i % 2 ? 6 : 15; p.push([Math.cos(a) * r, Math.sin(a) * r]); } return p; },
  herz: () => { const p = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2; p.push([16 * Math.pow(Math.sin(a), 3) * 0.8, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * 0.8]); } return p; },
  spirale: () => { const p = []; for (let i = 0; i <= 50; i++) { const a = i / 50 * Math.PI * 5; p.push([Math.cos(a) * i * 0.32, Math.sin(a) * i * 0.32]); } return p; },
  blitz: () => [[4, -16], [-6, 0], [3, 0], [-5, 16], [9, -3], [0, -3], [7, -16]],
};
const SHAPE_NAMES = Object.keys(SHAPES);

function drawDoodles(now) {
  doodles.forEach((d, i) => {
    if (!visible(d.y - 30, d.y + 30)) return;
    pen(3000 + i);
    const pts = SHAPES[d.shape]().map(p => [d.x + p[0] * d.s, d.y + p[1] * d.s]);
    const prog = clamp((now - d.t) / 450, 0, 1);
    stroke(pts.slice(0, Math.max(2, Math.ceil(pts.length * prog))), { w: 1.3 });
  });
}

function drawBubbles(now) {
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    if (now > b.until) { bubbles.splice(i, 1); continue; }
    pen(4000 + i);
    const size = 20;
    ic.font = `700 ${size}px Caveat, cursive`;
    const w = ic.measureText(b.text).width;
    ellipse(b.x, b.y - 6, w / 2 + 14, 18, { fill: PAPER, w: 1.2 });
    stroke([[b.x - 6, b.y + 10], [b.x - 14, b.y + 26], [b.x + 4, b.y + 11]], { w: 1.2 });
    write(b.text, b.x, b.y, size, { bold: true, align: 'center' });
  }
}

addEventListener('pointermove', (e) => {
  pointer = { x: e.clientX, y: e.clientY, t: performance.now() };
}, { passive: true });

cv.addEventListener('click', (e) => {
  const now = performance.now();
  const wx = (e.clientX - x0) / k;
  const wy = (e.clientY + scrollY) / k;
  const [hx, hy] = bruno.head;
  if (Math.hypot(wx - hx, wy - hy) < 42) {
    const lines = hat.state === 'head2' ? ['Schöner Hut, oder?', 'Danke.', 'Nie wieder.']
      : hat.state === 'hand' ? ['Hab ihn!', 'Zieh mich hoch.']
      : ['Hallo.', 'Ich bin Bruno.', 'Wo ist mein Hut?', 'Bitte nicht kitzeln.'];
    bubbles.length = 0;
    bubbles.push({ x: hx + 40, y: hy - 70, text: lines[Math.floor(Math.random() * lines.length)], until: now + 1800 });
    return;
  }
  const catY = FLOOR0 + 5 * FLOOR_H;
  if (wx > COLS[0] - 10 && wx < COLS[0] + WIN_W + 10 && wy > catY && wy < catY + WIN_H + 20) {
    bubbles.length = 0;
    bubbles.push({ x: COLS[0] + 20, y: catY - 14, text: 'Miau.', until: now + 1400 });
    return;
  }
  doodles.push({ x: wx, y: wy, t: now, s: 0.8 + Math.random() * 0.6, shape: SHAPE_NAMES[Math.floor(Math.random() * SHAPE_NAMES.length)] });
  if (doodles.length > 40) doodles.shift();
});

document.getElementById('nochmal').addEventListener('click', () => {
  scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
});

// ---------------------------------------------------------------------------
// Bildunterschriften schreiben sich hin, sobald sie ins Bild kommen

const io = new IntersectionObserver((entries) => {
  for (const en of entries) if (en.isIntersecting) en.target.classList.add('on');
}, { rootMargin: '0px 0px -12% 0px' });
caps.filter(el => !el.classList.contains('late')).forEach(el => io.observe(el));

// ---------------------------------------------------------------------------
// Hauptschleife

function frame(now) {
  const t = now / 1000;
  boil = reduce ? 0 : Math.floor(t * 10);
  sy = scrollY;
  top = sy / k;
  bottom = (sy + vh) / k;
  handYd = computeHand();
  updateHat(t);

  ic.setTransform(1, 0, 0, 1, 0, 0);
  ic.clearRect(0, 0, ink.width, ink.height);
  ic.setTransform(dpr * k, 0, 0, dpr * k, dpr * x0, -dpr * sy);
  ic.lineCap = 'round';
  ic.lineJoin = 'round';

  drawSky(t);
  drawBuilding(t);
  drawStreet(t);
  drawScarf(t);
  drawBrunoAll(t, now);
  drawDoodles(now);
  drawBubbles(now);

  ic.setTransform(1, 0, 0, 1, 0, 0);
  ic.globalCompositeOperation = 'destination-out';
  ic.globalAlpha = 0.55;
  ic.fillStyle = grainPat;
  ic.fillRect(0, 0, ink.width, ink.height);
  ic.globalCompositeOperation = 'source-over';
  ic.globalAlpha = 1;

  ctx.drawImage(paperCanvas, 0, 0);
  ctx.drawImage(ink, 0, 0);

  hint.classList.toggle('off', sy > 30);
  requestAnimationFrame(frame);
}

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
scrollTo(0, 0);

let lastW = 0, lastH = 0;
addEventListener('resize', () => {
  // Kleine Höhenänderungen (Adressleiste auf dem Handy) ignorieren
  const w = document.documentElement.clientWidth, h = innerHeight;
  if (w !== lastW || Math.abs(h - lastH) > 140) {
    lastW = w; lastH = h;
    layout();
  }
});

lastW = document.documentElement.clientWidth;
lastH = innerHeight;
layout();
hat.t0 = 1.4 + performance.now() / 1000;

Promise.race([
  Promise.all([document.fonts.load('400 20px Caveat'), document.fonts.load('700 20px Caveat')]),
  new Promise(r => setTimeout(r, 1500)),
]).finally(() => requestAnimationFrame(frame));
