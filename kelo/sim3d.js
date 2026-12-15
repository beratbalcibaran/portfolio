// Gazebo-style 3D view of the KELO simulator. Reads the simulator state from sim.js (globals).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const host = document.getElementById('view3d');
const wrap = document.getElementById('wrap');
let enabled = true;

// ---------------------------------------------------------------- renderer, scene, camera (Z up, world metres)
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
host.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb9bec4);
scene.fog = new THREE.Fog(0xb9bec4, 18, 40);
THREE.Object3D.DEFAULT_UP.set(0, 0, 1);

const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 200);
camera.up.set(0, 0, 1);
camera.position.set(4.0, -4.6, 7.2);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(4.0, 3.0, 0);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 1.5; controls.maxDistance = 25;
controls.update();
let homeMoved = false;
controls.addEventListener('start', () => { homeMoved = true; });

scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f96, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.position.set(-3, -5, 10); sun.target.position.set(4, 3, 0);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);

// ---------------------------------------------------------------- static world
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.0, ...o });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), mat(0xd3d6da));
ground.receiveShadow = true; ground.name = 'ground_plane';
scene.add(ground);
const grid = new THREE.GridHelper(40, 40, 0x9aa0a6, 0xb4b9be);
grid.rotation.x = Math.PI / 2; grid.position.set(START.x, START.y, 0.002);
scene.add(grid);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.h), mat(0xe9e6df));
floor.position.set(ROOM.w / 2, ROOM.h / 2, 0.004); floor.receiveShadow = true;
scene.add(floor);

const entities = [];   // {name, obj, kind, info()}
function addEntity(name, obj, kind, info) { obj.name = name; entities.push({ name, obj, kind, info }); scene.add(obj); return obj; }
function boxMesh(b, color, opts) {
  const g = new THREE.BoxGeometry(b.x2 - b.x1, b.y2 - b.y1, b.z2 - b.z1);
  const m = new THREE.Mesh(g, mat(color, opts));
  m.position.set((b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2, (b.z1 + b.z2) / 2);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
const wallMat = { transparent: true, opacity: 0.55 };
for (const b of STATIC_BOXES) {
  if (b.name.startsWith('wall')) { addEntity(b.name, boxMesh(b, 0xf2f2f0, wallMat), 'wall', () => sizeInfo(b)); continue; }
  if (b.name === 'table') continue;
  const color = b.name.startsWith('box') ? 0xc8a97e : 0xdedcd6;
  addEntity(b.name, boxMesh(b, color), 'model', () => sizeInfo(b));
}
{ // table: top + legs as one model
  const t = STATIC_BOXES.find(b => b.name === 'table');
  const g = new THREE.Group();
  const top = boxMesh(t, 0x8d6e52); g.add(top);
  for (const c of STATIC_CYLS) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 12), mat(0x5b5f66, { metalness: 0.5, roughness: 0.4 }));
    leg.rotation.x = Math.PI / 2; leg.position.set(c.x, c.y, 0.35); leg.castShadow = true; g.add(leg);
  }
  addEntity('table', g, 'model', () => sizeInfo(t) + '<br><span class="gz-note">top at 0.70 m: above the LiDAR plane, only the depth camera sees it</span>');
}
function sizeInfo(b) {
  const f = v => v.toFixed(2);
  const [mx, my] = toMap((b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2);
  return `<b>pose</b> x ${f(mx)} y ${f(my)} z ${f((b.z1 + b.z2) / 2)}<br><b>size</b> ${f(b.x2 - b.x1)} × ${f(b.y2 - b.y1)} × ${f(b.z2 - b.z1)} m`;
}

// ---------------------------------------------------------------- KELO Robile model
const kelo = new THREE.Group();
{
  const alu = mat(0xb8bcc2, { metalness: 0.6, roughness: 0.35 });
  const yellow = mat(0xf2c100, { roughness: 0.5 });
  const dark = mat(0x22252a, { roughness: 0.6 });
  const L = FOOT.xf - FOOT.xb, W = FOOT.y * 2;
  const add = (geo, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; o.receiveShadow = true; kelo.add(o); return o; };
  add(new THREE.BoxGeometry(L, W, 0.20), alu, 0, 0, 0.17);                         // chassis
  for (const sx of [1, -1]) for (const sy of [1, -1]) {
    add(new THREE.BoxGeometry(0.16, 0.12, 0.22), yellow, sx * (L / 2 - 0.08), sy * (W / 2 - 0.06), 0.18);   // KELO yellow corner caps
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 20), dark, sx * 0.30, sy * 0.17, 0.05);                // drive wheels
  }
  add(new THREE.BoxGeometry(L - 0.04, W - 0.04, 0.02), mat(0x60656c), 0, 0, 0.28);  // top plate
  add(new THREE.BoxGeometry(0.30, 0.20, 0.32), mat(0x9aa0a8, { metalness: 0.4 }), -0.12, 0, 0.45); // electronics cage
  add(new THREE.BoxGeometry(0.11, 0.11, 0.03), mat(0x1f6f3f), -0.12, 0, 0.62);     // Jetson
  add(new THREE.CylinderGeometry(0.025, 0.035, 0.07, 20), dark, 0.30, 0, 0.33, Math.PI / 2); // Hokuyo
  add(new THREE.BoxGeometry(0.025, 0.09, 0.025), mat(0x30343a), 0.40, 0, 0.36);   // RealSense
  add(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 8), alu, -0.25, 0, 0.53, Math.PI / 2); // mast
  add(new THREE.BoxGeometry(0.06, 0.06, 0.05), mat(0x2b6cb0), -0.25, 0, 0.80);     // Marvelmind hedgehog
  const estop = add(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 16), mat(0xd32f2f), -0.36, 0.20, 0.30, Math.PI / 2);
  estop.name = 'estop';
}
addEntity('kelo_robile', kelo, 'robot', () => {
  const [mx, my] = toMap(robot.x, robot.y);
  return `<b>pose</b> x ${mx.toFixed(2)} y ${my.toFixed(2)} yaw ${(robot.yaw * 180 / Math.PI).toFixed(0)}°<br>` +
    `<b>twist</b> vx ${robot.v[0].toFixed(2)} vy ${robot.v[1].toFixed(2)} wz ${robot.v[2].toFixed(2)}<br>` +
    `<b>footprint</b> 0.85 × 0.53 m<br><b>sensors</b> lidar, depth camera, hedgehog`;
});

