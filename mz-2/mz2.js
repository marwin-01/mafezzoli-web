import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/* ---------- Masse (1 Einheit ≈ 1 cm) ---------- */
const W = 13;        // Breite
const H = 7;         // Höhe
const D = 6.5;       // Tiefe
const SLANT = 1.4;   // Front oben um so viel nach hinten geneigt
const BEV = 0.3;     // Rundung der Seitenkanten
const LIFT = 0.3;    // Sockel, auf dem der Block schwebt
const CY = LIFT + H / 2;
const GW = 8.4;      // Display-Fenster, kleiner als die Front
const GH = 3.2;
const GR = 0.35;
const TILT = Math.atan2(SLANT, H - 2 * BEV);
const FY = H / 2 + 0.2;                     // Höhe der Fenstermitte über dem Sockel
const FZ = D / 2 - (SLANT * FY) / H;        // Frontfläche auf dieser Höhe

const canvas = document.getElementById('device');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#ecebe7');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentRotation.y = 0.7;  // Spitzlicht nicht frontal auf der schrägen Fläche

const camera = new THREE.PerspectiveCamera(28, 1, 1, 400);
const target = new THREE.Vector3(0, CY - 0.6, 0);

/* ---------- Licht ---------- */
const sun = new THREE.DirectionalLight('#ffffff', 2);
sun.position.set(9, 22, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
scene.add(sun);

/* ---------- Boden ---------- */
const groundMat = new THREE.ShadowMaterial({ opacity: 0.16 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

/* Leuchten unter dem Gerät (Sonnenaufgang / Nachtlicht) */
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glowMat = new THREE.MeshBasicMaterial({
  map: glowTexture(), color: '#ff8a3d', transparent: true, opacity: 0,
  depthWrite: false, toneMapped: false,
});
const glow = new THREE.Mesh(new THREE.PlaneGeometry(W * 2.1, D * 2.6), glowMat);
glow.rotation.x = -Math.PI / 2;
glow.position.y = 0.01;
scene.add(glow);

/* ---------- Gerät ---------- */
const device = new THREE.Group();
scene.add(device);

const shellMat = new THREE.MeshPhysicalMaterial({
  color: '#b3b3af', roughness: 0.42, metalness: 0.9, clearcoat: 0, clearcoatRoughness: 0.6,
});

/* Seitenprofil mit gerundeten Ecken, entlang der Breite extrudiert */
function roundedPoly(pts, r) {
  const s = new THREE.Shape();
  const n = pts.length;
  const v = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); return [x / l, y / l]; };
  for (let i = 0; i < n; i++) {
    const p = pts[i], prev = pts[(i + n - 1) % n], next = pts[(i + 1) % n];
    const a = v(p, prev), b = v(p, next);
    const A = [p[0] + a[0] * r, p[1] + a[1] * r];
    const B = [p[0] + b[0] * r, p[1] + b[1] * r];
    if (i === 0) s.moveTo(A[0], A[1]); else s.lineTo(A[0], A[1]);
    s.quadraticCurveTo(p[0], p[1], B[0], B[1]);
  }
  s.closePath();
  return s;
}
function bodyGeometry() {
  const profile = roundedPoly([
    [-D / 2 + BEV, BEV],
    [D / 2 - BEV, BEV],
    [D / 2 - BEV - SLANT, H - BEV],
    [-D / 2 + BEV, H - BEV],
  ], 0.85);
  const depth = W - 2 * BEV;
  const g = new THREE.ExtrudeGeometry(profile, {
    depth, curveSegments: 16, bevelEnabled: true, bevelThickness: BEV, bevelSize: BEV, bevelSegments: 6,
  });
  g.translate(0, 0, -depth / 2);
  g.rotateY(-Math.PI / 2);
  g.translate(0, LIFT, 0);
  g.computeVertexNormals();
  return g;
}

const body = new THREE.Mesh(bodyGeometry(), shellMat);
body.castShadow = true;
body.receiveShadow = true;
device.add(body);

/* Sockel: zurückversetzt und dunkel, damit der Block zu schweben scheint */
const plinthMat = new THREE.MeshStandardMaterial({
  color: '#121212', roughness: 0.7, emissive: '#ff8a3d', emissiveIntensity: 0,
});
const plinth = new THREE.Mesh(new RoundedBoxGeometry(W - 3, LIFT + 0.4, D - 3, 4, 0.2), plinthMat);
plinth.position.y = (LIFT + 0.4) / 2;
plinth.castShadow = true;
device.add(plinth);

function roundedRect(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function planeUVs(geo, w, h) {
  const p = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  uv.needsUpdate = true;
  return geo;
}

/* Display-Fenster auf der geneigten Front */
const face = new THREE.Group();
face.position.set(0, LIFT + FY, FZ);
face.rotation.x = -TILT;
device.add(face);

/* Fuge um das Glas */
const gap = new THREE.Mesh(
  new THREE.ShapeGeometry(roundedRect(GW + 0.1, GH + 0.1, GR + 0.05), 12),
  new THREE.MeshBasicMaterial({ color: '#1a1a1a' }),
);
gap.position.z = 0.02;
face.add(gap);

/* Bildschirm: 1400 px breit, Seitenverhältnis der Glasfläche */
const screenCanvas = document.createElement('canvas');
screenCanvas.width = 1400;
screenCanvas.height = Math.round(1400 * GH / GW);
const sctx = screenCanvas.getContext('2d');
const screenTex = new THREE.CanvasTexture(screenCanvas);
screenTex.colorSpace = THREE.SRGBColorSpace;
screenTex.anisotropy = 8;

/* Rauchglas: schwarz, spiegelnd; nur der Inhalt leuchtet durch */
const glassMat = new THREE.MeshPhysicalMaterial({
  color: '#030304', roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04,
  emissive: '#ffffff', emissiveMap: screenTex, emissiveIntensity: 1, specularIntensity: 0.6,
});
const glass = new THREE.Mesh(planeUVs(new THREE.ShapeGeometry(roundedRect(GW, GH, GR), 12), GW, GH), glassMat);
glass.position.z = 0.03;
face.add(glass);

/* Drehrad (Krone) rechts */
const KR = 0.82;
const KL = 0.5;
const KSEG = 120;
function knurledCylinder() {
  const g = new THREE.CylinderGeometry(KR, KR, KL, KSEG, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    if (Math.hypot(x, z) < 0.01) continue;
    const step = Math.round(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * KSEG);
    const k = step % 2 ? 0.972 : 1;
    p.setX(i, x * k);
    p.setZ(i, z * k);
  }
  g.computeVertexNormals();
  g.rotateZ(Math.PI / 2);
  return g;
}
const knob = new THREE.Group();
knob.position.set(W / 2 + KL / 2 - 0.02, CY + 0.5, -0.5);
device.add(knob);
const knobMesh = new THREE.Mesh(knurledCylinder(), shellMat);
knobMesh.castShadow = true;
knob.add(knobMesh);
const dot = new THREE.Mesh(
  new THREE.CircleGeometry(0.09, 20),
  new THREE.MeshBasicMaterial({ color: '#ff5a1f', toneMapped: false }),
);
dot.rotation.y = Math.PI / 2;
dot.position.set(KL / 2 + 0.003, 0.52, 0);
knob.add(dot);

/* USB-C hinten */
const port = new THREE.Mesh(
  new RoundedBoxGeometry(0.95, 0.34, 0.1, 3, 0.16),
  new THREE.MeshStandardMaterial({ color: '#0d0d0d', roughness: 0.5 }),
);
port.position.set(0, LIFT + 1.1, -D / 2 + 0.03);
device.add(port);

/* ---------- Bildschirm-Inhalt ---------- */
const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';
let mode = 'tag';
let alarm = 6 * 60 + 30;          // Minuten nach Mitternacht
let flashUntil = 0;               // Weckzeit kurz gross zeigen nach Drehen
let lastKey = '';

const pad = (n) => String(n).padStart(2, '0');
const hhmm = (m) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;

function drawLine(parts, y, size) {
  sctx.font = `400 ${size}px ${FONT}`;
  sctx.letterSpacing = '0px';
  sctx.textAlign = 'left';
  const total = parts.reduce((s, [t]) => s + sctx.measureText(t).width, 0);
  let x = (screenCanvas.width - total) / 2;
  for (const [t, c] of parts) {
    sctx.fillStyle = c;
    sctx.fillText(t, x, y);
    x += sctx.measureText(t).width;
  }
}

function drawBig(text, color, y, size) {
  sctx.font = `200 ${size}px ${FONT}`;
  sctx.letterSpacing = `${-size * 0.03}px`;
  sctx.textAlign = 'center';
  sctx.fillStyle = color;
  sctx.fillText(text, screenCanvas.width / 2, y);
}

function drawScreen(now) {
  const cw = screenCanvas.width, ch = screenCanvas.height;
  const mins = now.getHours() * 60 + now.getMinutes();
  const flashing = now.getTime() < flashUntil;
  const bus = 8 - (now.getMinutes() % 9);
  const key = [mode, mins, alarm, flashing].join('|');
  if (key === lastKey) return;
  lastKey = key;

  sctx.fillStyle = '#000';
  sctx.fillRect(0, 0, cw, ch);
  sctx.textBaseline = 'alphabetic';
  const bigY = ch * 0.66;
  const lineY = ch * 0.86;

  if (flashing) {
    drawBig(hhmm(alarm), mode === 'nacht' ? '#a83414' : '#ff7a3a', bigY, 290);
    drawLine([['wecker', mode === 'nacht' ? '#5e1d0b' : '#8a8a85']], lineY, 38);
  } else if (mode === 'tag') {
    drawBig(hhmm(mins), '#f1f0ec', bigY, 290);
    drawLine([
      ['bus 33 in ', '#8a8a85'],
      [`${bus} min`, '#ff6a24'],
      ['  ·  −2°', '#8a8a85'],
    ], lineY, 38);
  } else if (mode === 'morgen') {
    drawBig(hhmm(alarm), '#ffcf9f', bigY, 290);
    drawLine([
      ['guten morgen  ·  4° sonnig  ·  bus 33 in ', '#b88458'],
      [`${bus + 4} min`, '#ff8a3d'],
    ], lineY, 38);
  } else {
    drawBig(hhmm(mins), '#8f2a10', bigY, 290);
    drawLine([[`◦ ${hhmm(alarm)}`, '#4e170a']], lineY, 34);
  }
  screenTex.needsUpdate = true;
}

/* ---------- Modi ---------- */
const MODES = {
  tag:    { bg: '#ecebe7', env: 1.0,  sun: 2.0,  sunC: '#ffffff', shadow: 0.16, glow: 0,    glowC: '#ff8a3d', led: 0 },
  morgen: { bg: '#eee4d8', env: 0.85, sun: 1.7,  sunC: '#ffe3c6', shadow: 0.13, glow: 0.55, glowC: '#ff8a3d', led: 0.35 },
  nacht:  { bg: '#111112', env: 0.035, sun: 0.05, sunC: '#ffffff', shadow: 0.0,  glow: 0.32, glowC: '#ff3d12', led: 0.2 },
};
const cur = {
  bg: new THREE.Color(MODES.tag.bg), sunC: new THREE.Color('#ffffff'), glowC: new THREE.Color(MODES.tag.glowC),
  env: 1, sun: 2, shadow: 0.16, glow: 0, led: 0,
};
const tmp = new THREE.Color();

function setMode(m) {
  mode = m;
  document.body.className = `mode-${m}`;
  document.querySelectorAll('.modes button').forEach((b) => b.classList.toggle('is-on', b.dataset.mode === m));
  document.querySelector('meta[name="theme-color"]').content = MODES[m].bg;
  lastKey = '';
}
document.querySelectorAll('.modes button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

/* ---------- Oberflächen ---------- */
const FINISHES = {
  weiss:   { color: '#e9e8e3', roughness: 0.55, metalness: 0,    clearcoat: 0.15 },
  alu:     { color: '#b3b3af', roughness: 0.42, metalness: 0.9,  clearcoat: 0 },
  schwarz: { color: '#2a2a2b', roughness: 0.48, metalness: 0.05, clearcoat: 0.25 },
};
document.querySelectorAll('.finishes button').forEach((b) => b.addEventListener('click', () => {
  const f = FINISHES[b.dataset.finish];
  shellMat.color.set(f.color);
  shellMat.roughness = f.roughness;
  shellMat.metalness = f.metalness;
  shellMat.clearcoat = f.clearcoat;
  document.querySelectorAll('.finishes button').forEach((x) => x.classList.toggle('is-on', x === b));
}));

/* ---------- Kamera & Steuerung ---------- */
const controls = new OrbitControls(camera, canvas);
controls.target.copy(target);
controls.enablePan = false;
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minPolarAngle = 0.35;
controls.maxPolarAngle = Math.PI / 2 - 0.06;
controls.rotateSpeed = 0.6;

const VIEW = new THREE.Vector3(0.42, 0.3, 1).normalize();

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const byH = (H * 2.3) / (2 * t);
  const byW = (W * 1.32) / (2 * t * camera.aspect);
  const fit = Math.max(byH, byW);
  controls.minDistance = fit * 0.55;
  controls.maxDistance = fit * 1.6;
  camera.position.copy(target).addScaledVector(VIEW, fit);
  camera.updateProjectionMatrix();
}
resize();
window.addEventListener('resize', resize);

let lastInteract = -1e9;
controls.addEventListener('start', () => { lastInteract = performance.now(); });
controls.addEventListener('end', () => { lastInteract = performance.now(); });

/* ---------- Drehrad ziehen ---------- */
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const kp = new THREE.Vector3();
let dragging = false;
let lastAngle = 0;
let acc = 0;            // gesammelter Winkel für 5-Minuten-Schritte
let knobSpin = 0;
let knobSpinTarget = 0;

function hitKnob(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray.intersectObject(knobMesh).length > 0;
}

function knobScreenAngle(e) {
  knob.getWorldPosition(kp);
  kp.project(camera);
  const r = canvas.getBoundingClientRect();
  const sx = (kp.x * 0.5 + 0.5) * r.width + r.left;
  const sy = (-kp.y * 0.5 + 0.5) * r.height + r.top;
  return Math.atan2(e.clientY - sy, e.clientX - sx);
}

function nudgeAlarm(s) {
  alarm = (alarm + s * 5 + 1440) % 1440;
  flashUntil = Date.now() + 1600;
  lastInteract = performance.now();
}

canvas.addEventListener('pointerdown', (e) => {
  if (!hitKnob(e)) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  dragging = true;
  controls.enabled = false;
  lastAngle = knobScreenAngle(e);
  canvas.setPointerCapture(e.pointerId);
  lastInteract = performance.now();
}, { capture: true });

canvas.addEventListener('pointermove', (e) => {
  if (!dragging) {
    if (e.pointerType === 'mouse') canvas.style.cursor = hitKnob(e) ? 'ns-resize' : '';
    return;
  }
  const a = knobScreenAngle(e);
  let d = a - lastAngle;
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  lastAngle = a;
  acc += d;
  knobSpinTarget -= d;
  const step = THREE.MathUtils.degToRad(10);
  while (Math.abs(acc) >= step) {
    const s = Math.sign(acc);
    acc -= s * step;
    nudgeAlarm(s);
  }
});

function endDrag(e) {
  if (!dragging) return;
  dragging = false;
  controls.enabled = true;
  if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  lastInteract = performance.now();
}
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

/* Mausrad über dem Drehrad stellt ebenfalls die Weckzeit */
canvas.addEventListener('wheel', (e) => {
  if (!hitKnob(e)) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  const s = e.deltaY > 0 ? -1 : 1;
  knobSpinTarget -= s * 0.18;
  nudgeAlarm(s);
}, { passive: false, capture: true });

/* ---------- Loop ---------- */
const sph = new THREE.Spherical();
const off = new THREE.Vector3();
const clock = new THREE.Clock();
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  const k = 1 - Math.pow(0.02, dt);       // weiches Überblenden
  const M = MODES[mode];

  cur.bg.lerp(tmp.set(M.bg), k);
  cur.sunC.lerp(tmp.set(M.sunC), k);
  cur.glowC.lerp(tmp.set(M.glowC), k);
  cur.env += (M.env - cur.env) * k;
  cur.sun += (M.sun - cur.sun) * k;
  cur.shadow += (M.shadow - cur.shadow) * k;
  cur.glow += (M.glow - cur.glow) * k;
  cur.led += (M.led - cur.led) * k;

  scene.background.copy(cur.bg);
  scene.environmentIntensity = cur.env;
  sun.intensity = cur.sun;
  sun.color.copy(cur.sunC);
  groundMat.opacity = cur.shadow;
  glowMat.opacity = cur.glow * (0.92 + 0.08 * Math.sin(t * 1.3));
  glowMat.color.copy(cur.glowC);
  plinthMat.emissive.copy(cur.glowC);
  plinthMat.emissiveIntensity = cur.led;

  knobSpin += (knobSpinTarget - knobSpin) * Math.min(1, dt * 14);
  knob.rotation.x = knobSpin;

  /* sanftes Pendeln, wenn niemand interagiert */
  if (!reduceMotion && !dragging && performance.now() - lastInteract > 6000) {
    off.copy(camera.position).sub(controls.target);
    sph.setFromVector3(off);
    const goal = 0.4 + 0.32 * Math.sin(t * 0.18);
    sph.theta += (goal - sph.theta) * Math.min(1, dt * 0.6);
    off.setFromSpherical(sph);
    camera.position.copy(controls.target).add(off);
  }

  drawScreen(new Date());
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
