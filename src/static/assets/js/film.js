import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/* ---------- palette (from the project swatch) ---------- */
const C = {
  paper: 0xf0f1f2,
  ink: 0x121212,
  sky: 0x70a6c1,
  blue: 0x315594,
  navy: 0x2f3675,
};

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const boot = (m) => { if (window.__steady) window.__steady(m); };

/* module state, declared before any async callback can run */
let ready = false;
let target = 0;
let progress = 0;

/* ---------- renderer / scene ---------- */
const canvas = document.getElementById('stage');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
} catch (e) {
  boot('ERROR · WebGL is unavailable in this browser: ' + e.message);
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 10, 8000);
camera.up.set(0, 0, 1);
function applyViewBias() {
  camera.setViewOffset(camera.aspect * 1000, 1000, -160, 0, camera.aspect * 1000, 1000);
}
applyViewBias();

/* light from one source, cool fill from behind */
const hemi = new THREE.HemisphereLight(C.sky, 0x0a0c10, 0.55);
scene.add(hemi);

const key = new THREE.DirectionalLight(0xffffff, 1.7);
key.position.set(-700, 800, 650);
scene.add(key);

const fill = new THREE.DirectionalLight(0xdfe6ee, 0.55);
fill.position.set(600, 150, 500);
scene.add(fill);

const rim = new THREE.DirectionalLight(C.sky, 0.9);
rim.position.set(500, -250, -900);
scene.add(rim);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

/* ---------- material by part family ---------- */
function matFor(name) {
  const flat = { flatShading: true, metalness: 0.12, roughness: 0.55, transparent: true, envMapIntensity: 0.4 };
  if (/Prop/.test(name)) return new THREE.MeshStandardMaterial({ color: 0x24314f, ...flat });
  if (/(TE|Aileron)/.test(name)) return new THREE.MeshStandardMaterial({ color: C.sky, ...flat });
  if (/Wing/.test(name)) return new THREE.MeshStandardMaterial({ color: C.blue, ...flat });
  if (/Arm/.test(name)) return new THREE.MeshStandardMaterial({ color: 0x274069, ...flat });
  if (/(Payload_Door|Turn_Button|Electronics_Tray|Hatch)/.test(name))
    return new THREE.MeshStandardMaterial({ color: 0x3d4a78, ...flat });
  return new THREE.MeshStandardMaterial({ color: 0xd7dade, ...flat });
}

/* ---------- explode choreography ---------- */
/* model space: x nose->tail (mm), y span, z up. aircraft centre ~ (196, 0, 0) */
const CENTER = new THREE.Vector3(196, 0, 0);
const DIRS = {
  N1_Nose:              [[-1, 0, 0.18], 95],
  N2_Electronics_Bay:   [[0, 0, 1], 62],
  W_Wing_Center:        [[0, 0, 1], 96],
  Hatch_Lid:            [[0.1, 0, 1], 150],
  Electronics_Tray_Uno: [[0, 0, -1], 82],
  Payload_Door:         [[0, 0, -1], 112],
  Door_Turn_Button:     [[0, 0, -1], 142],
  R1_Rear_Body:         [[0.6, 0, 0.5], 72],
  R2_Tail_VTail:        [[1, 0, 0.35], 122],
  Rear_Pusher_Prop:     [[1, 0, 0.35], 122],
};
const span = (n, d, lift) => [[0, n.includes('Left') ? -1 : 1, lift], d];
DIRS.Right_Wing_Root = span('Right', 82, 0.1);
DIRS.Left_Wing_Root = span('Left', 82, 0.1);
DIRS.Right_Wing_Inner = span('Right', 112, 0);
DIRS.Left_Wing_Inner = span('Left', 112, 0);
DIRS.Right_Wing_Outer = span('Right', 142, 0);
DIRS.Left_Wing_Outer = span('Left', 142, 0);
DIRS.Right_Inner_TE = span('Right', 132, 0);
DIRS.Left_Inner_TE = span('Left', 132, 0);
DIRS.Right_Middle_TE = span('Right', 152, 0);
DIRS.Left_Middle_TE = span('Left', 152, 0);
DIRS.Right_Outer_Aileron = span('Right', 172, 0);
DIRS.Left_Outer_Aileron = span('Left', 172, 0);
for (const side of ['Right', 'Left']) {
  const s = side === 'Left' ? -1 : 1;
  for (const pos of ['Front', 'Rear']) {
    DIRS[`${pos}_${side}_Arm_Upper`] = [[0, s, -0.32], 92];
    DIRS[`${pos}_${side}_Arm_Lower`] = [[0, s, -0.32], 92];
    DIRS[`${pos}_${side}_Prop`] = [[0, s, -0.32], 92];
  }
}
/* stagger windows over explode progress 0..1, evenly spaced cascades */
const WINDOW = (name) => {
  if (/Prop/.test(name)) return [0.38, 0.76];
  if (/Arm/.test(name)) return [0.38, 0.76];
  if (/(TE|Aileron)/.test(name)) return [0.3, 0.68];
  if (/Wing/.test(name)) return [0.16, 0.56];
  if (/(Payload_Door|Turn_Button|Electronics_Tray)/.test(name)) return [0.56, 0.92];
  return [0.06, 0.46];
};