// ---------------------------------------------------------------- dynamic objects
const personMesh = new THREE.Group();
{
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 1.25, 20), mat(0x3b5bdb));
  body.rotation.x = Math.PI / 2; body.position.z = 0.63; body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 14), mat(0xe0b48c));
  head.position.z = 1.45; head.castShadow = true;
  personMesh.add(body, head);
}
personMesh.visible = false; personMesh.name = 'person'; scene.add(personMesh);

const userGroup = new THREE.Group(); scene.add(userGroup);
let userSig = '';
function syncUser() {
  const sig = JSON.stringify(userBoxes.map(b => [b.x1, b.y1, b.x2, b.y2])) + JSON.stringify(userCyls.map(c => [c.x, c.y, c.r]));
  if (sig === userSig) return;
  userSig = sig;
  userGroup.clear();
  userBoxes.forEach(b => userGroup.add(boxMesh(b, 0xf08c3a)));
  userCyls.forEach(c => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(c.r, c.r, c.z2 - c.z1, 28), mat(0xf08c3a));
    m.rotation.x = Math.PI / 2; m.position.set(c.x, c.y, (c.z1 + c.z2) / 2); m.castShadow = true; m.receiveShadow = true;
    userGroup.add(m);
  });
  buildTree();
}

// lidar rays (Gazebo gpu_lidar style)
const MAXR = LIDAR.beams;
const rayGeo = new THREE.BufferGeometry();
rayGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAXR * 6), 3));
const rays = new THREE.LineSegments(rayGeo, new THREE.LineBasicMaterial({ color: 0x1e88e5, transparent: true, opacity: 0.35 }));
rays.frustumCulled = false; scene.add(rays);
const hitGeo = new THREE.BufferGeometry();
hitGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAXR * 3), 3));
const hits = new THREE.Points(hitGeo, new THREE.PointsMaterial({ color: 0x0d47a1, size: 0.05 }));
hits.frustumCulled = false; scene.add(hits);

// plan, goal, stops, AMCL estimate
const planLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x16a34a }));
planLine.frustumCulled = false; scene.add(planLine);
const goalMk = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 32), new THREE.MeshBasicMaterial({ color: 0x16a34a }));
scene.add(goalMk);
const estMk = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x0284c7 }));
estMk.frustumCulled = false; scene.add(estMk);
const stopGroup = new THREE.Group(); scene.add(stopGroup);
let stopSig = '';
const stopMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.8 });

// selection highlight
let selected = null;
const selBox = new THREE.BoxHelper(undefined, 0xf58113); selBox.visible = false; scene.add(selBox);

// ---------------------------------------------------------------- depth camera window (robot's eye)
const camCanvasHost = document.getElementById('gzCam');
const camRenderer = new THREE.WebGLRenderer({ antialias: true });
camRenderer.setPixelRatio(Math.min(devicePixelRatio, 2));
camCanvasHost.appendChild(camRenderer.domElement);
const robotCam = new THREE.PerspectiveCamera(58, 16 / 9, 0.05, 20);
robotCam.up.set(0, 0, 1);

