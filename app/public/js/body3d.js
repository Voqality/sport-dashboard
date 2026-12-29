// Visualiseur 3D du corps (three.js, modèle anatomique BodyParts3D). Chargé seulement à l'ouverture de l'écran « Corps ».
// Un seul moteur 3D pour toute l'appli : son canevas est rattaché au conteneur à chaque affichage.
import * as THREE from '../vendor/three/three.module.min.js';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { MeshoptDecoder } from '../vendor/three/libs/meshopt_decoder.module.js';
import { infoFor, levelOf, JOINT_ANCHORS } from './body.js';

const MODEL_URL = '/models/anatomie.glb';
const GROUPS = ['skin', 'skeleton', 'muscles', 'organs', 'vessels', 'nerves'];
const CARDIO = new Set(['heart', 'lung_l', 'lung_r', 'bronchi', 'trachea', 'diaphragm']);
const CARDIO_VESSELS = new Set(['aorta', 'pulmonary_vessels', 'coronary_arteries', 'vena_cava_superior', 'vena_cava_inferior']);

const COLORS = {
  idleMuscle: new THREE.Color('#4a5468'),
  level: { 1: new THREE.Color('#ffc29e'), 2: new THREE.Color('#ff8c55'), 3: new THREE.Color('#ff4d1a') },
  heart: new THREE.Color('#ff3b4e'), lung: new THREE.Color('#ff9fb0'), airway: new THREE.Color('#ffd0d8'),
  bone: new THREE.Color('#e9e1cf'), organIdle: new THREE.Color('#5a6175'), vessel: new THREE.Color('#d0303f'),
  joint: { 0: new THREE.Color('#5f6b80'), 1: new THREE.Color('#f5c451'), 2: new THREE.Color('#ff9a3c'), 3: new THREE.Color('#ff4d1a') },
  select: new THREE.Color('#2dd4e8'),
};

let engine = null; // { renderer, scene, camera, controls, parts, joints, ... }
let loading = null;

function skinMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uColor: { value: new THREE.Color('#9fb0c8') } },
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uColor; varying vec3 vN; varying vec3 vV;
      void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); float rim = pow(f, 2.5); gl_FragColor = vec4(uColor, 0.025 + 0.35*rim); }`,
  });
}

/** Charge le modèle une fois (mis en cache par le service worker ensuite). onProgress(0..1). */
function loadModel(onProgress) {
  if (loading) return loading;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loading = new Promise((resolve, reject) => {
    loader.load(MODEL_URL, (gltf) => resolve(gltf.scene), (e) => { if (e.total) onProgress?.(e.loaded / e.total); }, reject);
  }).catch((e) => { loading = null; throw e; });
  return loading;
}

function build(root) {
  const parts = []; // { key, system, mesh, mat }
  const skinMat = skinMaterial();
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    let system = null, key = null, o = obj;
    while (o && o !== root) {
      if (GROUPS.includes(o.name) && o.parent === root) system = o.name;
      else if (!key && o.name) key = o.name;
      o = o.parent;
    }
    if (!system) return;
    if (system === 'skin') { obj.material = skinMat; obj.renderOrder = 10; obj.raycast = () => {}; return; }
    const mat = new THREE.MeshStandardMaterial({ color: COLORS.idleMuscle, roughness: 0.55, metalness: 0.05, transparent: true, side: system === 'organs' ? THREE.DoubleSide : THREE.FrontSide });
    obj.material = mat;
    parts.push({ key: key ?? obj.name, system, mesh: obj, mat, info: infoFor(key ?? obj.name), scale0: obj.scale.clone() });
  });
  return parts;
}

async function ensureEngine(onProgress) {
  if (engine) return engine;
  const model = await loadModel(onProgress);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 20);
  camera.position.set(0, 1.0, 3.0);
  scene.add(new THREE.HemisphereLight('#dfe8ff', '#1a1f2b', 1.1));
  const key = new THREE.DirectionalLight('#ffffff', 1.6); key.position.set(1.5, 3, 2.5); scene.add(key);
  const back = new THREE.DirectionalLight('#7fa8ff', 0.7); back.position.set(-2, 1.5, -2.5); scene.add(back);
  scene.add(model);
  const parts = build(model);

  // Articulations et tendons : sphères lumineuses aux bons endroits.
  const joints = [];
  const jointGeo = new THREE.SphereGeometry(1, 24, 16);
  for (const [k, pos] of Object.entries(JOINT_ANCHORS)) {
    const mat = new THREE.MeshStandardMaterial({ color: COLORS.joint[0], emissive: COLORS.joint[0], emissiveIntensity: 0.4, transparent: true, depthTest: false });
    const m = new THREE.Mesh(jointGeo, mat);
    m.position.set(...pos);
    m.renderOrder = 20;
    scene.add(m);
    joints.push({ key: k, mesh: m, mat, info: infoFor(k), base: /achilles|patellar/.test(k) ? 0.018 : 0.03 });
  }

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.95, 0);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 0.8;
  controls.maxDistance = 5;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 1.2;
  controls.addEventListener('start', () => { controls.autoRotate = false; });

  engine = { renderer, scene, camera, controls, parts, joints, model, clock: new THREE.Clock(), selected: null, onPick: null, layer: 'muscles', load: null, raf: 0 };
  setupPicking(engine);
  return engine;
}

function setupPicking(e) {
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let down = null;
  const el = e.renderer.domElement;
  el.addEventListener('pointerdown', (ev) => { down = { x: ev.clientX, y: ev.clientY }; });
  el.addEventListener('pointerup', (ev) => {
    if (!down || Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 6) return;
    const r = el.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, e.camera);
    // Articulations d'abord (au-dessus de tout), puis les structures visibles de la couche.
    const jointHits = e.layer === 'joints' ? ray.intersectObjects(e.joints.filter(j => j.mesh.visible).map(j => j.mesh), false) : [];
    let picked = jointHits.length ? e.joints.find(j => j.mesh === jointHits[0].object) : null;
    if (!picked) {
      const pickable = e.parts.filter(p => p.mesh.visible && p.info && p.pickable);
      const hits = ray.intersectObjects(pickable.map(p => p.mesh), false);
      picked = hits.length ? pickable.find(p => p.mesh === hits[0].object) : null;
    }
    select(e, picked);
  });
}

function select(e, part) {
  e.selected = part ? part.info.key : null;
  applyLayer(e);
  e.onPick?.(part ? part.info : null);
}

/** Couleurs et visibilité selon la couche choisie et la séance. */
function applyLayer(e) {
  const { layer, load, selected } = e;
  for (const p of e.parts) {
    const lvl = levelOf(load, p.info);
    const isSel = selected && p.info?.key === selected;
    p.pickable = false;
    p.pulse = 0;
    let visible = true, color = COLORS.idleMuscle, opacity = 1, emissive = 0;
    if (p.system === 'skeleton') {
      color = COLORS.bone; opacity = layer === 'joints' ? 0.9 : layer === 'muscles' ? 0.18 : 0.12;
    } else if (p.system === 'muscles') {
      if (layer === 'muscles') {
        p.pickable = Boolean(p.info);
        color = lvl ? COLORS.level[lvl] : COLORS.idleMuscle; opacity = lvl ? 1 : 0.5; emissive = lvl ? 0.18 * lvl : 0;
      } else if (layer === 'organs' && p.key === 'diaphragm') {
        p.pickable = true; color = lvl ? COLORS.level[lvl] : COLORS.idleMuscle; opacity = 0.22; emissive = lvl ? 0.1 : 0;
      } else { color = COLORS.idleMuscle; opacity = layer === 'joints' ? 0.1 : 0.05; visible = layer !== 'organs'; }
    } else if (p.system === 'organs') {
      if (layer === 'organs') {
        if (CARDIO.has(p.key)) {
          p.pickable = true;
          const l = Math.max(1, lvl);
          color = p.key === 'heart' ? COLORS.heart : p.key.startsWith('lung') ? COLORS.lung : COLORS.airway;
          opacity = p.key.startsWith('lung') ? 0.7 : 1; emissive = 0.15 * l;
          p.pulse = p.key === 'heart' ? [0, 1.1, 1.7, 2.5][l] : p.key.startsWith('lung') ? [0, 0.25, 0.4, 0.6][l] : 0;
        } else { color = COLORS.organIdle; opacity = 0.18; }
      } else visible = false;
    } else if (p.system === 'vessels') {
      visible = layer === 'organs' && CARDIO_VESSELS.has(p.key); color = COLORS.vessel; opacity = 0.8;
    } else visible = false; // nerfs
    if (isSel) { color = COLORS.select; emissive = 0.5; opacity = 1; }
    p.mesh.visible = visible;
    p.mat.color.copy(color);
    p.mat.emissive.copy(color);
    p.mat.emissiveIntensity = emissive;
    p.mat.opacity = opacity;
    p.mat.depthWrite = opacity > 0.6;
    p.mesh.renderOrder = opacity > 0.6 ? 0 : 5;
    p.mesh.scale.copy(p.scale0);
  }
  for (const j of e.joints) {
    const lvl = levelOf(load, j.info);
    j.mesh.visible = layer === 'joints';
    const c = selected === j.info.key ? COLORS.select : COLORS.joint[lvl];
    j.mat.color.copy(c); j.mat.emissive.copy(c);
    j.mat.emissiveIntensity = lvl ? 0.6 + 0.2 * lvl : 0.2;
    j.mat.opacity = lvl ? 0.95 : 0.45;
    j.level = lvl;
  }
}

function resize(e, container) {
  const w = container.clientWidth, h = container.clientHeight;
  if (!w || !h) return;
  e.renderer.setSize(w, h, false);
  e.camera.aspect = w / h;
  e.camera.updateProjectionMatrix();
}

function loop(e, container) {
  cancelAnimationFrame(e.raf);
  const tick = () => {
    if (!e.renderer.domElement.isConnected) return; // écran quitté : on arrête l'animation
    const t = e.clock.getElapsedTime();
    for (const p of e.parts) {
      if (!p.pulse || !p.mesh.visible) continue;
      if (p.key === 'heart') {
        const beat = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 * p.pulse)), 8);
        p.mesh.scale.copy(p.scale0).multiplyScalar(1 + 0.06 * beat);
        p.mat.emissiveIntensity = 0.2 + 0.6 * beat;
      } else p.mesh.scale.copy(p.scale0).multiplyScalar(1 + 0.025 * Math.sin(t * Math.PI * 2 * p.pulse));
    }
    for (const j of e.joints) {
      if (!j.mesh.visible) continue;
      const s = j.base * (j.level ? 1 + 0.12 * j.level * (0.5 + 0.5 * Math.sin(t * 3)) : 0.7);
      j.mesh.scale.setScalar(s);
    }
    e.controls.update();
    e.renderer.render(e.scene, e.camera);
    e.raf = requestAnimationFrame(tick);
  };
  resize(e, container);
  tick();
}

/**
 * Affiche le corps dans `container` pour une charge de séance.
 * opts : { layer: 'muscles'|'organs'|'joints', onPick(info|null), onProgress(0..1) }
 */
export async function mountBody(container, load, opts = {}) {
  const e = await ensureEngine(opts.onProgress);
  if (!container.isConnected) return null;
  const changed = e.load !== load;
  e.load = load;
  e.layer = opts.layer ?? e.layer;
  e.onPick = opts.onPick ?? null;
  if (changed) { e.selected = null; e.controls.autoRotate = true; }
  focus(e, e.layer);
  container.replaceChildren(e.renderer.domElement);
  e.renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:none';
  applyLayer(e);
  loop(e, container);
  if (!e.resizeObs) {
    e.resizeObs = new ResizeObserver(() => { const c = e.renderer.domElement.parentElement; if (c) resize(e, c); });
  }
  e.resizeObs.disconnect();
  e.resizeObs.observe(container);
  return e;
}

const FOCUS = { muscles: { y: 0.93, d: 3.0 }, organs: { y: 1.3, d: 1.5 }, joints: { y: 0.93, d: 3.0 } };
function focus(e, layer) {
  const f = FOCUS[layer] ?? FOCUS.muscles;
  const { camera, controls } = e;
  const dir = camera.position.clone().sub(controls.target).normalize();
  controls.target.set(0, f.y, 0);
  camera.position.copy(controls.target).addScaledVector(dir, f.d);
  controls.update();
}

/** Change de couche sans recharger. */
export function setLayer(layer) {
  if (!engine) return;
  engine.layer = layer;
  engine.selected = null;
  focus(engine, layer);
  applyLayer(engine);
}

/** Sélectionne une structure (depuis la liste sous le corps). */
export function selectKey(key) {
  if (!engine) return;
  engine.selected = key;
  applyLayer(engine);
}

/** Vue de face / de dos. */
export function viewSide(side) {
  if (!engine) return;
  const { camera, controls } = engine;
  controls.autoRotate = false;
  const d = camera.position.distanceTo(controls.target);
  camera.position.set(0, controls.target.y + 0.05, side === 'back' ? -d : d);
  controls.update();
}

export const webglAvailable = () => {
  try { const c = document.createElement('canvas'); return Boolean(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
};
