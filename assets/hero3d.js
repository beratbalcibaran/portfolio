// Hero scene: the KELO Robile drives a loop through a blueprint room, LiDAR scanning live.
import * as THREE from 'three';

const host = document.getElementById('hero3d');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (host) {
  THREE.Object3D.DEFAULT_UP.set(0, 0, 1);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0a0b0d, 9, 24);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 100);
  camera.up.set(0, 0, 1);

  scene.add(new THREE.HemisphereLight(0xdfe7f1, 0x14161a, 1.0));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(-3, -4, 9); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
  key.shadow.bias = -0.0006; scene.add(key);
  const warm = new THREE.PointLight(0xffd23f, 6, 6, 1.6); warm.position.set(0, 0, 1.2); scene.add(warm);

  // floor + blueprint grid
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.95 }));
  floor.receiveShadow = true; scene.add(floor);
  const grid = new THREE.GridHelper(40, 80, 0x2a2f37, 0x181b20); grid.rotation.x = Math.PI / 2; grid.position.z = 0.002; scene.add(grid);

  // room: 8 x 6 m like the KELO simulator world
  const W = 8, H = 6, ox = -W / 2, oy = -H / 2;
  const boxes = [
    [ox + 2.0, oy + 1.5, ox + 3.0, oy + 2.5, 0.9], [ox + 5.0, oy + 3.0, ox + 6.0, oy + 4.5, 0.9],
    [ox + 3.475, oy + 0.0, ox + 3.525, oy + 1.2, 1.4], [ox + 6.475, oy + 4.8, ox + 6.525, oy + 6.0, 1.4],
    [ox + 0.6, oy + 4.4, ox + 1.8, oy + 5.4, 0.72],
  ];
  const walls = [[ox - 0.08, oy - 0.08, ox + W + 0.08, oy], [ox - 0.08, oy + H, ox + W + 0.08, oy + H + 0.08], [ox - 0.08, oy, ox, oy + H], [ox + W, oy, ox + W + 0.08, oy + H]];
  const solid = new THREE.MeshStandardMaterial({ color: 0x252a32, roughness: 0.75 });
  const edge = new THREE.LineBasicMaterial({ color: 0x4a515c });
  const edgeHot = new THREE.LineBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.75 });
  function block(x1, y1, x2, y2, h, mat, em) {
    const g = new THREE.BoxGeometry(x2 - x1, y2 - y1, h);
    const m = new THREE.Mesh(g, mat); m.position.set((x1 + x2) / 2, (y1 + y2) / 2, h / 2); m.castShadow = m.receiveShadow = true; scene.add(m);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), em); e.position.copy(m.position); scene.add(e);
  }
  boxes.forEach(b => block(b[0], b[1], b[2], b[3], b[4], solid, edgeHot));
  walls.forEach(w => block(w[0], w[1], w[2], w[3], 0.45, solid, edge));

  // ---- signals from the other projects, floating above the room and always turned to the camera:
  //      an EOG trace (eye-controlled interface) and a voice spectrum (speech emotion recognition)
  const eogGroup = new THREE.Group(), audGroup = new THREE.Group();
  eogGroup.position.set(ox + W * 0.58, oy + H * 0.62, 0); audGroup.position.set(ox + W * 0.3, oy + H * 0.32, 0);
  scene.add(eogGroup, audGroup);
  const EOG_N = 220, EOG_HALF = 1.9, EOG_Z = 2.6;
  const mkLine = (op, dz) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(EOG_N * 3), 3));
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffd23f, transparent: true, opacity: op })); l.frustumCulled = false; l.userData.dz = dz; eogGroup.add(l); return l; };
  const eogLines = [mkLine(0.95, 0), mkLine(0.3, 0.012), mkLine(0.3, -0.012)];
  const eogBase = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-EOG_HALF, 0, EOG_Z), new THREE.Vector3(EOG_HALF, 0, EOG_Z)]),
    new THREE.LineDashedMaterial({ color: 0x5a616c, dashSize: 0.08, gapSize: 0.08 }));
  eogBase.computeLineDistances(); eogGroup.add(eogBase);
  function eog(u) {                       // blink spike, look-left / look-right plateaus, a little noise
    const m = ((u % 4) + 4) % 4, plate = (a, b, k = 14) => (m > a && m < b) ? (1 - Math.exp(-(m - a) * k)) * (1 - Math.exp(-(b - m) * k)) : 0;
    return 0.95 * Math.exp(-((m - 0.6) ** 2) / 0.003) - 0.5 * plate(1.4, 2.2) + 0.42 * plate(2.8, 3.5) + 0.03 * Math.sin(u * 37) + 0.02 * Math.sin(u * 91);
  }
  const BARS = 36, AUD_HALF = 1.7, AUD_Z = 1.7;
  const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.07, 1), new THREE.MeshStandardMaterial({ color: 0x5ad1f5, emissive: 0x2a9cc0, roughness: 0.4, transparent: true, opacity: 0.9 }), BARS);
  audGroup.add(bars);
  const bm = new THREE.Matrix4(), bq = new THREE.Quaternion(), bp = new THREE.Vector3(), bs = new THREE.Vector3();
  function face(g) { g.rotation.z = Math.atan2(camera.position.y - g.position.y, camera.position.x - g.position.x) - Math.PI / 2; }
  function updateSignals(t) {
    for (const l of eogLines) {
      const a = l.geometry.attributes.position.array;
      for (let i = 0; i < EOG_N; i++) { const x = -EOG_HALF + 2 * EOG_HALF * i / (EOG_N - 1); a.set([x, 0, EOG_Z + l.userData.dz + 0.55 * eog(x * 0.9 - t * 0.9)], i * 3); }
      l.geometry.attributes.position.needsUpdate = true;
    }
    // speech-like envelope: syllables inside phrases, three formant bumps
    const env = 0.3 + 0.7 * Math.max(0, Math.sin(t * 1.6)) ** 0.6 * (0.55 + 0.45 * Math.abs(Math.sin(t * 12.5)));
    for (let i = 0; i < BARS; i++) {
      const f = i / (BARS - 1), formant = Math.exp(-((f - 0.22) ** 2) / 0.01) + 0.7 * Math.exp(-((f - 0.55) ** 2) / 0.008) + 0.35 * Math.exp(-((f - 0.8) ** 2) / 0.006);
      const h = 0.06 + 0.95 * env * (0.2 + formant) * (0.75 + 0.25 * Math.sin(t * 9 + i * 1.7));
      bp.set(-AUD_HALF + 2 * AUD_HALF * f, 0, AUD_Z + h / 2); bs.set(1, 1, h); bm.compose(bp, bq, bs); bars.setMatrixAt(i, bm);
    }
    bars.instanceMatrix.needsUpdate = true;
    face(eogGroup); face(audGroup);
  }

  // KELO Robile (0.85 x 0.53 m)
  const robot = new THREE.Group(); scene.add(robot);
  {
    const m = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
    const alu = m(0x9aa1ab, { metalness: 0.6, roughness: 0.35 }), yellow = m(0xffc400, { roughness: 0.45 }), dark = m(0x15171a);
    const add = (geo, mat, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; robot.add(o); return o; };
    add(new THREE.BoxGeometry(0.85, 0.53, 0.2), alu, 0, 0, 0.17);
    for (const sx of [1, -1]) for (const sy of [1, -1]) {
      add(new THREE.BoxGeometry(0.16, 0.12, 0.22), yellow, sx * 0.345, sy * 0.205, 0.18);
      add(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 18), dark, sx * 0.3, sy * 0.17, 0.05);
    }
    add(new THREE.BoxGeometry(0.81, 0.49, 0.02), m(0x4b5058), 0, 0, 0.28);
    add(new THREE.BoxGeometry(0.3, 0.2, 0.32), m(0x7d848e, { metalness: 0.4 }), -0.12, 0, 0.45);
    add(new THREE.BoxGeometry(0.11, 0.11, 0.03), m(0x1f6f3f, { emissive: 0x0b3d1e }), -0.12, 0, 0.62);
    add(new THREE.CylinderGeometry(0.025, 0.035, 0.07, 18), dark, 0.3, 0, 0.33, Math.PI / 2);
    add(new THREE.BoxGeometry(0.025, 0.09, 0.025), m(0x30343a), 0.4, 0, 0.36);
    add(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 8), alu, -0.25, 0, 0.53, Math.PI / 2);
    add(new THREE.BoxGeometry(0.06, 0.06, 0.05), m(0x2b6cb0, { emissive: 0x0d2a4d }), -0.25, 0, 0.8);
  }

  // smooth loop through the room (closed Catmull-Rom spline)
  const pts = [[1.0, 1.0], [2.4, 0.7], [4.4, 0.75], [6.3, 1.0], [7.1, 2.0], [7.0, 3.4], [6.9, 5.3], [5.7, 5.4], [4.4, 4.9], [4.0, 3.4],
    [3.6, 2.9], [1.9, 3.3], [0.75, 3.0], [0.7, 2.0]].map(([x, y]) => new THREE.Vector3(ox + x, oy + y, 0));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
  const LEN = curve.getLength();
  const trailGeo = new THREE.BufferGeometry().setFromPoints(curve.getSpacedPoints(400).map(p => new THREE.Vector3(p.x, p.y, 0.01)));
  const trail = new THREE.Line(trailGeo, new THREE.LineDashedMaterial({ color: 0x4ade80, dashSize: 0.12, gapSize: 0.09, transparent: true, opacity: 0.45 }));
  trail.computeLineDistances(); scene.add(trail);

  // LiDAR: 2D ray casting against the room, drawn as a fan
  const N = 150, FOV = 3.2, RMAX = 5.6;
  const rayGeo = new THREE.BufferGeometry(); rayGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
  const rays = new THREE.LineSegments(rayGeo, new THREE.LineBasicMaterial({ color: 0x5ad1f5, transparent: true, opacity: 0.16 }));
  const hitGeo = new THREE.BufferGeometry(); hitGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  const hits = new THREE.Points(hitGeo, new THREE.PointsMaterial({ color: 0x5ad1f5, size: 0.055, transparent: true, opacity: 0.95 }));
  rays.frustumCulled = hits.frustumCulled = false; scene.add(rays, hits);
  const rects = boxes.map(b => b.slice(0, 4)).concat(walls);
  function cast(x, y, a) {
    const dx = Math.cos(a), dy = Math.sin(a); let best = RMAX;
    for (const [x1, y1, x2, y2] of rects) {
      let t0 = -Infinity, t1 = Infinity;
      if (Math.abs(dx) > 1e-9) { let p = (x1 - x) / dx, q = (x2 - x) / dx; if (p > q) [p, q] = [q, p]; t0 = Math.max(t0, p); t1 = Math.min(t1, q); } else if (x < x1 || x > x2) continue;
      if (Math.abs(dy) > 1e-9) { let p = (y1 - y) / dy, q = (y2 - y) / dy; if (p > q) [p, q] = [q, p]; t0 = Math.max(t0, p); t1 = Math.min(t1, q); } else if (y < y1 || y > y2) continue;
      if (t1 >= Math.max(t0, 0) && t0 > 0 && t0 < best) best = t0;
    }
    return best;
  }

  let s = 0, visible = true, last = performance.now(), camA = -0.9;
  const io = new IntersectionObserver(e => { visible = e[0].isIntersecting; }, { threshold: 0 });
  io.observe(host);
  document.addEventListener('visibilitychange', () => { last = performance.now(); });
  let mx = 0, my = 0;
  addEventListener('pointermove', e => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; }, { passive: true });

  function size() {
    const w = host.clientWidth, h = host.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h;
    // wide screens: push the room to the right half, the text sits on the left
    if (w / h > 1.2) camera.setViewOffset(w, h, -w * 0.2, 0, w, h);
    else camera.setViewOffset(w, h, 0, h * 0.24, w, h);   // portrait: robot in the upper half, text below
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', size); size();

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!visible || document.hidden) return;
    if (!reduce) s = (s + dt * 0.42 / LEN) % 1;
    s = Math.min(Math.max(s, 0), 0.99999);
    const p = curve.getPointAt(s), tan = curve.getTangentAt(s);
    const yaw = Math.atan2(tan.y, tan.x);
    robot.position.set(p.x, p.y, 0); robot.rotation.z = yaw;
    warm.position.set(p.x, p.y, 1.1);
    const lx = p.x + 0.3 * Math.cos(yaw), ly = p.y + 0.3 * Math.sin(yaw), z = 0.33;
    const rp = rayGeo.attributes.position.array, hp = hitGeo.attributes.position.array;
    for (let i = 0; i < N; i++) {
      const a = yaw - FOV / 2 + FOV * i / (N - 1), r = cast(lx, ly, a), ex = lx + r * Math.cos(a), ey = ly + r * Math.sin(a);
      rp.set([lx, ly, z, ex, ey, z], i * 6);
      if (r < RMAX) hp.set([ex, ey, z], i * 3); else hp.set([0, 0, -50], i * 3);
    }
    rayGeo.attributes.position.needsUpdate = true; hitGeo.attributes.position.needsUpdate = true;
    updateSignals(reduce ? 1.0 : now / 1000);
    // slow orbit, a bit of parallax with the mouse; the room sits on the right half of wide screens
    if (!reduce) camA += dt * 0.035;
    const r = camera.aspect > 1.2 ? 10.5 : 13.5;
    camera.position.set(Math.cos(camA) * r + mx * 0.8, Math.sin(camA) * r + my * 0.5, 6.4 - my * 0.6);
    camera.lookAt(0, 0, 0.9);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
}