// ---------------------------------------------------------------- UI: entity tree + inspector + bottom bar
const treeEl = document.getElementById('gzTree'), inspEl = document.getElementById('gzInsp');
function buildTree() {
  const items = entities.map(e => e.name).concat(userBoxes.map((b, i) => `obstacle_${i + 1}`), userCyls.map((c, i) => `cylinder_${i + 1}`));
  if (person) items.push('person');
  treeEl.innerHTML = items.map(n => `<div class="gz-item${selected === n ? ' sel' : ''}" data-n="${n}"><span class="gz-ico">${n === 'kelo_robile' ? '◆' : n === 'person' ? '●' : '▢'}</span>${n}</div>`).join('');
  treeEl.querySelectorAll('.gz-item').forEach(el => el.onclick = () => select(el.dataset.n));
}
function select(name) { selected = selected === name ? null : name; buildTree(); }
function objOf(name) {
  const e = entities.find(x => x.name === name); if (e) return e.obj;
  if (name === 'person') return person ? personMesh : null;
  const ob = /^obstacle_(\d+)$/.exec(name); if (ob) return userGroup.children[+ob[1] - 1] || null;
  const cy = /^cylinder_(\d+)$/.exec(name); if (cy) return userGroup.children[userBoxes.length + +cy[1] - 1] || null;
  return null;
}
function inspector() {
  if (!selected) { inspEl.innerHTML = '<span class="gz-note">Select an entity</span>'; selBox.visible = false; return; }
  const obj = objOf(selected);
  if (!obj) { selected = null; buildTree(); return; }
  const e = entities.find(x => x.name === selected);
  let html = `<div class="gz-name">${selected}</div>`;
  if (e) html += e.info();
  else if (selected === 'person') html += `<b>pose</b> x ${toMap(person.x, person.y).map(v => v.toFixed(2)).join(' y ')}<br><b>radius</b> ${person.r.toFixed(2)} m`;
  else { const p = obj.position; const [mx, my] = toMap(p.x, p.y); html += `<b>pose</b> x ${mx.toFixed(2)} y ${my.toFixed(2)}<br><span class="gz-note">added by you, not in the saved map</span>`; }
  inspEl.innerHTML = html;
  selBox.setFromObject(obj); selBox.visible = true;
}
buildTree();

