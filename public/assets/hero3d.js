import * as THREE from '../vendor/three.module.min.js';

/* Q 版毛绒小人：白色绒球身体 + 棕色牛仔帽 + 大眼睛 + 两只小绒手，悬浮着会眨眼、张望、点一下会跳。 */

const canvas = document.getElementById('scene');
const mount = canvas && canvas.parentElement;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const pointer = { x: 0, y: 0 };
window.addEventListener('pointermove', (e) => {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
}, { passive: true });
window.addEventListener('pointerleave', () => { pointer.x = 0; pointer.y = 0; });

function makeEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0xf0f4ff);
  const plane = new THREE.PlaneGeometry(18, 18);
  [
    [0xcbd9ff, -8, 6, -6],
    [0xffd6ef, 8, 4, -5],
    [0xd8f4ff, 0, -8, -4],
    [0xffffff, 3, 7, 6]
  ].forEach(([color, x, y, z]) => {
    const m = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    envScene.add(m);
  });
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

function fluffSphere(radius, segments) {
  const geo = new THREE.SphereGeometry(radius, segments, Math.round(segments * 0.7));
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n =
      Math.sin(v.x * 6.1 + v.y * 3.7) * 0.5 +
      Math.sin(v.y * 7.3 + v.z * 5.1) * 0.3 +
      Math.sin(v.z * 8.7 + v.x * 4.3) * 0.2;
    v.multiplyScalar(1 + n * 0.013);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildMascot() {
  const root = new THREE.Group();

  const fur = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.92, metalness: 0,
    sheen: 1, sheenRoughness: 0.75, sheenColor: new THREE.Color(0xdfe9ff),
    clearcoat: 0.15, clearcoatRoughness: 0.6, envMapIntensity: 0.9
  });
  const hatMat = new THREE.MeshPhysicalMaterial({
    color: 0x8a5731, roughness: 0.92, metalness: 0,
    sheen: 1, sheenRoughness: 0.8, sheenColor: new THREE.Color(0x5b3a1e),
    clearcoat: 0.1, envMapIntensity: 0.7
  });
  const hatDark = new THREE.MeshPhysicalMaterial({
    color: 0x5a3418, roughness: 0.9, metalness: 0.05, envMapIntensity: 0.6
  });
  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: 0x2a1a10, roughness: 0.12, metalness: 0.1,
    clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 2.2
  });
  const glint = new THREE.MeshBasicMaterial({ color: 0xffffff });

  /* 身体 */
  const body = new THREE.Mesh(fluffSphere(1, 96), fur);
  body.scale.set(1.02, 0.96, 1);
  root.add(body);

  /* 眼睛 */
  const eyes = new THREE.Group();
  const eyeGeo = new THREE.SphereGeometry(0.21, 40, 32);
  const glintGeo = new THREE.SphereGeometry(0.055, 16, 14);
  [-0.3, 0.3].forEach((x) => {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(x, 0.1, 0.83);
    eye.scale.set(0.92, 1.1, 0.7);
    eyes.add(eye);

    const g = new THREE.Mesh(glintGeo, glint);
    g.position.set(x - 0.06, 0.18, 0.97);
    eyes.add(g);

    const g2 = new THREE.Mesh(glintGeo, glint);
    g2.position.set(x + 0.07, 0.04, 0.98);
    g2.scale.setScalar(0.55);
    eyes.add(g2);
  });
  root.add(eyes);

  /* 两只小绒手 */
  const handGeo = fluffSphere(0.24, 40);
  const armL = new THREE.Mesh(handGeo, fur);
  armL.position.set(-0.92, -0.3, 0.34);
  armL.scale.set(1, 0.92, 0.95);
  const armR = armL.clone();
  armR.position.x = 0.92;
  root.add(armL, armR);

  /* 牛仔帽 */
  const hat = new THREE.Group();
  hat.position.set(0.04, 0.78, 0.02);
  hat.rotation.set(-0.16, 0.08, 0.16);
  root.add(hat);

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.04, 0.075, 64), hatMat);
  brim.scale.set(1, 1, 0.94);
  brim.position.y = 0;
  hat.add(brim);

  const brimCurl = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.055, 12, 64), hatMat);
  brimCurl.rotation.x = Math.PI / 2;
  brimCurl.scale.set(1, 0.94, 1);
  brimCurl.position.y = 0.01;
  hat.add(brimCurl);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.56, 0.46, 48), hatMat);
  crown.position.y = 0.26;
  hat.add(crown);

  const crownTop = new THREE.Mesh(new THREE.SphereGeometry(0.42, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), hatMat);
  crownTop.scale.set(1, 0.45, 0.95);
  crownTop.position.y = 0.48;
  hat.add(crownTop);

  const dent = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 16), hatMat);
  dent.scale.set(1.4, 0.5, 0.8);
  dent.position.set(0, 0.56, -0.02);
  hat.add(dent);

  const band = new THREE.Mesh(new THREE.TorusGeometry(0.53, 0.035, 12, 48), hatDark);
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.09;
  hat.add(band);

  return { root, body, eyes, hat, armL, armR };
}

