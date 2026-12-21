import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const canvas = document.getElementById('stage');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch {
  canvas.remove();
  document.body.insertAdjacentHTML('beforeend',
    '<p class="fallback">Dein Browser kann diese 3D-Szene leider nicht anzeigen.</p>');
  throw new Error('WebGL nicht verfügbar');
}

renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;

// Szene, Licht, Kamera

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.Fog(0x000000, 30, 58);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const key = new THREE.DirectionalLight(0xffffff, 2.2);
key.position.set(-8, 14, 6);
scene.add(key);

const rim = new THREE.DirectionalLight(0x9db8ff, 1.4);
rim.position.set(10, 4, -12);
scene.add(rim);

const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
camera.position.set(25, 15, 25);

const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 1.2, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minDistance = 14;
controls.maxDistance = 52;
controls.minPolarAngle = 0.35;
controls.maxPolarAngle = 1.32;
controls.autoRotate = !reduceMotion;
controls.autoRotateSpeed = 0.35;

// Säulenfeld

const N = 45;
const GAP = 0.62;
const COUNT = N * N;
const PILLAR = 6;

const geometry = new RoundedBoxGeometry(0.52, PILLAR, 0.52, 3, 0.08);
const material = new THREE.MeshPhysicalMaterial({
  color: 0x2a2a2e,
  metalness: 0.55,
  roughness: 0.32,
  clearcoat: 0.6,
  clearcoatRoughness: 0.25,
});

const field = new THREE.InstancedMesh(geometry, material, COUNT);
field.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scene.add(field);

const base = new Float32Array(COUNT * 2);
const ring = new Float32Array(COUNT);
const half = (N - 1) / 2;
for (let i = 0; i < N; i++) {
  for (let j = 0; j < N; j++) {
    const k = i * N + j;
    const x = (i - half) * GAP;
    const z = (j - half) * GAP;
    base[k * 2] = x;
    base[k * 2 + 1] = z;
    ring[k] = Math.hypot(x, z);
  }
}

// Leichte Farbabstufung zur Mitte hin

const tint = new THREE.Color();
const maxR = ring.reduce((a, b) => Math.max(a, b), 0);
for (let k = 0; k < COUNT; k++) {
  const t = 1 - ring[k] / maxR;
  tint.setHSL(0.62, 0.08 * t, 0.42 + 0.3 * t * t);
  field.setColorAt(k, tint);
}

// Glaskugel

const glass = new THREE.Mesh(
  new THREE.SphereGeometry(1.7, 96, 64),
  new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0.04,
    transmission: 1,
    thickness: 2.2,
    ior: 1.45,
    dispersion: 2.5,
    attenuationColor: new THREE.Color(0xd8e6ff),
    attenuationDistance: 6,
    envMapIntensity: 1.4,
  })
);
scene.add(glass);

// Zeiger auf dem Feld

const raycaster = new THREE.Raycaster();
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const pointer = new THREE.Vector2();
const hit = new THREE.Vector3();
const target = new THREE.Vector3(0, 0, 0);
const focus = new THREE.Vector3(0, 0, 0);
let strength = 0;
let pointerActive = false;

canvas.addEventListener('pointermove', (e) => {
  pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  if (raycaster.ray.intersectPlane(ground, hit) && Math.abs(hit.x) < half * GAP + 2 && Math.abs(hit.z) < half * GAP + 2) {
    target.copy(hit);
    pointerActive = true;
  } else {
    pointerActive = false;
  }
});
canvas.addEventListener('pointerleave', () => { pointerActive = false; });

// Animation

const dummy = new THREE.Object3D();
const timer = new THREE.Timer();
const speed = reduceMotion ? 0.25 : 1;

function heightAt(x, z, r, t) {
  let h = 0.55 * Math.sin(r * 0.85 - t * 1.6) * Math.exp(-r * 0.07);
  h += 0.25 * Math.sin(x * 0.45 + t * 0.9) * Math.cos(z * 0.38 - t * 0.7);
  if (strength > 0.001) {
    const dx = x - focus.x;
    const dz = z - focus.z;
    const d2 = dx * dx + dz * dz;
    h += strength * 1.6 * Math.exp(-d2 / 5) * Math.cos(Math.sqrt(d2) * 1.4 - t * 4);
  }
  return h;
}

function frame() {
  timer.update();
  const t = timer.getElapsed() * speed;
  const dt = Math.min(timer.getDelta(), 0.05);

  focus.lerp(target, 1 - Math.exp(-dt * 6));
  strength += ((pointerActive ? 1 : 0) - strength) * (1 - Math.exp(-dt * 3));

  for (let k = 0; k < COUNT; k++) {
    const x = base[k * 2];
    const z = base[k * 2 + 1];
    const h = heightAt(x, z, ring[k], t);
    dummy.position.set(x, h - PILLAR / 2, z);
    dummy.updateMatrix();
    field.setMatrixAt(k, dummy.matrix);
  }
  field.instanceMatrix.needsUpdate = true;

  glass.position.set(Math.sin(t * 0.3) * 0.6, 3.1 + Math.sin(t * 1.1) * 0.25, Math.cos(t * 0.3) * 0.6);
  glass.rotation.y = t * 0.2;

  controls.update(dt);
  renderer.render(scene, camera);
}

function resize() {
  const w = innerWidth;
  const h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // Auf schmalen Bildschirmen etwas weiter weg, damit das Feld reinpasst
  camera.fov = w / h < 0.8 ? 44 : 32;
  camera.updateProjectionMatrix();
}

addEventListener('resize', resize);
resize();
timer.connect(document);
renderer.setAnimationLoop(frame);
