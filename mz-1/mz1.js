import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// mz-1: ein Timer, der nur auf dieser Seite existiert.
// Masseinheit im Modell: 1 = 10 mm.

const MONO = 'ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, monospace';
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const canvas = document.getElementById('device');
const stage = document.getElementById('stage');
const steps = [...document.querySelectorAll('.step')];
const progressEl = document.getElementById('progress');
const calloutsEl = document.getElementById('callouts');
const leadersEl = document.getElementById('leaders');
const toggleBtn = document.getElementById('toggle');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
} catch {
  stage.querySelector('.sticky').insertAdjacentHTML('beforeend',
    '<p class="mono" style="position:absolute;right:24px;top:80px">3d wird von diesem browser nicht unterstützt.</p>');
  throw new Error('WebGL nicht verfügbar');
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor(0xecebe7, 1);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.65;

const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(-6, 14, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -10;
sun.shadow.camera.right = 10;
sun.shadow.camera.top = 10;
sun.shadow.camera.bottom = -10;
sun.shadow.radius = 6;
sun.shadow.bias = -0.0005;
scene.add(sun);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.12 }));
ground.rotation.x = -Math.PI / 2;
ground.position.y = -4.2;
ground.receiveShadow = true;
scene.add(ground);

const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 200);

// ---------------------------------------------------------------------------
// Ausführungen

const FINISHES = {
  alu: { body: 0xc9c9c5, metal: 0.8, rough: 0.48, knob: 0xff5a1f, print: '#1a1a1a', base: '#cfcfcb', btn: 0x202021 },
  schwarz: { body: 0x2a2a2b, metal: 0.6, rough: 0.42, knob: 0xff5a1f, print: '#e9e9e4', base: '#2b2b2c', btn: 0x111112 },
  weiss: { body: 0xf2f2ee, metal: 0.0, rough: 0.55, knob: 0x2b6cff, print: '#202020', base: '#f1f1ed', btn: 0x2a2a2a },
};
let finish = FINISHES.alu;

// ---------------------------------------------------------------------------
// Geometrie-Helfer