function boot() {
  if (!canvas || !mount) return;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (err) {
    mount.classList.add('no-webgl');
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearAlpha(0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.environment = makeEnvironment(renderer);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(0, 0.18, 4.6);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xe6ecff, 1.25));
  const key = new THREE.DirectionalLight(0xfff6ef, 2.5);
  key.position.set(3, 4.6, 4.6);
  const rim = new THREE.DirectionalLight(0xa9d4ff, 1.9);
  rim.position.set(-4.2, 1.8, -3.2);
  const fill = new THREE.DirectionalLight(0xffd9ec, 0.8);
  fill.position.set(-2.5, -2, 3.5);
  scene.add(key, rim, fill);

  const mascot = buildMascot();
  const pivot = new THREE.Group();
  pivot.add(mascot.root);
  scene.add(pivot);

  let dragging = false, lastX = 0, spin = 0;
  let hop = null;
  canvas.addEventListener('pointerdown', (e) => {
    dragging = true; lastX = e.clientX;
    if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (dragging) { spin += (e.clientX - lastX) * 0.005; lastX = e.clientX; }
  });
  window.addEventListener('pointerup', () => { dragging = false; });
  canvas.addEventListener('click', () => { hop = { t0: performance.now() / 1000, dur: 0.9 }; });

  const smooth = { x: 0, y: 0 };

  function resize() {
    const r = mount.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width));
    const h = Math.max(1, Math.round(r.height));
    renderer.setSize(w, h, false);
    const aspect = w / h;
    const narrow = aspect < 1.05;
    camera.aspect = aspect;
    camera.fov = narrow ? 38 : 34;
    camera.position.z = narrow ? 6.0 : 4.6;
    pivot.scale.setScalar(narrow ? 0.9 : 1);
    camera.updateProjectionMatrix();
  }

  let t = 0;
  let prev = performance.now();

  function frame() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    t += dt;
    const clock = now / 1000;

    smooth.x += (pointer.x - smooth.x) * 0.05;
    smooth.y += (pointer.y - smooth.y) * 0.05;
    if (!dragging) spin += dt * 0.03;

    let lift = 0;
    let squash = 1;
    if (hop) {
      const p = (clock - hop.t0) / hop.dur;
      if (p >= 1) hop = null;
      else {
        lift = Math.sin(p * Math.PI) * 0.34;
        squash = 1 + Math.sin(p * Math.PI) * 0.07;
      }
    }

    pivot.position.y = Math.sin(t * 1.25) * 0.07 + lift;
    pivot.rotation.y = smooth.x * 0.32 + spin * 0.6;
    pivot.rotation.x = -smooth.y * 0.12 + Math.sin(t * 1.25) * 0.02;
    pivot.rotation.z = Math.sin(t * 0.85) * 0.02;
    pivot.scale.set(1 / squash, squash, 1 / squash);

    /* 手臂轻摆 */
    mascot.armL.position.y = -0.3 + Math.sin(t * 1.4) * 0.03;
    mascot.armR.position.y = -0.3 + Math.sin(t * 1.4 + 0.4) * 0.03;

    /* 眨眼 */
    const blink = (t % 4.4) > 4.22 ? 0.12 : 1;
    mascot.eyes.scale.y += (blink - mascot.eyes.scale.y) * 0.45;
    mascot.eyes.scale.x = 1;
    mascot.eyes.scale.z = 1;

    /* 帽子轻轻晃 */
    mascot.hat.rotation.z = 0.16 + Math.sin(t * 1.1) * 0.02;
    mascot.hat.rotation.x = -0.16 + Math.sin(t * 1.35 + 0.6) * 0.02;

    camera.position.x = smooth.x * 0.22;
    camera.position.y = 0.18 - smooth.y * 0.12;
    camera.lookAt(0, 0.1, 0);

    renderer.render(scene, camera);
  }

  let raf = 0, running = true;
  function loop() { if (!running) return; frame(); raf = requestAnimationFrame(loop); }

  new ResizeObserver(resize).observe(mount);
  resize();

  if (reduceMotion) {
    pivot.rotation.y = 0.14;
    renderer.render(scene, camera);
  } else {
    loop();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { running = false; cancelAnimationFrame(raf); }
    else if (!reduceMotion && !running) { running = true; loop(); }
  });
}

boot();