const playBtn = document.getElementById('gzPlay'), stepBtn = document.getElementById('gzStep');
playBtn.onclick = () => { simPaused = !simPaused; playBtn.textContent = simPaused ? '▶' : '❚❚'; playBtn.title = simPaused ? 'Play' : 'Pause'; };
stepBtn.onclick = () => { stepRequest += 0.1; };
const timeEl = document.getElementById('gzTime'), rtfEl = document.getElementById('gzRtf'), iterEl = document.getElementById('gzIter');
const fmt = t => { const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`; };

// view toggle
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => {
  enabled = b.dataset.view === '3d';
  document.querySelectorAll('[data-view]').forEach(x => x.classList.toggle('active', x === b));
  wrap.classList.toggle('mode3d', enabled);
  requestAnimationFrame(() => { window.dispatchEvent(new Event('resize')); });
});

// click on the floor = active tool (drag = orbit)
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), floorPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
let down = null;
renderer.domElement.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) { down = null; return; }
  down = null;
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  // entity pick first (select mode only)
  if (tool === 'select') {
    const hit = ray.intersectObjects(scene.children.filter(o => o.isGroup || o.isMesh).filter(o => o !== ground && o !== floor), true)[0];
    if (hit) { let o = hit.object; while (o.parent && o.parent !== scene && o.parent !== userGroup) o = o.parent;
      const name = o.parent === userGroup ? (userGroup.children.indexOf(o) < userBoxes.length ? `obstacle_${userGroup.children.indexOf(o) + 1}` : `cylinder_${userGroup.children.indexOf(o) - userBoxes.length + 1}`) : o.name;
      if (name) select(name); }
    return;
  }
  const p = new THREE.Vector3();
  if (!ray.ray.intersectPlane(floorPlane, p)) return;
  applyTool({ tool, x0: p.x, y0: p.y, x1: p.x, y1: p.y, moved: false });
});
renderer.domElement.addEventListener('pointermove', e => {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const p = new THREE.Vector3();
  if (ray.ray.intersectPlane(floorPlane, p)) { const [mx, my] = toMap(p.x, p.y); document.getElementById('coords').textContent = `map: (${f2(mx)}, ${f2(my)})`; }
});
document.getElementById('gzHome').onclick = () => { camera.position.set(4.0, -4.6, 7.2); controls.target.set(4.0, 3.0, 0); };
document.getElementById('gzFollow').onclick = e => { follow = !follow; e.currentTarget.classList.toggle('on', follow); };
let follow = false;

// ---------------------------------------------------------------- per-frame update
function size() {
  const w = host.clientWidth, h = host.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.fov = w / h < 1 ? 68 : 45;          // narrow screens: wider lens so the whole room fits
  if (!homeMoved && w / h < 1) { camera.position.set(4.0, -3.4, 11.5); controls.target.set(4.0, 2.6, 0); }
  camera.updateProjectionMatrix();
  const cw = camCanvasHost.clientWidth, ch = camCanvasHost.clientHeight;
  camRenderer.setSize(cw, ch, false); robotCam.aspect = cw / ch; robotCam.updateProjectionMatrix();
}
addEventListener('resize', size);
let treeT = 0;
window.render3d = function () {
  if (!enabled) return;
  if (renderer.domElement.width === 0) size();
  syncUser();
  kelo.position.set(robot.x, robot.y, 0); kelo.rotation.z = robot.yaw;
  personMesh.visible = !!person;
  if (person) personMesh.position.set(person.x, person.y, 0);

  // lidar from ground truth (what the sensor really sees)
  const pos = rayGeo.attributes.position.array, hp = hitGeo.attributes.position.array;
  let n = 0, nh = 0;
  if (lastScan && mode !== 'stopped') {
    const lx = robot.x + lastScan.ox * Math.cos(robot.yaw), ly = robot.y + lastScan.ox * Math.sin(robot.yaw), z = 0.33;
    for (let k = 0; k < LIDAR.beams; k += 2) {
      const r = lastScan.ranges[k], a = robot.yaw + lastScan.angles[k], rr = r === Infinity ? LIDAR.range : r;
      const ex = lx + rr * Math.cos(a), ey = ly + rr * Math.sin(a);
      pos.set([lx, ly, z, ex, ey, z], n * 6); n++;
      if (r !== Infinity) { hp.set([ex, ey, z], nh * 3); nh++; }
    }
  }
  rayGeo.setDrawRange(0, n * 2); rayGeo.attributes.position.needsUpdate = true;
  hitGeo.setDrawRange(0, nh); hitGeo.attributes.position.needsUpdate = true;
  rays.visible = hits.visible = layerOn.scan;

  const plan = mode === 'navigation' ? nav.plan : (explore && explore.plan);
  if (plan && layerOn.plan) { planLine.geometry.setFromPoints(plan.map(([x, y]) => new THREE.Vector3(x, y, 0.02))); planLine.visible = true; } else planLine.visible = false;
  goalMk.visible = !!(nav.goal && mode === 'navigation');
  if (goalMk.visible) goalMk.position.set(nav.goal.x, nav.goal.y, 0.03);
  const est = mode === 'navigation' && loc.est && loc.state !== 'no pose yet' ? loc.est : null;
  estMk.visible = !!est;
  if (est) estMk.geometry.setFromPoints(footprintCorners(est.x, est.y, est.yaw).map(([x, y]) => new THREE.Vector3(x, y, 0.015)));
  const sSig = JSON.stringify(stops);
  if (sSig !== stopSig) { stopSig = sSig; stopGroup.clear(); stops.forEach(s => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 24), stopMat); m.rotation.x = Math.PI / 2; m.position.set(s.x, s.y, 0.012); stopGroup.add(m); }); }

  if (follow) { const dx = robot.x - controls.target.x, dy = robot.y - controls.target.y; controls.target.x += dx; controls.target.y += dy; camera.position.x += dx; camera.position.y += dy; }
  controls.update();
  inspector();
  if (performance.now() - treeT > 1000 || (!!person) !== treeEl.innerHTML.includes('data-n="person"')) { treeT = performance.now(); buildTree(); }
  renderer.render(scene, camera);

  // robot camera
  const c = Math.cos(robot.yaw), s = Math.sin(robot.yaw);
  robotCam.position.set(robot.x + 0.42 * c, robot.y + 0.42 * s, 0.38);
  robotCam.lookAt(robot.x + 3 * c, robot.y + 3 * s, 0.15);
  const vis = [rays.visible, hits.visible, kelo.visible, selBox.visible];
  rays.visible = hits.visible = kelo.visible = selBox.visible = false;
  camRenderer.render(scene, robotCam);
  [rays.visible, hits.visible, kelo.visible, selBox.visible] = vis;

  timeEl.textContent = fmt(simT);
  rtfEl.textContent = simPaused ? 'paused' : `${(rtf * 100).toFixed(0)} %`;
  iterEl.textContent = Math.round(simT / DT).toLocaleString('en');
};
wrap.classList.add('mode3d');
requestAnimationFrame(() => { size(); window.dispatchEvent(new Event('resize')); });