/* ---------- component tour (parts from the V10 print pack) ---------- */
const TOUR = [
  { part: 'N1_Nose',              label: 'N1 nose',              dir: [-1, 0.35, 0.4],  dist: 430 },
  { part: 'W_Wing_Center',        label: 'W wing centre',        dir: [-0.35, 0.25, 1], dist: 560 },
  { part: 'Right_Outer_Aileron',  label: 'right outer aileron',  dir: [-0.2, 1, 0.55],  dist: 430 },
  { part: 'Front_Right_Arm_Upper',label: 'front right arm',      dir: [-0.75, 0.8, 0.35], dist: 470 },
  { part: 'Payload_Door',         label: 'payload door',         dir: [-0.45, 0.25, -1], dist: 400 },
  { part: 'R2_Tail_VTail',        label: 'R2 tail + V-tail',     dir: [0.9, 0.5, 0.5],  dist: 560 },
  { part: 'Rear_Pusher_Prop',     label: 'rear pusher prop',     dir: [1, 0.4, 0.25],   dist: 400 },
];
/* progress anchors, in viewports: one viewport per sheet gap.
   Panel 5 = print, panels 6-12 = tour items, panel 13 = data list,
   everything after is text sheets that ride the closing camera move. */
const PANEL_COUNT = document.querySelectorAll('.panel').length;
const V = Math.max(1, PANEL_COUNT - 1); /* viewports of scroll */
const P = {
  explodeEnd: 5 / V,     /* fully exploded by the print section */
  holdEnd: 7 / V,        /* exploded hold through the tour transition */
  tourStart: 7.5 / V,
  tourEnd: 12.5 / V,     /* tour closes just before the data list */
};
const TOUR_SPAN = P.tourEnd - P.tourStart;

const parts = []; // { name, node, home, dir, dist, win, spin, mat, fade }

/* soft contact shadow on the sheet, under the assembled aircraft */
function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 12, 128, 128, 126);
  grad.addColorStop(0, 'rgba(112, 166, 193, 0.22)');
  grad.addColorStop(0.55, 'rgba(47, 54, 117, 0.16)');
  grad.addColorStop(1, 'rgba(47, 54, 117, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}
const groundShadow = new THREE.Mesh(
  new THREE.PlaneGeometry(820, 1020),
  new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false })
);
groundShadow.position.set(196, 0, -45);
scene.add(groundShadow);

boot('engine loaded · fetching model…');
new GLTFLoader().load('assets/models/steady_v10.glb', (gltf) => {
  const model = gltf.scene;
  model.updateMatrixWorld(true);
  /* collect first: detaching during traverse skips siblings */
  const meshes = [];
  model.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    const nm = o.name || o.parent.name || '';
    const material = matFor(nm);
    o.material = material;
    if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
    const [d, dist] = DIRS[nm] || [[0, 0, 1], 60];
    /* geometry ships in model coordinates with identity node transforms:
       recentre every part on its own centroid so explode offsets, tour
       camera targets and prop spin all work about the part itself */
    o.geometry.computeBoundingBox();
    const home = new THREE.Vector3();
    o.geometry.boundingBox.getCenter(home);
    o.geometry.translate(-home.x, -home.y, -home.z);
    let spin = null;
    if (/Prop/.test(nm)) {
      spin = {
        axis: /Rear_Pusher/.test(nm) ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1),
      };
    }
    /* detach into world space so explode offsets are simple translations */
    scene.attach(o);
    o.position.copy(home);
    parts.push({
      name: nm,
      node: o,
      home,
      dir: new THREE.Vector3(...d).normalize(),
      dist,
      win: WINDOW(nm),
      spin,
      mat: material,
      fade: 1,
    });
  }
  scene.remove(model);
  buildCameraPath();
  ready = true;
  boot('model loaded · ' + parts.length + '/34 parts · scroll');
}, (e) => {
  if (e.total) boot('fetching model · ' + Math.round((e.loaded / e.total) * 100) + '%');
}, (e) => {
  boot('ERROR · model failed to load · ' + ((e && (e.message || e.type)) || e));
});