function roundedRect(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

function plate(w, d, r, depth, bevel = 0.05) {
  const g = new THREE.ExtrudeGeometry(roundedRect(w, d, r), {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 20,
  });
  g.rotateX(-Math.PI / 2);
  return g;
}

function shadowed(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// ---------------------------------------------------------------------------
// Bedruckung der Oberseite (Canvas-Textur)

const topCanvas = document.createElement('canvas');
topCanvas.width = topCanvas.height = 1024;
const topTex = new THREE.CanvasTexture(topCanvas);
topTex.colorSpace = THREE.SRGBColorSpace;
topTex.anisotropy = 8;
// Form-Koordinaten (-4.4 .. 4.4) auf 0..1 abbilden
topTex.repeat.set(1 / 8.8, 1 / 8.8);
topTex.offset.set(0.5, 0.5);

const P = (v) => (v + 4.4) / 8.8 * 1024;          // Modell-Koordinate → Pixel
const KNOB = { x: 1.7, z: 1.5 };
const SCREEN = { x: -1.55, z: -1.9, w: 4.2, d: 2.1 };
const BTN_START = { x: -3.0, z: 1.25 };
const BTN_RESET = { x: -1.45, z: 1.25 };

function drawTop() {
  const c = topCanvas.getContext('2d');
  c.fillStyle = finish.base;
  c.fillRect(0, 0, 1024, 1024);
  const ink = finish.print;
  c.fillStyle = ink;
  c.strokeStyle = ink;

  // Displayfenster
  const sx = P(SCREEN.x - SCREEN.w / 2 - 0.18), sz = P(SCREEN.z - SCREEN.d / 2 - 0.18);
  const sw = (SCREEN.w + 0.36) / 8.8 * 1024, sd = (SCREEN.d + 0.36) / 8.8 * 1024;
  c.fillStyle = '#0b0b0b';
  c.beginPath();
  c.roundRect(sx, sz, sw, sd, 10);
  c.fill();

  // Rasterung um den Knopf: 36 Rasten, jede sechste länger
  c.fillStyle = ink;
  const kx = P(KNOB.x), kz = P(KNOB.z);
  for (let i = 0; i < 36; i++) {
    const a = -Math.PI / 2 + i * Math.PI * 2 / 36;
    const r0 = 2.08 / 8.8 * 1024, r1 = r0 + (i % 6 === 0 ? 26 : 13);
    c.lineWidth = i % 6 === 0 ? 4 : 2.5;
    c.beginPath();
    c.moveTo(kx + Math.cos(a) * r0, kz + Math.sin(a) * r0);
    c.lineTo(kx + Math.cos(a) * r1, kz + Math.sin(a) * r1);
    c.stroke();
    if (i % 6 === 0) {
      c.font = `600 22px ${MONO}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(String(i / 6), kx + Math.cos(a) * (r1 + 20), kz + Math.sin(a) * (r1 + 20));
    }
  }
  c.font = `500 18px ${MONO}`;
  c.fillText('min', kx + 168, kz + 150);

  // Lautsprecher-Löcher
  for (let i = 0; i < 7; i++) {
    for (let j = 0; j < 4; j++) {
      c.beginPath();
      c.arc(P(1.75 + i * 0.36), P(-3.35 + j * 0.36), 6, 0, Math.PI * 2);
      c.fill();
    }
  }

  // Tasten-Beschriftung
  c.textAlign = 'center';
  c.textBaseline = 'top';
  c.font = `500 22px ${MONO}`;
  c.fillText('start', P(BTN_START.x), P(BTN_START.z + 0.72));
  c.fillText('reset', P(BTN_RESET.x), P(BTN_RESET.z + 0.72));
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(P(BTN_START.x) - 8, P(BTN_START.z - 0.95));
  c.lineTo(P(BTN_START.x) + 8, P(BTN_START.z - 0.86));
  c.lineTo(P(BTN_START.x) - 8, P(BTN_START.z - 0.77));
  c.closePath();
  c.fill();
  c.beginPath();
  c.arc(P(BTN_RESET.x), P(BTN_RESET.z - 0.86), 9, 0.6, Math.PI * 1.9);
  c.stroke();

  // Namen
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  c.font = `700 64px ${MONO}`;
  c.fillText('mz-1', P(-3.75), P(3.85));
  c.font = `500 18px ${MONO}`;
  c.fillText('mafezzoli', P(-3.72), P(-3.55));
  c.fillText('timer / 10 s', P(-3.72), P(3.85) - 66);

  topTex.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// Display (Canvas-Textur, bewusst grob gepixelt wie ein kleines OLED)

const scrCanvas = document.createElement('canvas');
scrCanvas.width = 256;
scrCanvas.height = 128;
const scrTex = new THREE.CanvasTexture(scrCanvas);
scrTex.colorSpace = THREE.SRGBColorSpace;
scrTex.magFilter = THREE.NearestFilter;
scrTex.minFilter = THREE.LinearFilter;
scrTex.generateMipmaps = false;

// ---------------------------------------------------------------------------
// Bauteile

const device = new THREE.Group();
device.rotation.order = 'XYZ';
scene.add(device);

const mats = {
  body: new THREE.MeshPhysicalMaterial({ color: finish.body, metalness: finish.metal, roughness: finish.rough }),
  top: new THREE.MeshPhysicalMaterial({ map: topTex, metalness: 0.5, roughness: 0.5 }),
  knob: new THREE.MeshPhysicalMaterial({ color: finish.knob, metalness: 0.1, roughness: 0.68, envMapIntensity: 0.45 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1d1d1e, roughness: 0.6 }),
  btn: new THREE.MeshStandardMaterial({ color: finish.btn, roughness: 0.5 }),
  btn2: new THREE.MeshStandardMaterial({ color: 0xb9b9b4, roughness: 0.5, metalness: 0.4 }),
  screen: new THREE.MeshBasicMaterial({ map: scrTex }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0x050505, roughness: 0.1, metalness: 0 }),
  pcb: new THREE.MeshStandardMaterial({ color: 0x1f6a46, roughness: 0.55 }),
  chip: new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.4 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xc9a14a, metalness: 1, roughness: 0.35 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xbfc3c7, metalness: 1, roughness: 0.3 }),
  battery: new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.6, roughness: 0.4 }),
  foot: new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.8 }),
  white: new THREE.MeshBasicMaterial({ color: 0xf4f4f0 }),
};

const parts = [];
function part(name, label, sub, baseY, explodeY, build) {
  const g = new THREE.Group();
  build(g);
  g.position.y = baseY;
  device.add(g);
  const p = { name, label, sub, g, baseY, explodeY };
  parts.push(p);
  return p;
}

// Boden mit Füssen
part('boden', 'boden', 'silikonfüsse', -1.45, -5.0, (g) => {
  g.add(shadowed(new THREE.Mesh(plate(8.8, 8.8, 0.9, 0.1, 0.04), mats.dark)));
  for (const [x, z] of [[-3.4, -3.4], [3.4, -3.4], [-3.4, 3.4], [3.4, 3.4]]) {
    const f = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 24), mats.foot));
    f.position.set(x, -0.1, z);
    g.add(f);
  }
});

// Akku
part('akku', 'akku', 'li-po, 1200 mah', -0.85, -4.0, (g) => {
  const b = shadowed(new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.6, 3.4), mats.battery));
  g.add(b);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(5.62, 0.62, 0.5), mats.foot);
  strip.position.z = 1.2;
  g.add(strip);
});

// Platine
part('platine', 'platine', 'esp32, usb-c', 0.05, -3.0, (g) => {
  g.add(shadowed(new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.12, 8.0), mats.pcb)));
  const chips = [[-2, 0.1, -1.5, 1.6, 1.6], [1.2, 0.1, 2.4, 1.0, 0.7], [2.6, 0.1, -2.6, 0.8, 1.2], [-2.8, 0.1, 2.2, 0.7, 0.7], [0.2, 0.1, -2.8, 1.2, 0.5]];
  for (const [x, y, z, w, d] of chips) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), mats.chip);
    c.position.set(x, y, z);
    g.add(c);
  }
  const usb = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.32, 0.75), mats.steel);
  usb.position.set(0, 0.22, 3.75);
  g.add(usb);
  for (let i = 0; i < 10; i++) {
    const pin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.3), mats.gold);
    pin.position.set(-2.72 + i * 0.16, 0.08, -0.55);
    g.add(pin);
  }
});

// Lautsprecher
part('lautsprecher', 'lautsprecher', '1 w', 0.45, -2.1, (g) => {
  const s = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.4, 40), mats.dark));
  s.position.set(2.6, 0, -2.6);
  g.add(s);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.06, 8, 40), mats.foot);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(2.6, 0.21, -2.6);
  g.add(ring);
});

// Rahmen (hohl)
part('rahmen', 'rahmen', 'aluminium 6061, gefräst', -1.3, -1.0, (g) => {
  const shape = roundedRect(8.8, 8.8, 0.9);
  shape.holes.push(roundedRect(8.2, 8.2, 0.6));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 2.6, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 4, curveSegments: 24 });
  geo.rotateX(-Math.PI / 2);
  const m = shadowed(new THREE.Mesh(geo, mats.body));
  g.add(m);
  const port = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.36, 0.2), mats.dark);
  port.position.set(0, 1.0, 4.42);
  g.add(port);
});

// Deckel mit Display
part('deckel', 'deckel', '1.3" oled', 1.3, 2.4, (g) => {
  const m = shadowed(new THREE.Mesh(plate(8.8, 8.8, 0.9, 0.12, 0.04), [mats.top, mats.body]));
  g.add(m);
  const scr = new THREE.Mesh(new THREE.BoxGeometry(SCREEN.w, 0.04, SCREEN.d),
    [mats.glass, mats.glass, mats.screen, mats.glass, mats.glass, mats.glass]);
  scr.position.set(SCREEN.x, 0.18, SCREEN.z);
  g.add(scr);
});

// Tasten
let startMesh, resetMesh;
part('tasten', 'tasten', 'start / reset', 1.55, 3.3, (g) => {
  startMesh = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.28, 32), mats.btn));
  startMesh.position.set(BTN_START.x, 0, BTN_START.z);
  resetMesh = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.28, 32), mats.btn2));
  resetMesh.position.set(BTN_RESET.x, 0, BTN_RESET.z);
  g.add(startMesh, resetMesh);
});

// Drehknopf
let knob;
part('knopf', 'knopf', 'aluminium, eloxiert', 1.42, 4.0, (g) => {
  const base = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(1.92, 1.92, 0.08, 64), mats.dark));
  base.position.set(KNOB.x, 0.04, KNOB.z);
  g.add(base);
  knob = new THREE.Group();
  knob.position.set(KNOB.x, 0.08, KNOB.z);
  const body = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.95, 72), mats.knob));
  body.position.y = 0.48;
  knob.add(body);
  for (let i = 0; i < 72; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.7, 0.04), mats.knob);
    const a = i / 72 * Math.PI * 2;
    rib.position.set(Math.cos(a) * 1.81, 0.5, Math.sin(a) * 1.81);
    rib.rotation.y = -a;
    knob.add(rib);
  }
  const dimple = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 24), mats.white);
  dimple.position.set(0, 0.96, -1.2);
  knob.add(dimple);
  g.add(knob);
});

// ---------------------------------------------------------------------------
// Timer

const MAX = 5990;
const timer = { set: 300, remaining: 300, total: 300, state: 'bereit', last: performance.now(), flashUntil: 0 };
let audio = null;

function ensureAudio() {
  if (!audio) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audio = new AC();
  }
  if (audio && audio.state === 'suspended') audio.resume();
}

function tone(freq, dur, when = 0, vol = 0.15, type = 'square') {
  if (!audio) return;
  const t0 = audio.currentTime + when;
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(audio.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

const tick = () => tone(2400, 0.012, 0, 0.05, 'triangle');

function setSeconds(s, withTick = true) {
  const v = clamp(Math.round(s / 10) * 10, 0, MAX);
  if (v !== timer.set && withTick) tick();
  timer.set = v;
  timer.remaining = v;
  timer.total = Math.max(timer.total || 0, v);
  if (timer.state === 'fertig') timer.state = 'bereit';
  if (v === 0 && timer.state === 'läuft') { timer.state = 'bereit'; syncButton(); }
}

function toggle() {
  ensureAudio();
  if (timer.state === 'läuft') {
    timer.state = 'pause';
  } else if (timer.remaining > 0) {
    if (timer.state !== 'pause') timer.total = timer.remaining;
    timer.state = 'läuft';
    timer.last = performance.now();
    tone(1200, 0.05, 0, 0.08);
  } else {
    tone(300, 0.08, 0, 0.08);
  }
  syncButton();
}

function reset() {
  ensureAudio();
  timer.state = 'bereit';
  timer.set = 0;
  timer.remaining = 0;
  timer.total = 0;
  tone(700, 0.04, 0, 0.06);
  syncButton();
}

function syncButton() {
  toggleBtn.textContent = timer.state === 'läuft' ? 'pause' : 'start';
}

function updateTimer(now) {
  if (timer.state === 'läuft') {
    timer.remaining -= (now - timer.last) / 1000;
    if (timer.remaining <= 0) {
      timer.remaining = 0;
      timer.set = 0;
      timer.state = 'fertig';
      timer.flashUntil = now + 3000;
      for (let i = 0; i < 3; i++) {
        tone(1760, 0.12, i * 0.28, 0.12);
        tone(2637, 0.12, i * 0.28 + 0.13, 0.08);
      }
      syncButton();
    }
  }
  timer.last = now;
  if (timer.state === 'fertig' && now > timer.flashUntil) timer.state = 'bereit';
}

function drawScreen(now) {
  const c = scrCanvas.getContext('2d');
  const flash = timer.state === 'fertig' && Math.floor(now / 250) % 2 === 0;
  c.fillStyle = flash ? '#ff5a1f' : '#050505';
  c.fillRect(0, 0, 256, 128);
  const fg = flash ? '#050505' : '#f3f3ee';

  const secs = Math.ceil(timer.remaining);
  const mm = String(Math.floor(secs / 60)).padStart(2, '0');
  const ss = String(secs % 60).padStart(2, '0');
  const colon = timer.state !== 'läuft' || Math.floor(now / 500) % 2 === 0 ? ':' : ' ';

  c.fillStyle = fg;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.font = `700 70px ${MONO}`;
  c.fillText(`${mm}${colon}${ss}`, 128, 90);

  c.textAlign = 'left';
  c.font = `600 17px ${MONO}`;
  c.fillStyle = flash ? '#050505' : '#ff5a1f';
  c.fillText(timer.state, 10, 22);
  c.textAlign = 'right';
  c.fillStyle = fg;
  c.fillText('mz-1', 246, 22);

  // Fortschritt
  const total = timer.total || timer.set || 1;
  const f = timer.state === 'läuft' || timer.state === 'pause' ? timer.remaining / total : (timer.set > 0 ? 1 : 0);
  c.fillStyle = flash ? '#050505' : '#3a3a3a';
  c.fillRect(10, 108, 236, 4);
  c.fillStyle = flash ? '#050505' : '#ff5a1f';
  c.fillRect(10, 108, 236 * clamp(f, 0, 1), 4);

  scrTex.needsUpdate = true;
}

setInterval(() => updateTimer(performance.now()), 100);

// ---------------------------------------------------------------------------
// Scroll-Choreografie

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);

const KEYS = [
  { p: 0.00, ry: -0.62, rx: 0.00, s: 1.00, e: 0 },
  { p: 0.12, ry: -0.62, rx: 0.00, s: 1.00, e: 0 },
  { p: 0.30, ry: -1.50, rx: -0.46, s: 1.0, e: 0 },
  { p: 0.38, ry: -1.62, rx: -0.46, s: 1.0, e: 0 },
  { p: 0.54, ry: -0.70, rx: -0.05, s: 0.72, e: 1 },
  { p: 0.68, ry: -0.55, rx: -0.05, s: 0.72, e: 1 },
  { p: 0.86, ry: 0.00, rx: 0.98, s: 1.05, e: 0 },
  { p: 1.00, ry: 0.00, rx: 0.98, s: 1.05, e: 0 },
];

function pose(p) {
  let i = 0;
  while (i < KEYS.length - 2 && p > KEYS[i + 1].p) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const t = smooth(clamp((p - a.p) / (b.p - a.p), 0, 1));
  const out = {};
  for (const key of ['ry', 'rx', 's', 'e']) out[key] = a[key] + (b[key] - a[key]) * t;
  return out;
}

function stageProgress() {
  const r = stage.getBoundingClientRect();
  return clamp(-r.top / (r.height - innerHeight), 0, 1);
}

function activeStep(p) {
  if (p < 0.2) return 0;
  if (p < 0.45) return 1;
  if (p < 0.74) return 2;
  return 3;
}

// ---------------------------------------------------------------------------
// Beschriftungen der Explosionszeichnung

const callouts = parts.map((pt, i) => {
  const el = document.createElement('div');
  el.className = 'callout';
  el.innerHTML = `<b>[${String.fromCharCode(97 + parts.length - 1 - i)}] ${pt.label}</b><span>${pt.sub}</span>`;
  calloutsEl.appendChild(el);
  const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  const dotEl = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  dotEl.setAttribute('r', '2.5');
  leadersEl.append(ln, dotEl);
  return { el, ln, dot: dotEl };
});

const ANCHORS = {
  boden: [4.2, 0, 0], akku: [2.8, 0.3, 0], platine: [4.0, 0.06, 0], lautsprecher: [3.7, 0.2, -2.6],
  rahmen: [4.4, 1.3, 0], deckel: [4.2, 0.1, 2.0], tasten: [-1.45, 0.14, 1.25], knopf: [1.7, 1.0, 1.5],
};

const v3 = new THREE.Vector3();
function updateCallouts(e, w, h) {
  const show = e > 0.6;
  const narrow = w < 820;
  const colX = narrow ? w - 12 : Math.min(w - 40, w * 0.94);
  const gap = narrow ? 26 : 36;
  const items = parts.map((pt, i) => {
    const a = ANCHORS[pt.name];
    v3.set(a[0], a[1], a[2]);
    pt.g.localToWorld(v3);
    v3.project(camera);
    return { i, ax: (v3.x * 0.5 + 0.5) * w, ay: (-v3.y * 0.5 + 0.5) * h };
  }).sort((m, n) => m.ay - n.ay);
  let prev = -Infinity;
  items.forEach(({ i, ax, ay }) => {
    const c = callouts[i];
    c.el.style.opacity = show ? String(clamp((e - 0.6) / 0.3, 0, 1)) : '0';
    c.ln.style.opacity = c.dot.style.opacity = c.el.style.opacity;
    if (!show) return;
    const ly = Math.max(ay, prev + gap);
    prev = ly;
    c.el.style.left = 'auto';
    c.el.style.right = (w - colX) + 'px';
    c.el.style.top = ly + 'px';
    c.el.style.textAlign = 'right';
    const lx = colX - (c.el.offsetWidth || 120) - 10;
    c.ln.setAttribute('x1', ax); c.ln.setAttribute('y1', ay);
    c.ln.setAttribute('x2', Math.max(ax + 10, lx)); c.ln.setAttribute('y2', ly);
    c.dot.setAttribute('cx', ax); c.dot.setAttribute('cy', ay);
  });
}

// ---------------------------------------------------------------------------
// Zeiger: Knopf drehen, Tasten drücken

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let drag = null;
let pressTimer = 0;
let pressed = null;
const tilt = { x: 0, y: 0, tx: 0, ty: 0 };

function pick(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects([knob, startMesh, resetMesh], true);
  if (!hits.length) return null;
  let o = hits[0].object;
  if (o === startMesh) return 'start';
  if (o === resetMesh) return 'reset';
  return 'knob';
}

function knobScreenAngle(e) {
  const r = canvas.getBoundingClientRect();
  knob.getWorldPosition(v3);
  v3.project(camera);
  const cx = r.left + (v3.x * 0.5 + 0.5) * r.width, cy = r.top + (-v3.y * 0.5 + 0.5) * r.height;
  return Math.atan2(e.clientY - cy, e.clientX - cx);
}

canvas.addEventListener('pointerdown', (e) => {
  const hit = pick(e);
  if (!hit) return;
  ensureAudio();
  e.preventDefault();
  canvas.setPointerCapture(e.pointerId);
  if (hit === 'knob') {
    drag = { last: knobScreenAngle(e), acc: Math.ceil(timer.remaining) };
    canvas.style.cursor = 'grabbing';
  } else {
    pressed = hit;
    if (hit === 'start') {
      pressTimer = setTimeout(() => { reset(); pressed = 'done'; }, 700);
    }
  }
});

canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  tilt.tx = ((e.clientX - r.left) / r.width - 0.5) * 0.25;
  tilt.ty = ((e.clientY - r.top) / r.height - 0.5) * 0.15;
  if (drag) {
    const a = knobScreenAngle(e);
    let d = a - drag.last;
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    drag.last = a;
    drag.acc = clamp(drag.acc + d * 180 / Math.PI, 0, MAX);
    setSeconds(drag.acc);
    return;
  }
  if (e.pointerType === 'mouse') {
    const hit = pick(e);
    canvas.style.cursor = hit === 'knob' ? 'grab' : hit ? 'pointer' : '';
  }
});

function endPointer() {
  if (drag) {
    drag = null;
    canvas.style.cursor = '';
  }
  if (pressed) {
    clearTimeout(pressTimer);
    if (pressed === 'start') toggle();
    if (pressed === 'reset') reset();
    pressed = null;
  }
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', () => { drag = null; pressed = null; clearTimeout(pressTimer); });

// HTML-Bedienung (auch für Tastatur und Touch)
document.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
  ensureAudio();
  const act = b.dataset.act;
  if (act === 'toggle') toggle();
  if (act === 'reset') reset();
  if (act === 'plus') setSeconds(Math.ceil(timer.remaining) + 60);
  if (act === 'minus') setSeconds(Math.ceil(timer.remaining) - 60);
}));

document.querySelectorAll('[data-finish]').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('[data-finish]').forEach(x => x.classList.toggle('is-on', x === b));
  finish = FINISHES[b.dataset.finish];
  mats.body.color.set(finish.body);
  mats.body.metalness = finish.metal;
  mats.body.roughness = finish.rough;
  mats.knob.color.set(finish.knob);
  mats.btn.color.set(finish.btn);
  drawTop();
}));

// ---------------------------------------------------------------------------
// Rendern

let visible = true;
new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(stage);

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const narrow = w < 820;
  const halfW = narrow ? 6.2 : 10.5;
  const hfov = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
  const dist = Math.max(narrow ? 22 : 24, halfW / Math.tan(hfov));
  camera.position.set(0, dist * 0.46, dist);
  camera.lookAt(0, 0, 0);
  if (narrow) camera.setViewOffset(w, h, 0, h * 0.17, w, h);
  else camera.setViewOffset(w, h, -w * 0.2, 0, w, h);
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
drawTop();

let lastStep = -1;
function frame(now) {
  requestAnimationFrame(frame);
  if (!visible) return;

  const p = stageProgress();
  const step = activeStep(p);
  if (step !== lastStep) {
    steps.forEach((el, i) => el.classList.toggle('is-on', i === step));
    lastStep = step;
  }
  progressEl.style.width = (p * 100).toFixed(2) + '%';

  const q = pose(p);
  tilt.x += (tilt.tx - tilt.x) * 0.06;
  tilt.y += (tilt.ty - tilt.y) * 0.06;
  const idle = reduce ? 0 : Math.sin(now / 2400) * 0.03;
  device.rotation.set(q.rx + tilt.y, q.ry + tilt.x + idle, 0);
  device.scale.setScalar(q.s);
  device.position.y = q.e * 0.2;
  device.position.x = -1.6 * smooth(clamp(q.e, 0, 1)) * (canvas.clientWidth < 820 ? 1.1 : 1);

  const e = smooth(clamp(q.e, 0, 1));
  for (const pt of parts) pt.g.position.y = pt.baseY + (pt.explodeY - pt.baseY) * e;

  // Knopf zeigt die Zeit: eine Umdrehung = 6 Minuten
  const shown = timer.state === 'läuft' || timer.state === 'pause' ? timer.remaining : timer.set;
  const target = -THREE.MathUtils.degToRad(shown);
  knob.rotation.y += (target - knob.rotation.y) * (drag ? 1 : 0.2);

  startMesh.position.y = pressed === 'start' ? -0.08 : 0;
  resetMesh.position.y = pressed === 'reset' ? -0.08 : 0;

  drawScreen(now);
  renderer.render(scene, camera);
  updateCallouts(e, canvas.clientWidth, canvas.clientHeight);
}
requestAnimationFrame(frame);