/* ---------- camera path: three acts, one continuous spline ---------- */
const deg = (d) => (d * Math.PI) / 180;
function orbit(azDeg, elDeg, r, ty) {
  const az = deg(azDeg);
  const el = deg(elDeg);
  return new THREE.Vector3(
    Math.cos(el) * Math.cos(az) * r,
    Math.sin(el) * r + ty * 0.4,
    Math.cos(el) * Math.sin(az) * r
  );
}

let posCurve = null;
let tgtCurve = null;
let stops = []; // progress breakpoints per keyframe

function buildCameraPath() {
  const kf = [];
  const tg = [];
  /* act 1: hero, assembled — nose facing the viewer */
  kf.push(orbit(162, 12, 1250, 10)); tg.push(new THREE.Vector3(196, 0, 0));
  /* act 1: exploded wide */
  kf.push(orbit(32, 8, 1870, 0)); tg.push(new THREE.Vector3(196, 0, 0));
  /* act 2: reassembled medium */
  kf.push(orbit(14, 10, 1350, 0)); tg.push(new THREE.Vector3(196, 0, 0));
  /* act 3: one stop per component */
  for (const t of TOUR) {
    const part = parts.find((p) => p.name === t.part);
    const c = part ? part.home : CENTER.clone();
    const dir = new THREE.Vector3(...t.dir).normalize();
    kf.push(c.clone().addScaledVector(dir, t.dist));
    tg.push(c.clone());
  }
  /* end: pull back to the spec card */
  kf.push(orbit(48, 18, 1900, 0)); tg.push(new THREE.Vector3(196, 0, 0));

  stops = [0, P.explodeEnd + 0.06, P.tourStart - 0.04];
  for (let i = 0; i < TOUR.length; i++) stops.push(P.tourStart + ((i + 0.5) / TOUR.length) * TOUR_SPAN);
  stops.push(1);

  posCurve = new THREE.CatmullRomCurve3(kf, false, 'centripetal', 0.5);
  tgtCurve = new THREE.CatmullRomCurve3(tg, false, 'centripetal', 0.5);
}

function cameraAt(p) {
  if (!posCurve) return;
  /* map scroll progress onto the keyframe stops, piecewise linear */
  let i = 0;
  while (i < stops.length - 2 && p > stops[i + 1]) i++;
  const t = (i + (p - stops[i]) / (stops[i + 1] - stops[i])) / (stops.length - 1);
  posCurve.getPoint(THREE.MathUtils.clamp(t, 0, 1), camera.position);
  tgtCurve.getPoint(THREE.MathUtils.clamp(t, 0, 1), lookTarget);
  camera.lookAt(lookTarget);
}
const lookTarget = new THREE.Vector3();

/* ---------- scroll progress ---------- */
const story = document.getElementById('story');
const progressBar = document.getElementById('progressBar');
const hudMeta = document.getElementById('hudView');
const tbTitle = document.getElementById('tbTitle');
const tbSheet = document.getElementById('tbSheet');
const tbProgress = document.getElementById('tbProgress');
const SHEETS = Array.from(document.querySelectorAll('.panel')).map((p) => ({
  view: p.dataset.view || '',
  title: p.dataset.title || '',
}));
const HUD_DEFAULT = 'General arrangement';

function readScroll() {
  if (!story) return;
  const max = story.scrollHeight - window.innerHeight;
  target = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
}
window.addEventListener('scroll', readScroll, { passive: true });
readScroll();

/* ---------- callouts (exploded act only) ---------- */
const CALLOUTS = [
  { part: 'Right_Wing_Outer', label: 'Morphing outer panel', side: 'right' },
  { part: 'Front_Right_Arm_Upper', label: 'Vectoring pod', side: 'left' },
  { part: 'Payload_Door', label: 'Drop door', side: 'right' },
  { part: 'R2_Tail_VTail', label: 'Pusher + V-tail', side: 'left' },
];
const calloutEls = new Map();
const calloutHost = document.getElementById('callouts');
for (const c of CALLOUTS) {
  const el = document.createElement('span');
  el.className = 'callout';
  el.dataset.side = c.side;
  el.textContent = c.label;
  calloutHost.appendChild(el);
  calloutEls.set(c.part, el);
}
const v = new THREE.Vector3();
function placeCallouts(explode) {
  const show = explode > 0.72 && progress < P.tourStart - 0.02 && window.innerWidth > 720;
  for (const [name, el] of calloutEls) {
    const part = parts.find((p) => p.name === name);
    if (!part) continue;
    const off = part.dir.clone().multiplyScalar(part.dist * explode);
    v.copy(part.home).add(off).project(camera);
    const inside = v.z < 1 && Math.abs(v.x) < 0.92 && Math.abs(v.y) < 0.9;
    el.classList.toggle('on', show && inside);
    if (show && inside) {
      el.style.left = `${(v.x * 0.5 + 0.5) * 100}%`;
      el.style.top = `${(-v.y * 0.5 + 0.5) * 100}%`;
    }
  }
}

/* ---------- word reveal ---------- */
document.querySelectorAll('.reveal').forEach((el) => {
  const words = el.textContent.trim().split(/\s+/);
  el.textContent = '';
  const isDeep = el.classList.contains('headline') || el.classList.contains('display');
  words.forEach((w, i) => {
    const s = document.createElement('span');
    s.className = 'w';
    s.textContent = w;
    s.style.setProperty('--wd', `${(i * (isDeep ? 0.05 : 0.035)).toFixed(2)}s`);
    el.appendChild(s);
    el.appendChild(document.createTextNode(' '));
  });
});
const io = new IntersectionObserver(
  (entries) => {
    for (const e of entries) if (e.isIntersecting) e.target.classList.add('on');
  },
  { threshold: 0.3 }
);
document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

const cta = document.querySelector('[data-scroll-top]');
if (cta) cta.addEventListener('click', (e) => {
  e.preventDefault();
  window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
});

/* ---------- main loop ---------- */
let last = performance.now();
const sstep = (a, b, x) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  progress = reducedMotion ? target : progress + (target - progress) * Math.min(1, dt * 4.2);
  if (progressBar) progressBar.style.transform = `scaleX(${progress})`;
  if (tbProgress) tbProgress.style.transform = `scaleX(${progress})`;
  if (SHEETS.length) {
    const idx = Math.max(0, Math.min(SHEETS.length - 1, Math.round(progress * (SHEETS.length - 1))));
    const sheet = SHEETS[idx];
    const sheetNo = String(idx + 1).padStart(2, '0') + ' / ' + String(SHEETS.length).padStart(2, '0');
    if (tbSheet && tbSheet.textContent !== sheetNo) tbSheet.textContent = sheetNo;
    if (tbTitle && tbTitle.textContent !== sheet.title && sheet.title) tbTitle.textContent = sheet.title;
  }

  if (ready) {
    cameraAt(progress);

    /* explode: up through act 1, back together entering the tour */
    const up = sstep(0.03, P.explodeEnd, progress);
    const down = sstep(P.holdEnd - 0.06, P.tourStart, progress);
    const explode = up * (1 - down);

    /* tour focus: isolate one part, ghost the rest */
    let focusIdx = -1;
    if (progress >= P.tourStart && progress <= P.tourEnd) {
      let best = 2;
      for (let i = 0; i < TOUR.length; i++) {
        const c = P.tourStart + ((i + 0.5) / TOUR.length) * TOUR_SPAN;
        const d = Math.abs(progress - c);
        if (d < best) { best = d; focusIdx = i; }
      }
    }
    if (hudMeta) {
      const idx = Math.max(0, Math.min(SHEETS.length - 1, Math.round(progress * (SHEETS.length - 1))));
      const label = SHEETS[idx].view || HUD_DEFAULT;
      if (hudMeta.textContent !== label) hudMeta.textContent = label;
    }

    for (const p of parts) {
      const [a, b] = p.win;
      const t = sstep(a, b, explode);
      p.node.position.copy(p.home).addScaledVector(p.dir, p.dist * t);
      if (p.spin && !reducedMotion) {
        let rate = 0.7 + 3.8 * sstep(P.tourStart, P.tourStart + 0.1, progress);
        if (focusIdx === TOUR.length - 1) rate = 8;
        p.node.rotateOnAxis(p.spin.axis, rate * dt);
      }
      /* isolation fade */
      const inTour = focusIdx !== -1;
      const idx = TOUR.findIndex((x) => x.part === p.name);
      const goal = !inTour || idx === focusIdx ? 1 : 0.06;
      p.fade += (goal - p.fade) * Math.min(1, dt * (reducedMotion ? 1 : 5));
      p.mat.opacity = p.fade;
      p.mat.depthWrite = p.fade > 0.5;
    }
    groundShadow.material.opacity = 0.55 * (1 - sstep(0, 0.4, explode));
    placeCallouts(explode);
  }

  renderer.render(scene, camera);
  if (ready && !window.__steadyDone) {
    window.__steadyDone = true;
    const bs = document.getElementById('boot-status');
    if (bs) bs.style.display = 'none';
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  applyViewBias();
  renderer.setSize(window.innerWidth, window.innerHeight);
  readScroll();
});
