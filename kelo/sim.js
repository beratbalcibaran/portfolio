'use strict';
// KELO navigation stack – browser model.
// World, footprint, limits, safety zones and status texts follow the kelo_docker repository
// (sim_world.yaml, nav2_params.yaml, safety.yaml, nav_logic.py). Everything runs client side.

// ---------------------------------------------------------------- constants
const ROOM = { w: 8.0, h: 6.0 };
const START = { x: 1.0, y: 1.0, yaw: 0.0 };          // map origin = where mapping starts
const LIDAR_Z = 0.20;
const LIDAR = { amin: -1.60, amax: 1.60, beams: 171, range: 5.6, noise: 0.01, hz: 10 };
const CAM = { hfov: 87 * Math.PI / 180, min: 0.28, max: 3.0, rays: 41, x: 0.40 };
const FOOT = { xf: 0.425, xb: -0.425, y: 0.265 };
const ROBOT_RADIUS = 0.265, INFLATION = 0.70, COST_SCALING = 10.0;
const VX_MAX = 0.25, VY_MAX = 0.08, WZ_MAX = 0.80, ACC = 1.0, AACC = 2.5;
const XY_TOL = 0.15, YAW_TOL = 0.20;
const PLAN_BLOCK = 90;           // keep ~0.37 m between path and obstacles (rectangular footprint)
const SLOW_ZONE = { xf: 1.025, xb: -0.575, y: 0.415, ratio: 0.6 };
const STUCK_S = 60;
const RES = 0.05, GX0 = -0.5, GY0 = -0.5, GW = 180, GH = 140, N = GW * GH;
const DT = 0.02;

const STATIC_BOXES = [
  { x1: -0.1, y1: -0.1, x2: 8.1, y2: 0.0, z1: 0, z2: 2, name: 'wall_s' },
  { x1: -0.1, y1: 6.0, x2: 8.1, y2: 6.1, z1: 0, z2: 2, name: 'wall_n' },
  { x1: -0.1, y1: 0.0, x2: 0.0, y2: 6.0, z1: 0, z2: 2, name: 'wall_w' },
  { x1: 8.0, y1: 0.0, x2: 8.1, y2: 6.0, z1: 0, z2: 2, name: 'wall_e' },
  { x1: 2.0, y1: 1.5, x2: 3.0, y2: 2.5, z1: 0, z2: 1, name: 'box_a' },
  { x1: 5.0, y1: 3.0, x2: 6.0, y2: 4.5, z1: 0, z2: 1, name: 'box_b' },
  { x1: 3.475, y1: 0.0, x2: 3.525, y2: 1.2, z1: 0, z2: 2, name: 'partition_1' },
  { x1: 6.475, y1: 4.8, x2: 6.525, y2: 6.0, z1: 0, z2: 2, name: 'partition_2' },
  { x1: 0.6, y1: 4.4, x2: 1.8, y2: 5.4, z1: 0.70, z2: 0.75, name: 'table' },
];
const STATIC_CYLS = [];
for (const px of [0.625, 1.775]) for (const py of [4.425, 5.375]) STATIC_CYLS.push({ x: px, y: py, r: 0.025, z1: 0, z2: 0.7, name: 'table_leg' });

// ---------------------------------------------------------------- helpers
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const hyp = Math.hypot;
let rngState = 12345;
const rand = () => { rngState = (rngState * 1664525 + 1013904223) >>> 0; return rngState / 4294967296; };
const gauss = () => { let u = 0, v = 0; while (u === 0) u = rand(); v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const cellOf = (x, y) => [Math.floor((x - GX0) / RES), Math.floor((y - GY0) / RES)];
const inGrid = (i, j) => i >= 0 && j >= 0 && i < GW && j < GH;
const cx = i => GX0 + (i + 0.5) * RES, cy = j => GY0 + (j + 0.5) * RES;
const toMap = (x, y) => [x - START.x, y - START.y];
const fromMap = (x, y) => [x + START.x, y + START.y];
const f2 = v => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2);

// ---------------------------------------------------------------- world state
const userBoxes = [];               // obstacles added by the visitor
const userCyls = [];
let person = null;                  // {x,y,r,vx,vy,phase,...}

function lidarObjects() {
  const boxes = STATIC_BOXES.concat(userBoxes).filter(b => b.z1 <= LIDAR_Z && b.z2 >= LIDAR_Z);
  const cyls = STATIC_CYLS.concat(userCyls);
  if (person) cyls.push(person);
  return { boxes, cyls };
}
function cameraObjects() {           // the depth camera also sees the table top and low objects
  const boxes = STATIC_BOXES.concat(userBoxes).filter(b => b.z1 <= 1.2 && b.z2 >= 0.05);
  const cyls = STATIC_CYLS.concat(userCyls);
  if (person) cyls.push(person);
  return { boxes, cyls };
}

function rayBox(ox, oy, dx, dy, b) {
  let t0 = -Infinity, t1 = Infinity;
  if (Math.abs(dx) < 1e-12) { if (ox < b.x1 || ox > b.x2) return Infinity; }
  else { let a = (b.x1 - ox) / dx, c = (b.x2 - ox) / dx; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); }
  if (Math.abs(dy) < 1e-12) { if (oy < b.y1 || oy > b.y2) return Infinity; }
  else { let a = (b.y1 - oy) / dy, c = (b.y2 - oy) / dy; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); }
  if (t1 < Math.max(t0, 0)) return Infinity;
  return t0 > 0 ? t0 : 0;
}
function rayCyl(ox, oy, dx, dy, c) {
  const px = ox - c.x, py = oy - c.y;
  const b = px * dx + py * dy, cc = px * px + py * py - c.r * c.r;
  const disc = b * b - cc;
  if (disc < 0) return Infinity;
  const s = Math.sqrt(disc);
  const t = -b - s;
  if (t > 0) return t;
  return -b + s > 0 ? 0 : Infinity;
}
function cast(ox, oy, ang, objs, max) {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  let best = Infinity;
  for (const b of objs.boxes) { const t = rayBox(ox, oy, dx, dy, b); if (t < best) best = t; }
  for (const c of objs.cyls) { const t = rayCyl(ox, oy, dx, dy, c); if (t < best) best = t; }
  return best <= max ? best : Infinity;
}

// ---------------------------------------------------------------- robot (ground truth + odometry)
const robot = { x: START.x, y: START.y, yaw: START.yaw, v: [0, 0, 0], cmd: [0, 0, 0], contacts: 0 };
const odom = { x: 0, y: 0, yaw: 0 };
let odomDelta = [0, 0, 0];          // accumulated robot-frame delta for the localizer
let lastScan = null;                 // {ranges, angles, t}
let lastCam = null;

function footprintCorners(x, y, yaw, m = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [[FOOT.xf + m, FOOT.y + m], [FOOT.xf + m, -FOOT.y - m], [FOOT.xb - m, -FOOT.y - m], [FOOT.xb - m, FOOT.y + m]]
    .map(([a, b]) => [x + c * a - s * b, y + s * a + c * b]);
}
function collides(x, y, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const inFoot = (px, py) => { const dx = px - x, dy = py - y; const a = c * dx + s * dy, b = -s * dx + c * dy;
    return a <= FOOT.xf && a >= FOOT.xb && Math.abs(b) <= FOOT.y; };
  const corners = footprintCorners(x, y, yaw);
  const objs = lidarObjects();
  for (const b of objs.boxes) {
    for (const [px, py] of corners) if (px >= b.x1 && px <= b.x2 && py >= b.y1 && py <= b.y2) return b.name || 'obstacle';
    for (const [px, py] of [[b.x1, b.y1], [b.x2, b.y1], [b.x1, b.y2], [b.x2, b.y2]]) if (inFoot(px, py)) return b.name || 'obstacle';
    // thin walls crossing the footprint
    const bxc = clamp(x, b.x1, b.x2), byc = clamp(y, b.y1, b.y2);
    if (inFoot(bxc, byc)) return b.name || 'obstacle';
  }
  for (const cl of objs.cyls) {
    const dx = cl.x - x, dy = cl.y - y; const a = c * dx + s * dy, b = -s * dx + c * dy;
    const qa = clamp(a, FOOT.xb, FOOT.xf), qb = clamp(b, -FOOT.y, FOOT.y);
    if (hyp(a - qa, b - qb) < cl.r) return cl.name || 'obstacle';
  }
  return null;
}

let contactLatch = false;
function stepRobot(dt) {
  const [cvx, cvy, cwz] = robot.cmd;
  robot.v[0] += clamp(cvx - robot.v[0], -ACC * dt, ACC * dt);
  robot.v[1] += clamp(cvy - robot.v[1], -ACC * dt, ACC * dt);
  robot.v[2] += clamp(cwz - robot.v[2], -AACC * dt, AACC * dt);
  const [vx, vy, wz] = robot.v;
  const c = Math.cos(robot.yaw), s = Math.sin(robot.yaw);
  const nx = robot.x + (c * vx - s * vy) * dt, ny = robot.y + (s * vx + c * vy) * dt, nyaw = wrap(robot.yaw + wz * dt);
  const hit = collides(nx, ny, nyaw);
  if (hit) {
    robot.v = [0, 0, 0];
    if (!contactLatch) { robot.contacts++; log(`sim: CONTACT with ${hit} (contacts ${robot.contacts})`, 'e'); contactLatch = true; }
    return;
  }
  contactLatch = false;
  robot.x = nx; robot.y = ny; robot.yaw = nyaw;
  // faulty odometry model: yaw rate over-reported ~6 %, linear under-reported ~1.2 %, small noise
  const ovx = vx * (1 - 0.012) + gauss() * 0.002, ovy = vy * (1 - 0.012) + gauss() * 0.002;
  const owz = wz * (1 + 0.06) + gauss() * 0.003;
  const oc = Math.cos(odom.yaw), os = Math.sin(odom.yaw);
  odom.x += (oc * ovx - os * ovy) * dt; odom.y += (os * ovx + oc * ovy) * dt; odom.yaw = wrap(odom.yaw + owz * dt);
  // body-frame delta for particles (compose approx.)
  odomDelta[0] += ovx * dt; odomDelta[1] += ovy * dt; odomDelta[2] += owz * dt;
}

// ---------------------------------------------------------------- sensors
let lidarCutUntil = -1;
function scanLidar(t) {
  if (t < lidarCutUntil) { lastScan = null; return; }
  const objs = lidarObjects();
  const ranges = new Float32Array(LIDAR.beams), angles = new Float32Array(LIDAR.beams);
  const lx = robot.x + 0.30 * Math.cos(robot.yaw), ly = robot.y + 0.30 * Math.sin(robot.yaw);
  for (let k = 0; k < LIDAR.beams; k++) {
    const a = LIDAR.amin + (LIDAR.amax - LIDAR.amin) * k / (LIDAR.beams - 1);
    angles[k] = a;
    let r = cast(lx, ly, robot.yaw + a, objs, LIDAR.range);
    if (r !== Infinity) r = Math.max(0.02, r + gauss() * LIDAR.noise);
    ranges[k] = r;
  }
  lastScan = { ranges, angles, t, ox: 0.30 };
}
function scanCamera(t) {
  const objs = cameraObjects();
  const pts = [];
  const ox = robot.x + CAM.x * Math.cos(robot.yaw), oy = robot.y + CAM.x * Math.sin(robot.yaw);
  for (let k = 0; k < CAM.rays; k++) {
    const a = -CAM.hfov / 2 + CAM.hfov * k / (CAM.rays - 1);
    const r = cast(ox, oy, robot.yaw + a, objs, CAM.max);
    pts.push({ a, r: r < CAM.min ? Infinity : r });
  }
  lastCam = { pts, t };
}

// ---------------------------------------------------------------- grids
const logOdds = new Float32Array(N);       // SLAM map being built
const camMark = new Uint8Array(N);         // cells first seen by the depth camera while mapping
let mapState = null;                       // saved map: 0 unknown, 1 free, 2 occupied
let mapCam = null;                         // occupied cells that came from the camera layer
let mapDist = null;                        // distance to nearest occupied (likelihood field)
const obstLayer = new Uint8Array(N);       // costmap obstacle layer (LiDAR)
const camLayer = new Uint8Array(N);        // costmap camera layer (depth)
let cost = new Uint8Array(N);              // inflated costmap
let costDirty = true;
let mapDirty = true;

function traceCells(x0, y0, x1, y1, fn) {
  let [i0, j0] = cellOf(x0, y0); const [i1, j1] = cellOf(x1, y1);
  const di = Math.abs(i1 - i0), dj = Math.abs(j1 - j0), si = i0 < i1 ? 1 : -1, sj = j0 < j1 ? 1 : -1;
  let err = di - dj;
  for (let n = 0; n < 400; n++) {
    if (i0 === i1 && j0 === j1) return;
    if (!inGrid(i0, j0)) return;
    fn(i0 + j0 * GW);
    const e2 = 2 * err;
    if (e2 > -dj) { err -= dj; i0 += si; }
    if (e2 < di) { err += di; j0 += sj; }
  }
}

function distanceTransform(occ, cap) {      // two-pass chamfer, metres
  const d = new Float32Array(N);
  const BIG = 1e9, a = RES, b = RES * Math.SQRT2;
  for (let k = 0; k < N; k++) d[k] = occ(k) ? 0 : BIG;
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const k = i + j * GW; let v = d[k];
    if (i > 0) v = Math.min(v, d[k - 1] + a);
    if (j > 0) { v = Math.min(v, d[k - GW] + a); if (i > 0) v = Math.min(v, d[k - GW - 1] + b); if (i < GW - 1) v = Math.min(v, d[k - GW + 1] + b); }
    d[k] = v;
  }
  for (let j = GH - 1; j >= 0; j--) for (let i = GW - 1; i >= 0; i--) {
    const k = i + j * GW; let v = d[k];
    if (i < GW - 1) v = Math.min(v, d[k + 1] + a);
    if (j < GH - 1) { v = Math.min(v, d[k + GW] + a); if (i < GW - 1) v = Math.min(v, d[k + GW + 1] + b); if (i > 0) v = Math.min(v, d[k + GW - 1] + b); }
    d[k] = Math.min(v, cap);
  }
  return d;
}

function slamUpdate() {                    // mapping with the (accurate) SLAM pose
  if (!lastScan) return;
  const lx = robot.x + lastScan.ox * Math.cos(robot.yaw), ly = robot.y + lastScan.ox * Math.sin(robot.yaw);
  for (let k = 0; k < LIDAR.beams; k += 1) {
    const r = lastScan.ranges[k], a = robot.yaw + lastScan.angles[k];
    const rr = r === Infinity ? LIDAR.range : r;
    const ex = lx + rr * Math.cos(a), ey = ly + rr * Math.sin(a);
    traceCells(lx, ly, ex, ey, idx => { logOdds[idx] = Math.max(-4, logOdds[idx] - 0.4); });
    if (r !== Infinity) {
      const [i, j] = cellOf(ex, ey);
      if (inGrid(i, j)) logOdds[i + j * GW] = Math.min(6, logOdds[i + j * GW] + 0.9);
    }
  }
  if (lastCam) {                            // camera_layer: true -> table tops make it into the map
    const ox = robot.x + CAM.x * Math.cos(robot.yaw), oy = robot.y + CAM.x * Math.sin(robot.yaw);
    for (const p of lastCam.pts) if (p.r !== Infinity) {
      const a = robot.yaw + p.a; const [i, j] = cellOf(ox + p.r * Math.cos(a), oy + p.r * Math.sin(a));
      if (inGrid(i, j)) { const k = i + j * GW; if (logOdds[k] < 1.5) camMark[k] = Math.min(255, camMark[k] + 1); }
    }
  }
  mapDirty = true;
}
const slamOcc = k => logOdds[k] > 1.5 || camMark[k] >= 3;
const slamFree = k => logOdds[k] < -1.0 && camMark[k] < 3;

function saveMap() {
  mapState = new Uint8Array(N); mapCam = new Uint8Array(N);
  for (let k = 0; k < N; k++) {
    if (slamOcc(k)) { mapState[k] = 2; if (logOdds[k] <= 1.5) mapCam[k] = 1; }
    else if (slamFree(k)) mapState[k] = 1;
  }
  finishMap();
}
function sampleMap() {                     // what a full LiDAR+camera mapping run produces
  mapState = new Uint8Array(N); mapCam = new Uint8Array(N);
  const lid = STATIC_BOXES.filter(b => b.z1 <= LIDAR_Z), cam = STATIC_BOXES.filter(b => b.z1 > LIDAR_Z);
  const h = RES / 2;
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const x = cx(i), y = cy(j), k = i + j * GW;
    const hitB = bs => bs.some(b => x + h > b.x1 && x - h < b.x2 && y + h > b.y1 && y - h < b.y2);
    const edge = bs => bs.some(b => x + h > b.x1 && x - h < b.x2 && y + h > b.y1 && y - h < b.y2 &&
      (x - h < b.x1 + RES || x + h > b.x2 - RES || y - h < b.y1 + RES || y + h > b.y2 - RES));
    if (edge(lid) || STATIC_CYLS.some(c => hyp(x - c.x, y - c.y) < c.r + h)) mapState[k] = 2;
    else if (edge(cam)) { mapState[k] = 2; mapCam[k] = 1; }
    else if (hitB(lid)) mapState[k] = 0;
    else if (x > 0 && x < ROOM.w && y > 0 && y < ROOM.h) mapState[k] = 1;
  }
  finishMap();
}
function finishMap() {
  mapDist = distanceTransform(k => mapState[k] === 2, 2.0);
  obstLayer.fill(0); camLayer.fill(0); costDirty = true; mapDirty = true;
}

function costmapUpdate(pose) {             // marking + clearing from the latest sensor data
  if (lastScan && pose) {
    const lx = pose.x + lastScan.ox * Math.cos(pose.yaw), ly = pose.y + lastScan.ox * Math.sin(pose.yaw);
    for (let k = 0; k < LIDAR.beams; k += 2) {
      const r = lastScan.ranges[k], a = pose.yaw + lastScan.angles[k];
      const rr = r === Infinity ? 3.0 : Math.min(r, 3.0);
      const ex = lx + rr * Math.cos(a), ey = ly + rr * Math.sin(a);
      traceCells(lx, ly, ex, ey, idx => { obstLayer[idx] = 0; });
      if (r !== Infinity && r <= 3.0) { const [i, j] = cellOf(ex, ey); if (inGrid(i, j)) obstLayer[i + j * GW] = 1; }
    }
  }
  if (lastCam && pose) {
    const ox = pose.x + CAM.x * Math.cos(pose.yaw), oy = pose.y + CAM.x * Math.sin(pose.yaw);
    for (const p of lastCam.pts) {
      const a = pose.yaw + p.a, rr = p.r === Infinity ? CAM.max : p.r;
      const ex = ox + rr * Math.cos(a), ey = oy + rr * Math.sin(a);
      traceCells(ox, oy, ex, ey, idx => { camLayer[idx] = 0; });
      if (p.r !== Infinity) { const [i, j] = cellOf(ex, ey); if (inGrid(i, j)) camLayer[i + j * GW] = 1; }
    }
  }
  costDirty = true;
}
function rebuildCost() {
  if (!mapState) return;
  const lethal = k => mapState[k] === 2 || mapState[k] === 0 || obstLayer[k] || camLayer[k];
  const d = distanceTransform(lethal, INFLATION + 0.1);
  const c = new Uint8Array(N);
  for (let k = 0; k < N; k++) {
    const v = d[k];
    if (v === 0) c[k] = 254;
    else if (v <= ROBOT_RADIUS) c[k] = 253;
    else if (v <= INFLATION) c[k] = Math.round(252 * Math.exp(-COST_SCALING * (v - ROBOT_RADIUS)));
  }
  cost = c; costDirty = false;
}

// ---------------------------------------------------------------- A* planner
function astar(sx, sy, gx, gy, costFn, startFree = 0.45, block = 253) {
  const [si, sj] = cellOf(sx, sy), [gi, gj] = cellOf(gx, gy);
  if (!inGrid(si, sj) || !inGrid(gi, gj)) return null;
  const s = si + sj * GW, g = gi + gj * GW;
  const gS = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const heap = [];  // [f, idx]
  const push = (f, k) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const h = k => hyp((k % GW) - gi, ((k / GW) | 0) - gj) * RES;
  gS[s] = 0; push(h(s), s);
  const nb = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  let iter = 0;
  while (heap.length && iter++ < 60000) {
    const [, k] = pop();
    if (closed[k]) continue;
    closed[k] = 1;
    if (k === g) break;
    const i = k % GW, j = (k / GW) | 0;
    for (const [di, dj, w] of nb) {
      const ni = i + di, nj = j + dj; if (!inGrid(ni, nj)) continue;
      const nk = ni + nj * GW; if (closed[nk]) continue;
      const nearStart = hyp(ni - si, nj - sj) * RES < startFree;
      const c = costFn(nk);
      if (c >= block && !nearStart) continue;
      const ng = gS[k] + w * RES * (1 + (nearStart ? 0 : c) / 15);
      if (ng < gS[nk]) { gS[nk] = ng; came[nk] = k; push(ng + h(nk), nk); }
    }
  }
  if (came[g] === -1 && g !== s) return null;
  const path = [];
  for (let k = g; k !== -1; k = came[k]) { path.push([cx(k % GW), cy((k / GW) | 0)]); if (k === s) break; }
  path.reverse();
  // smoothing (moving average, endpoints kept)
  const out = path.map(p => p.slice());
  for (let it = 0; it < 3; it++) for (let i = 2; i < out.length - 2; i++) {
    out[i][0] = (out[i - 2][0] + out[i - 1][0] + out[i][0] + out[i + 1][0] + out[i + 2][0]) / 5;
    out[i][1] = (out[i - 2][1] + out[i - 1][1] + out[i][1] + out[i + 1][1] + out[i + 2][1]) / 5;
  }
  if (out.length) { out[0] = [sx, sy]; out[out.length - 1] = [gx, gy]; }
  return out;
}
const costAt = (x, y) => { const [i, j] = cellOf(x, y); return inGrid(i, j) ? cost[i + j * GW] : 254; };

// ---------------------------------------------------------------- AMCL-style localizer
const loc = { parts: [], state: 'no pose yet', est: null, fit: 0, global: false, globalT: 0, globalTurn: 0, lastUpd: 0, poorSince: null };
function initParticles(x, y, yaw, sxy = 0.25, syaw = 0.25, n = 400) {
  loc.parts = [];
  for (let i = 0; i < n; i++) loc.parts.push({ x: x + gauss() * sxy, y: y + gauss() * sxy, yaw: wrap(yaw + gauss() * syaw), w: 1 / n });
  loc.est = { x, y, yaw }; loc.state = 'LOCALIZING'; loc.global = false;
}
function globalParticles(n = 3500) {
  loc.parts = [];
  let guard = 0;
  while (loc.parts.length < n && guard++ < n * 20) {
    const x = rand() * ROOM.w, y = rand() * ROOM.h;
    const [i, j] = cellOf(x, y); const k = i + j * GW;
    if (mapState[k] !== 1 || mapDist[k] < 0.3) continue;
    loc.parts.push({ x, y, yaw: wrap(rand() * 2 * Math.PI), w: 1 / n });
  }
}
function motionUpdate() {
  const [dx, dy, dth] = odomDelta; odomDelta = [0, 0, 0];
  if (!loc.parts.length || (dx === 0 && dy === 0 && dth === 0)) return;
  const tr = hyp(dx, dy);
  for (const p of loc.parts) {
    const ndx = dx + gauss() * (0.03 * tr + 0.0005), ndy = dy + gauss() * (0.03 * tr + 0.0005);
    const nth = dth + gauss() * (0.06 * Math.abs(dth) + 0.01 * tr + 0.0005);
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    p.x += c * ndx - s * ndy; p.y += s * ndx + c * ndy; p.yaw = wrap(p.yaw + nth);
  }
  if (loc.est) { const c = Math.cos(loc.est.yaw), s = Math.sin(loc.est.yaw); loc.est.x += c * dx - s * dy; loc.est.y += s * dx + c * dy; loc.est.yaw = wrap(loc.est.yaw + dth); }
}
function fieldAt(x, y) { const [i, j] = cellOf(x, y); return inGrid(i, j) ? mapDist[i + j * GW] : 2.0; }
function scanFit(pose) {
  if (!lastScan || !pose) return 0;
  let good = 0, tot = 0;
  const lx = pose.x + lastScan.ox * Math.cos(pose.yaw), ly = pose.y + lastScan.ox * Math.sin(pose.yaw);
  for (let k = 0; k < LIDAR.beams; k += 4) {
    const r = lastScan.ranges[k]; if (r === Infinity) continue;
    const a = pose.yaw + lastScan.angles[k]; tot++;
    if (fieldAt(lx + r * Math.cos(a), ly + r * Math.sin(a)) < 0.15) good++;
  }
  return tot ? good / tot : 0;
}
function sensorUpdate() {
  if (!lastScan || !loc.parts.length) return;
  const beams = [];
  for (let k = 0; k < LIDAR.beams; k += 5) if (lastScan.ranges[k] !== Infinity) beams.push(k);
  if (beams.length < 5) return;
  const sig2 = 2 * 0.08 * 0.08;
  let maxL = -Infinity;
  const L = new Float64Array(loc.parts.length);
  loc.parts.forEach((p, n) => {
    const lx = p.x + lastScan.ox * Math.cos(p.yaw), ly = p.y + lastScan.ox * Math.sin(p.yaw);
    let s = 0;
    for (const k of beams) {
      const r = lastScan.ranges[k], a = p.yaw + lastScan.angles[k];
      const d = fieldAt(lx + r * Math.cos(a), ly + r * Math.sin(a));
      s += Math.log(0.9 * Math.exp(-d * d / sig2) + 0.1);
    }
    L[n] = s * 0.35; if (L[n] > maxL) maxL = L[n];
  });
  let sum = 0;
  loc.parts.forEach((p, n) => { p.w *= Math.exp(L[n] - maxL); sum += p.w; });
  if (!(sum > 0)) { loc.parts.forEach(p => { p.w = 1 / loc.parts.length; }); return; }
  let neff = 0; loc.parts.forEach(p => { p.w /= sum; neff += p.w * p.w; }); neff = 1 / neff;
  // estimate
  let mx = 0, my = 0, ms = 0, mc = 0;
  loc.parts.forEach(p => { mx += p.w * p.x; my += p.w * p.y; ms += p.w * Math.sin(p.yaw); mc += p.w * Math.cos(p.yaw); });
  const myaw = Math.atan2(ms, mc);
  let vxy = 0, vy = 0;
  loc.parts.forEach(p => { vxy += p.w * ((p.x - mx) ** 2 + (p.y - my) ** 2); vy += p.w * wrap(p.yaw - myaw) ** 2; });
  loc.est = { x: mx, y: my, yaw: myaw };
  loc.sxy = Math.sqrt(vxy); loc.syaw = Math.sqrt(vy);
  // resample (low variance), shrink the cloud once converged
  if (neff < loc.parts.length * 0.5) {
    const target = loc.sxy < 0.3 ? 400 : Math.max(800, loc.parts.length);
    const out = [], step = 1 / target; let r = rand() * step, c = loc.parts[0].w, i = 0;
    for (let m = 0; m < target; m++) { const u = r + m * step; while (u > c && i < loc.parts.length - 1) { i++; c += loc.parts[i].w; }
      const p = loc.parts[i]; out.push({ x: p.x + gauss() * 0.01, y: p.y + gauss() * 0.01, yaw: wrap(p.yaw + gauss() * 0.01), w: 1 / target }); }
    loc.parts = out;
  }
  loc.fit = scanFit(loc.est);
}
function locStep(t) {
  motionUpdate();
  if (t - loc.lastUpd < 0.2) return;
  loc.lastUpd = t;
  sensorUpdate();
  if (!loc.est) return;
  const converged = loc.sxy < 0.12 && loc.syaw < 0.12;
  if (loc.state !== 'LOCALIZED') {
    if (converged && loc.fit > 0.6) {
      if (!(loc.global && loc.globalTurn < 0.5)) {   // global search: turn a bit first, avoids early lock-in
        loc.state = 'LOCALIZED'; loc.global = false; loc.poorSince = null;
        const [mx, my] = toMap(loc.est.x, loc.est.y);
        log(`LOCALIZED at (${f2(mx)}, ${f2(my)}, ${Math.round(loc.est.yaw * 180 / Math.PI)} deg), scan fit ${(loc.fit * 100).toFixed(0)} %`, 'g');
      }
    }
  } else {
    // loc_monitor: scan no longer matches the map -> divergence -> relocalize
    if (loc.fit < 0.35 && lastScan) {
      if (loc.poorSince === null) loc.poorSince = t;
      else if (t - loc.poorSince > 2.0) {
        log('loc_monitor: position divergence (scan fit ' + (loc.fit * 100).toFixed(0) + ' %): auto relocalize', 'w');
        startGlobalLocalize(t, true);
      }
    } else loc.poorSince = null;
  }
}
function startGlobalLocalize(t, auto = false) {
  globalParticles(); loc.state = 'LOCALIZING (global)'; loc.global = true; loc.globalT = t; loc.globalTurn = 0; loc.poorSince = null; loc.lastUpd = 0;
  loc.sxy = 9; loc.syaw = 9;
  if (!auto) log('Localize: no position given, searching the whole map while turning in place');
}

// ---------------------------------------------------------------- navigation (nav_watch + BT + controller)
const nav = { goal: null, plan: null, planT: -99, idx: 0, route: null, routeI: 0, waitUntil: -1, stuck: { best: null, since: 0 }, lastMove: -99, lastXY: null,
  personBlocking: false, cmStop: null, blocked: null, aligning: false, lastEscLog: -99, escUntil: -1, escCmd: null };
let mode = 'stopped';            // stopped | mapping | navigation
let explore = null;              // {target, plan, ...}
let brokenUntil = -1;
const stops = [];

function readiness(t) {
  if (t < lidarCutUntil) return [false, `no LiDAR scan for ${Math.max(1, Math.round(t - (lidarCutUntil - 6)))} s`];
  if (loc.state !== 'LOCALIZED') return [false, `not localized (${loc.state})`];
  if (t < brokenUntil) return [false, 'navigation node controller_server stopped: it is coming back by itself'];
  return [true, 'ready'];
}
function sendGoal(x, y, yaw, t, fromRoute = false) {
  if (mode !== 'navigation') { log('Send Goal: start navigation first', 'w'); return false; }
  const [ok, why] = readiness(t);
  if (!ok) { log(`Goal refused: robot is NOT READY: ${why}`, 'e'); return false; }
  if (costDirty) rebuildCost();
  if (costAt(x, y) >= 253) { log('Goal refused: the goal is inside an obstacle or too close to a wall: choose another goal', 'e'); return false; }
  if (!fromRoute) nav.route = null;
  nav.goal = { x, y, yaw }; nav.plan = null; nav.planT = -99; nav.idx = 0; nav.aligning = false;
  nav.stuck = { best: null, since: t }; nav.lastMove = t; nav.lastXY = [loc.est.x, loc.est.y];
  const [mx, my] = toMap(x, y);
  log(`Goal sent: (${f2(mx)}, ${f2(my)}${yaw === null ? '' : ', ' + Math.round(yaw * 180 / Math.PI) + ' deg'})`, 'i');
  return true;
}
function endGoal(msg, cls = 'i') {
  if (msg) log(msg, cls);
  nav.goal = null; nav.plan = null; robot.cmd = [0, 0, 0];
}
function pathRemaining(pose) {
  if (!nav.plan) return null;
  let s = hyp(nav.plan[nav.idx][0] - pose.x, nav.plan[nav.idx][1] - pose.y);
  for (let i = nav.idx; i < nav.plan.length - 1; i++) s += hyp(nav.plan[i + 1][0] - nav.plan[i][0], nav.plan[i + 1][1] - nav.plan[i][1]);
  return s;
}
function zonePoints(vx, vy) {
  // StopZone (velocity polygon) grows with the commanded speed, SlowdownZone is fixed (safety.yaml)
  if (!lastScan) return { stop: 0, slow: 0 };
  const sf = FOOT.xf + 0.05 + Math.max(0, vx) * 0.8, sb = FOOT.xb - 0.05 + Math.min(0, vx) * 0.8;
  const sy = FOOT.y + 0.05 + Math.abs(vy) * 0.8;
  let stop = 0, slow = 0;
  for (let k = 0; k < LIDAR.beams; k++) {
    const r = lastScan.ranges[k]; if (r === Infinity) continue;
    const a = lastScan.angles[k], px = lastScan.ox + r * Math.cos(a), py = r * Math.sin(a);
    if (px <= sf && px >= sb && Math.abs(py) <= sy) stop++;
    if (px <= SLOW_ZONE.xf && px >= SLOW_ZONE.xb && Math.abs(py) <= SLOW_ZONE.y) slow++;
  }
  return { stop, slow };
}
function detectPerson() {           // detector: person visible to the camera, on the path ahead
  if (!person || !lastCam || !nav.plan || !loc.est) return false;
  const dx = person.x - robot.x, dy = person.y - robot.y, d = hyp(dx, dy);
  const rel = Math.abs(wrap(Math.atan2(dy, dx) - robot.yaw));
  if (d > 4.0 || rel > CAM.hfov / 2) return false;
  // in map frame: is the person within 0.6 m of the path in the next 3 m?
  const c = Math.cos(loc.est.yaw - robot.yaw), s = Math.sin(loc.est.yaw - robot.yaw);
  const px = loc.est.x + c * dx - s * dy, py = loc.est.y + s * dx + c * dy;
  let acc = 0;
  for (let i = nav.idx; i < nav.plan.length - 1 && acc < 3.0; i++) {
    acc += hyp(nav.plan[i + 1][0] - nav.plan[i][0], nav.plan[i + 1][1] - nav.plan[i][1]);
    if (hyp(nav.plan[i][0] - px, nav.plan[i][1] - py) < 0.6) return true;
  }
  return false;
}
function blockedAhead(pose) {
  if (!nav.plan) return null;
  let acc = 0;
  for (let i = nav.idx; i < nav.plan.length - 1 && acc < 2.5; i++) {
    acc += hyp(nav.plan[i + 1][0] - nav.plan[i][0], nav.plan[i + 1][1] - nav.plan[i][1]);
    const [x, y] = nav.plan[i]; const [ci, cj] = cellOf(x, y); const k = ci + cj * GW;
    if (inGrid(ci, cj) && (obstLayer[k] || camLayer[k] || cost[k] >= 253) && hyp(x - pose.x, y - pose.y) > 0.3) return [hyp(x - pose.x, y - pose.y), x, y];
  }
  return null;
}
function follow(pose, path, idxRef, vmax, goalYaw, distToGoal) {
  // pure pursuit, paths followed forward, small lateral correction (omnidirectional base)
  let idx = idxRef.idx, best = Infinity;
  for (let i = idx; i < Math.min(path.length, idx + 40); i++) { const d = hyp(path[i][0] - pose.x, path[i][1] - pose.y); if (d < best) { best = d; idx = i; } }
  idxRef.idx = idx;
  let li = idx, acc = 0;
  while (li < path.length - 1 && acc < 0.5) { acc += hyp(path[li + 1][0] - path[li][0], path[li + 1][1] - path[li][1]); li++; }
  const [tx, ty] = path[li];
  const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw);
  const lx = c * (tx - pose.x) + s * (ty - pose.y), ly = -s * (tx - pose.x) + c * (ty - pose.y);
  const err = Math.atan2(ly, lx);
  if (Math.abs(err) > 0.9) return [0, 0, Math.sign(err) * 0.6];
  const v = Math.min(vmax * (1 - Math.abs(err) / 1.3), 0.6 * distToGoal + 0.04);
  return [Math.max(0, v), clamp(0.4 * ly, -VY_MAX, VY_MAX), clamp(1.6 * err, -WZ_MAX, WZ_MAX)];
}

function approachScale(pose, cmd, hitFn = footprintHits) {
  // collision_monitor FootprintApproach: simulate 1 s of the command, check the footprint against
  // obstacle cells of the costmap (they also remember things outside the LiDAR field of view)
  if (!pose) return 1;
  let x = pose.x, y = pose.y, yaw = pose.yaw;
  const [vx, vy, wz] = cmd;
  for (let s = 1; s <= 10; s++) {
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    x += (c * vx - sn * vy) * 0.1; y += (sn * vx + c * vy) * 0.1; yaw += wz * 0.1;
    if (hitFn(x, y, yaw)) return Math.max(0, (s - 2) / 10);
  }
  return 1;
}
function footprintHits(x, y, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (let a = FOOT.xb - 0.03; a <= FOOT.xf + 0.031; a += 0.1) for (let b = -FOOT.y - 0.03; b <= FOOT.y + 0.031; b += 0.08) {
    const [i, j] = cellOf(x + c * a - s * b, y + s * a + c * b);
    if (!inGrid(i, j)) return true;
    if (cost[i + j * GW] === 254) return true;
  }
  return false;
}
function escapeCmd(pose) {
  // Nav2-like backup recovery for the omnidirectional base: move to where the costmap is lower
  const cands = [[-0.12, 0, 0], [0, 0.08, 0], [0, -0.08, 0], [0.12, 0, 0], [-0.10, 0.08, 0], [-0.10, -0.08, 0], [0.10, 0.08, 0], [0.10, -0.08, 0]];
  let best = null, bestC = costAt(pose.x, pose.y);
  for (const cmd of cands) {
    if (approachScale(pose, cmd) < 1) continue;
    const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw);
    const nx = pose.x + (c * cmd[0] - s * cmd[1]) * 1.5, ny = pose.y + (s * cmd[0] + c * cmd[1]) * 1.5;
    const cc = costAt(nx, ny);
    if (cc < bestC) { bestC = cc; best = cmd; }
  }
  return best;
}
function navStep(t) {
  const pose = loc.est;
  nav.personBlocking = false; nav.cmStop = null; nav.blocked = null;
  if (!nav.goal) {
    if (nav.route && t >= nav.waitUntil && nav.route.length) {
      const s = nav.route[nav.routeI % nav.route.length];
      if (sendGoal(s.x, s.y, null, t, true)) { nav.routeI++; log(`route: driving to ${s.name}`); }
      else { nav.route = null; log('route stopped', 'w'); }
    }
    return [0, 0, 0];
  }
  const [ok] = readiness(t);
  if (!ok) { nav.stuck.since = t; return [0, 0, 0]; }
  // replan at 1 Hz like the Nav2 BT (and immediately when there is no plan)
  if (t - nav.planT > 1.0) {
    if (costDirty) rebuildCost();
    let p = astar(pose.x, pose.y, nav.goal.x, nav.goal.y, k => cost[k], 0.45, PLAN_BLOCK);
    if (!p) p = astar(pose.x, pose.y, nav.goal.x, nav.goal.y, k => cost[k], 0.45, 253);
    if (p && p.length > 1) { nav.plan = p; nav.idx = 0; nav.planT = t; }
    else if (t - nav.planT > 6.0) nav.plan = null;
  }
  const dGoal = hyp(nav.goal.x - pose.x, nav.goal.y - pose.y);
  // goal checker
  if (dGoal < XY_TOL || nav.aligning) {
    nav.aligning = true;
    if (nav.goal.yaw === null || Math.abs(wrap(nav.goal.yaw - pose.yaw)) < YAW_TOL) {
      const r = nav.route;
      endGoal('Goal reached.', 'g');
      if (r) { const s = r[(nav.routeI - 1 + r.length) % r.length]; nav.route = r; nav.waitUntil = t + 2.0; log(`route: at ${s.name}, waiting 2 s`); }
      return [0, 0, 0];
    }
    const rot = [0, 0, clamp(1.5 * wrap(nav.goal.yaw - pose.yaw), -0.6, 0.6)];
    if (approachScale(pose, rot) === 0) { const esc = escapeCmd(pose); if (esc) return esc; endGoal('Goal reached (no room to turn to the final heading).', 'g'); return [0, 0, 0]; }
    return rot;
  }
  // stuck timer (no progress for 60 s -> give up)
  const rem = pathRemaining(pose);
  const moved = nav.lastXY && hyp(pose.x - nav.lastXY[0], pose.y - nav.lastXY[1]) > 0.10;
  if (moved) { nav.lastXY = [pose.x, pose.y]; nav.lastMove = t; }
  if (rem !== null && (nav.stuck.best === null || rem < nav.stuck.best - 0.10)) { nav.stuck.best = rem; nav.stuck.since = t; }
  if (moved) nav.stuck.since = t;
  if (t - nav.stuck.since > STUCK_S) { endGoal(`Goal aborted: no progress for ${STUCK_S} s`, 'e'); nav.route = null; return [0, 0, 0]; }
  if (!nav.plan) return [0, 0, 0];
  if (detectPerson()) { nav.personBlocking = true; return [0, 0, 0]; }
  if (t < nav.escUntil && nav.escCmd && approachScale(pose, nav.escCmd) === 1) { nav.lastMove = t; return nav.escCmd; }
  const ref = { idx: nav.idx };
  let cmd = follow(pose, nav.plan, ref, VX_MAX, nav.goal.yaw, dGoal);
  nav.idx = ref.idx;
  const z = zonePoints(cmd[0], cmd[1]);
  const ap = approachScale(pose, cmd);
  if (ap < 1) {
    const esc = ap === 0 ? escapeCmd(pose) : null;
    if (esc) { cmd = esc; nav.escCmd = esc; nav.escUntil = t + 1.2; if (t - nav.lastEscLog > 30) { log('recovery: no room to turn, backing away from the obstacle', 'w'); nav.lastEscLog = t; } nav.lastMove = t; }
    else { cmd = cmd.map(v => v * ap); if (ap === 0) nav.cmStop = 'FootprintApproach'; }
  }
  if (z.stop >= 3 && (cmd[0] > 0.01 || Math.abs(cmd[1]) > 0.01)) { nav.cmStop = 'StopZone'; cmd = [0, 0, cmd[2]]; }
  else if (z.slow >= 3) cmd = [cmd[0] * SLOW_ZONE.ratio, cmd[1] * SLOW_ZONE.ratio, cmd[2]];
  nav.blocked = blockedAhead(pose);
  return cmd;
}
function robotStatus(t) {
  if (mode === 'stopped') return ['-', '', ''];
  if (mode === 'mapping') return explore ? ['RUNNING', 'run', 'auto-exploring (frontier search)'] : ['MAPPING', 'run', 'drive with W A S D / Q E or the arrows'];
  const [ok, why] = readiness(t);
  if (!nav.goal) {
    if (!ok) return ['NOT READY', 'bad', why];
    if (nav.route) return ['WAITING', 'wait', 'route: waiting at the stop'];
    return ['READY', 'ok', 'ready'];
  }
  if (!ok) return ['WAITING', 'wait', why];
  const progressing = t - nav.lastMove < 3.0;
  if (nav.personBlocking) return ['WAITING', 'wait', 'waiting for a person on the path to step aside'];
  if (nav.cmStop) return ['WAITING', 'wait', `collision monitor stop (${nav.cmStop}): something is inside the stop zone`];
  if (!nav.plan) return ['WAITING', 'wait', 'no path to the goal (the way is closed): waiting until a path is free'];
  if (progressing) return ['RUNNING', 'run', ''];
  if (nav.blocked) { const [d, x, y] = nav.blocked; const [mx, my] = toMap(x, y); return ['WAITING', 'wait', `obstacle on the path ${d.toFixed(1)} m ahead at (${f2(mx)}, ${f2(my)}): waiting, then driving around it`]; }
  return ['RUNNING', 'run', ''];
}

// ---------------------------------------------------------------- simulated person (sim_person.py)
let personServed = null, movingSince = null, personT = 0, personClosest = Infinity;
function pointAhead(path, x, y, ahead) {
  if (!path || path.length < 2) return null;
  let i0 = 0, bd = Infinity; path.forEach((p, i) => { const d = hyp(p[0] - x, p[1] - y); if (d < bd) { bd = d; i0 = i; } });
  let s = 0;
  for (let i = i0; i < path.length - 1; i++) {
    const [ax, ay] = path[i], [bx, by] = path[i + 1], seg = hyp(bx - ax, by - ay);
    if (seg > 0 && s + seg >= ahead) { const a = (ahead - s) / seg; return [ax + a * (bx - ax), ay + a * (by - ay), Math.atan2(by - ay, bx - ax)]; }
    s += seg;
  }
  return null;
}
function personStep(t, dt) {
  const modeSel = document.getElementById('personMode').value;
  if (person) {
    const d = hyp(robot.x - person.x, robot.y - person.y);
    personClosest = Math.min(personClosest, d);
    if (person.path) {          // walk along its path at its speed, then stand still at the end
      const [a, b] = person.path; const L = hyp(b[0] - a[0], b[1] - a[1]);
      if (t >= person.walkFrom) {
        const ns = Math.min(L, person.s + person.speed * dt);
        const nx = a[0] + (b[0] - a[0]) * ns / L, ny = a[1] + (b[1] - a[1]) * ns / L;
        const c = Math.cos(robot.yaw), sn = Math.sin(robot.yaw), ddx = nx - robot.x, ddy = ny - robot.y;
        const ra = c * ddx + sn * ddy, rb = -sn * ddx + c * ddy;
        const gap = hyp(ra - clamp(ra, FOOT.xb, FOOT.xf), rb - clamp(rb, -FOOT.y, FOOT.y));
        if (gap > person.r + 0.15) { person.s = ns; person.x = nx; person.y = ny; person.blockedT = 0; }   // people do not walk into the robot
        else if ((person.blockedT = (person.blockedT || 0) + dt) > 1.5 && !person.flipped) {   // step aside to the other side instead
          const sx = person.x, sy = person.y, ex = b[0] - a[0], ey = b[1] - a[1];
          person.path = [[sx, sy], [sx - ex, sy - ey]]; person.s = 0; person.flipped = true; person.blockedT = 0;
        }
      }
    }
    let why = null;
    if (!nav.goal) why = 'goal ended';
    else if (personClosest < 1.5 && d > personClosest + 1.0) why = 'robot passed';
    else if (t - personT > 60) why = 'time limit';
    if (why) { log(`sim_person: person removed (${why}), closest distance to the robot ${personClosest.toFixed(2)} m, collisions ${robot.contacts - person.c0}`); person = null; }
    return;
  }
  if (modeSel === 'off' || mode !== 'navigation' || !nav.goal || personServed === nav.goal) { movingSince = null; return; }
  if (hyp(robot.v[0], robot.v[1]) < 0.08) { movingSince = null; return; }
  if (movingSince === null) movingSince = t;
  if (t - movingSince < 2.0) return;
  const pose = loc.est; if (!pose || !nav.plan) return;
  const tgt = pointAhead(nav.plan, pose.x, pose.y, 1.8);
  if (!tgt || !pointAhead(nav.plan, pose.x, pose.y, 2.8)) return;
  const dyaw = wrap(robot.yaw - pose.yaw), c = Math.cos(dyaw), s = Math.sin(dyaw);
  const dx = tgt[0] - pose.x, dy = tgt[1] - pose.y;
  const px = robot.x + c * dx - s * dy, py = robot.y + s * dx + c * dy;
  const hd = tgt[2] + dyaw, hx = Math.cos(hd), hy = Math.sin(hd);
  personServed = nav.goal; personT = t; personClosest = Infinity;
  if (modeSel === 'cross') {
    const a = [px + 1.2 * hy, py - 1.2 * hx], b = [px - 1.2 * hy, py + 1.2 * hx];
    person = { x: a[0], y: a[1], r: 0.25, z1: 0, z2: 1.7, name: 'person', path: [a, b], s: 0, speed: 0.3, walkFrom: t, c0: robot.contacts };
    log('sim_person: a person crosses the path 1.8 m ahead');
  } else {
    // stands on the path, steps aside after a while
    const side = rand() < 0.5 ? 1 : -1;
    person = { x: px, y: py, r: 0.25, z1: 0, z2: 1.7, name: 'person', path: [[px, py], [px - side * 1.3 * hy, py + side * 1.3 * hx]], s: 0, speed: 0.5, walkFrom: t + 7, c0: robot.contacts };
    log('sim_person: a person stands on the path 1.8 m ahead');
  }
}

// ---------------------------------------------------------------- exploration (mapping)
let slamDist = null, slamDistT = -99;
function exploreStep(t) {
  if (t - slamDistT > 1.0) { slamDist = distanceTransform(slamOcc, 1.0); slamDistT = t; }
  const pose = { x: robot.x, y: robot.y, yaw: robot.yaw };
  const passable = k => !slamOcc(k) && slamDist[k] > 0.36;
  const needNew = !explore.target || t - explore.since > 25 || hyp(explore.target[0] - pose.x, explore.target[1] - pose.y) < 0.35
    || t - explore.planT > 3.0;
  if (needNew) {
    if (explore.target && (t - explore.since > 25)) explore.black.push(explore.target);
    // BFS over known free cells to the nearest frontier
    const [si, sj] = cellOf(pose.x, pose.y);
    const seen = new Uint8Array(N), q = [si + sj * GW]; seen[q[0]] = 1;
    let found = null;
    for (let h = 0; h < q.length; h++) {
      const k = q[h], i = k % GW, j = (k / GW) | 0;
      const isFrontier = slamFree(k) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => inGrid(i + a, j + b) && logOdds[i + a + (j + b) * GW] === 0);
      const far = hyp(cx(i) - pose.x, cy(j) - pose.y) > 0.8;
      if (isFrontier && far && !explore.black.some(bk => hyp(bk[0] - cx(i), bk[1] - cy(j)) < 0.6)) { found = [cx(i), cy(j)]; break; }
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + a, nj = j + b; if (!inGrid(ni, nj)) continue; const nk = ni + nj * GW;
        if (seen[nk]) continue; seen[nk] = 1;
        if ((slamFree(nk) && slamDist[nk] > 0.30) || h < 40) q.push(nk);
      }
    }
    if (!found) { log('Exploration complete: no frontiers left. Save Map, then Start Navigation.', 'g'); explore = null; return [0, 0, 0]; }
    const plan = astar(pose.x, pose.y, found[0], found[1], k => passable(k) || logOdds[k] === 0 && slamDist[k] > 0.36 ? 0 : 254, 0.5);
    if (!plan) { explore.black.push(found); explore.target = null; return [0, 0, 0]; }
    if (!explore.target || hyp(found[0] - explore.target[0], found[1] - explore.target[1]) > 0.3) explore.since = t;
    explore.target = found; explore.plan = plan; explore.idx = 0; explore.planT = t;
  }
  if (!explore.plan) return [0, 0, 0];
  const ref = { idx: explore.idx };
  const d = hyp(explore.target[0] - pose.x, explore.target[1] - pose.y);
  let cmd = follow(pose, explore.plan, ref, VX_MAX, null, Math.max(d, 0.4));
  explore.idx = ref.idx;
  const slamHits = (x, y, yaw) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (let a = FOOT.xb - 0.05; a <= FOOT.xf + 0.051; a += 0.1) for (let b = -FOOT.y - 0.05; b <= FOOT.y + 0.051; b += 0.08) {
      const [i, j] = cellOf(x + c * a - s * b, y + s * a + c * b);
      if (!inGrid(i, j) || slamOcc(i + j * GW)) return true;
    }
    return false;
  };
  const ap = approachScale(pose, cmd, slamHits);
  if (ap < 1) {
    if (ap > 0) cmd = cmd.map(v => v * ap);
    else {   // back away / slide to free space, then replan
      const cands = [[-0.12, 0, 0], [0, 0.08, 0], [0, -0.08, 0], [-0.1, 0.08, 0], [-0.1, -0.08, 0], [0.12, 0, 0], [0, 0, 0.5], [0, 0, -0.5]];
      cmd = cands.find(c => approachScale(pose, c, slamHits) === 1) || [0, 0, 0];
      explore.planT = -99;
    }
  }
  return cmd;
}

// ---------------------------------------------------------------- teleop
const keys = new Set();
function teleopCmd() {
  const k = s => keys.has(s);
  const vx = (k('w') || k('arrowup') ? 1 : 0) - (k('s') || k('arrowdown') ? 1 : 0);
  const wz = (k('a') || k('arrowleft') ? 1 : 0) - (k('d') || k('arrowright') ? 1 : 0);
  const vy = (k('q') ? 1 : 0) - (k('e') ? 1 : 0);
  if (!vx && !wz && !vy) return null;
  return [vx * 0.30, vy * 0.20, wz * 0.70];
}

// ---------------------------------------------------------------- main loop
let simT = 0, lastScanT = -1, lastCamT = -1, lastCostT = -1;
function tick(dt) {
  simT += dt;
  const t = simT;
  if (t - lastScanT >= 1 / LIDAR.hz) { lastScanT = t; scanLidar(t); }
  if (t - lastCamT >= 1 / 15) { lastCamT = t; scanCamera(t); }
  personStep(t, dt);
  let cmd = [0, 0, 0];
  const tele = teleopCmd();
  if (mode === 'mapping') {
    if (lastScanT === t) slamUpdate();
    if (tele) { if (explore) { explore = null; log('Auto-explore stopped (manual drive)', 'w'); } cmd = tele; }
    else if (explore) cmd = exploreStep(t);
  } else if (mode === 'navigation') {
    locStep(t);
    if (lastScanT === t && loc.est && loc.state === 'LOCALIZED') costmapUpdate(loc.est);
    if (t - lastCostT > 0.5 && costDirty) { lastCostT = t; rebuildCost(); }
    if (loc.global) {
      cmd = [0, 0, 0.5]; loc.globalTurn += 0.5 * dt / (2 * Math.PI);
      if (loc.globalTurn > 2.0) { loc.global = false; loc.state = 'NOT LOCALIZED'; loc.parts = []; log('Localize failed: no unique match. Use Set Initial Pose (2D Pose Estimate).', 'e'); }
    } else if (tele) {
      if (nav.goal) { endGoal('Goal cancelled (manual drive)', 'w'); nav.route = null; }
      cmd = tele;
    } else cmd = navStep(t);
    // cmd_vel_gate limits + collision monitor for teleop too
    if (tele) { const z = zonePoints(cmd[0], cmd[1]); if (z.stop >= 3 && cmd[0] > 0) cmd = [0, cmd[1], cmd[2]]; }
  }
  if (t < lidarCutUntil && mode === 'navigation') cmd = [0, 0, 0];   // collision monitor source timeout
  robot.cmd = [clamp(cmd[0], -0.30, 0.30), clamp(cmd[1], -0.30, 0.30), clamp(cmd[2], -WZ_MAX, WZ_MAX)];
  stepRobot(dt);
}

// ---------------------------------------------------------------- UI: logging
const logEl = document.getElementById('log');
const logLines = [];
function log(msg, cls = '') {
  const m = Math.floor(simT / 60), s = (simT % 60).toFixed(1).padStart(4, '0');
  logLines.push(`<span class="${cls}">[${String(m).padStart(2, '0')}:${s}] ${msg.replace(/</g, '&lt;')}</span>`);
  if (logLines.length > 200) logLines.shift();
  logEl.innerHTML = logLines.join('\n');
  logEl.scrollTop = logEl.scrollHeight;
}

// ---------------------------------------------------------------- UI: rendering
const canvas = document.getElementById('view'), ctx = canvas.getContext('2d');
const wrapEl = document.getElementById('wrap');
const mapCanvas = document.createElement('canvas'); mapCanvas.width = GW; mapCanvas.height = GH;
const mapCtx = mapCanvas.getContext('2d'); const mapImg = mapCtx.createImageData(GW, GH);
const costCanvas = document.createElement('canvas'); costCanvas.width = GW; costCanvas.height = GH;
const costCtx = costCanvas.getContext('2d'); const costImg = costCtx.createImageData(GW, GH);
let view = { s: 60, ox: 0, oy: 0, w: 0, h: 0, dpr: 1 };
const LAYERS = [
  ['world', 'World (truth)', true], ['map', 'Map', true], ['cost', 'Costmap', true], ['scan', 'LiDAR', true],
  ['cam', 'Depth cam', false], ['parts', 'Particles', true], ['plan', 'Plan', true], ['zones', 'Safety zones', true],
];
const layerOn = {};
const layersEl = document.getElementById('layers');
for (const [id, label, on] of LAYERS) {
  layerOn[id] = on;
  const l = document.createElement('label');
  l.innerHTML = `<input type="checkbox" ${on ? 'checked' : ''}> <span data-i18n="L_${id}">${label}</span>`;
  l.querySelector('input').addEventListener('change', e => { layerOn[id] = e.target.checked; });
  layersEl.appendChild(l);
}
document.getElementById('legend').innerHTML = [
  ['#e8eef5', 'occupied'], ['#3a4b5c', 'free'], ['#c084fc', 'camera layer'], ['#ec4899', 'lethal / inflation'], ['#fb923c', 'new obstacle'], ['#22d3ee', 'LiDAR'],
  ['#34d399', 'plan'], ['#fbbf24', 'person'], ['#94a3b8', 'robot (truth)'], ['#38bdf8', 'robot (estimate)'],
].map(([c, l]) => `<span style="--c:${c}" data-i18n="G_${l}">${l}</span>`).join('');

function resize() {
  const r = canvas.getBoundingClientRect(); const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
  const pad = r.width < 500 ? 8 : 24, wW = 9.0, wH = 7.0;
  const s = Math.min((r.width - 2 * pad) / wW, (r.height - 2 * pad) / wH);
  view = { s, ox: (r.width - s * wW) / 2 - GX0 * s, oy: (r.height + s * wH) / 2 + GY0 * s, w: r.width, h: r.height, dpr };
}
const W2S = (x, y) => [view.ox + x * view.s, view.oy - y * view.s];
const S2W = (px, py) => [(px - view.ox) / view.s, (view.oy - py) / view.s];

function renderMapImage() {
  const d = mapImg.data;
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const k = i + j * GW, p = (i + (GH - 1 - j) * GW) * 4;
    let st, isCam = false;
    if (mode === 'mapping' || !mapState) { st = slamOcc(k) ? 2 : slamFree(k) ? 1 : 0; isCam = st === 2 && logOdds[k] <= 1.5; }
    else { st = mapState[k]; isCam = !!mapCam[k]; }
    const [r, g, b, a] = st === 2 ? (isCam ? [192, 132, 252, 255] : [232, 238, 245, 255]) : st === 1 ? [58, 75, 92, 255] : [0, 0, 0, 0];
    d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = a;
  }
  mapCtx.putImageData(mapImg, 0, 0); mapDirty = false;
}
function renderCostImage() {
  const d = costImg.data;
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const k = i + j * GW, p = (i + (GH - 1 - j) * GW) * 4, c = cost[k];
    if (c === 0 || (mapState && mapState[k] === 0)) { d[p + 3] = 0; continue; }
    const dyn = (obstLayer[k] || camLayer[k]) && mapDist[k] > 0.11;
    if (dyn) { const cam = camLayer[k] && !obstLayer[k]; d[p] = cam ? 192 : 251; d[p + 1] = cam ? 132 : 146; d[p + 2] = cam ? 252 : 60; d[p + 3] = 235; continue; }
    if (c === 254) { d[p + 3] = 0; continue; }
    d[p] = 236; d[p + 1] = 72; d[p + 2] = 153;
    d[p + 3] = c >= 253 ? 70 : Math.round(c / 252 * 55);
  }
  costCtx.putImageData(costImg, 0, 0);
}
function drawRobot(x, y, yaw, fill, stroke, alpha = 1) {
  const pts = footprintCorners(x, y, yaw).map(([a, b]) => W2S(a, b));
  ctx.globalAlpha = alpha;
  ctx.beginPath(); pts.forEach(([a, b], i) => i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke();
  const [hx, hy] = W2S(x + 0.38 * Math.cos(yaw), y + 0.38 * Math.sin(yaw)), [ox, oy] = W2S(x, y);
  ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(hx, hy); ctx.stroke();
  // four KELO drive wheels
  ctx.fillStyle = stroke;
  for (const [a, b] of [[0.3, 0.17], [0.3, -0.17], [-0.3, 0.17], [-0.3, -0.17]]) {
    const c = Math.cos(yaw), s = Math.sin(yaw); const [px, py] = W2S(x + c * a - s * b, y + s * a + c * b);
    ctx.beginPath(); ctx.arc(px, py, Math.max(2, 0.05 * view.s), 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function poly(points, stroke, fill, dash) {
  ctx.beginPath(); points.forEach(([a, b], i) => { const [px, py] = W2S(a, b); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  ctx.setLineDash(dash || []); ctx.strokeStyle = stroke; ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]);
}
let drag = null, hover = null, costImgT = 0;
function draw() {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.fillStyle = '#070a0e'; ctx.fillRect(0, 0, view.w, view.h);
  // grid 1 m (map frame)
  ctx.strokeStyle = 'rgba(56,189,248,0.06)'; ctx.lineWidth = 1;
  for (let x = -0.0; x <= 9; x += 1) { const [a] = W2S(x + START.x - Math.floor(START.x) - 1, 0); ctx.beginPath(); ctx.moveTo(a, W2S(0, GY0)[1]); ctx.lineTo(a, W2S(0, GY0 + 7)[1]); ctx.stroke(); }
  for (let y = 0; y <= 7; y += 1) { const [, b] = W2S(0, y + START.y - Math.floor(START.y) - 1); ctx.beginPath(); ctx.moveTo(W2S(GX0, 0)[0], b); ctx.lineTo(W2S(GX0 + 9, 0)[0], b); ctx.stroke(); }
  const [gx, gy] = W2S(GX0, GY0 + GH * RES);
  ctx.imageSmoothingEnabled = false;
  if (layerOn.map && (mode !== 'stopped' || mapState)) { if (mapDirty) renderMapImage(); ctx.drawImage(mapCanvas, gx, gy, GW * RES * view.s, GH * RES * view.s); }
  if (layerOn.cost && mode === 'navigation' && mapState) {
    if (performance.now() - costImgT > 150) { renderCostImage(); costImgT = performance.now(); }
    ctx.drawImage(costCanvas, gx, gy, GW * RES * view.s, GH * RES * view.s);
  }
  if (layerOn.world) {
    for (const b of STATIC_BOXES.concat(userBoxes)) {
      const low = b.z1 > LIDAR_Z;
      poly([[b.x1, b.y1], [b.x2, b.y1], [b.x2, b.y2], [b.x1, b.y2]], low ? 'rgba(192,132,252,.55)' : 'rgba(148,163,184,.55)',
        b.user ? 'rgba(251,146,60,.28)' : 'rgba(148,163,184,.07)', low ? [4, 3] : null);
    }
    for (const c of userCyls) { const [px, py] = W2S(c.x, c.y); ctx.fillStyle = 'rgba(251,146,60,.28)'; ctx.strokeStyle = 'rgba(148,163,184,.55)'; ctx.beginPath(); ctx.arc(px, py, c.r * view.s, 0, 7); ctx.fill(); ctx.stroke(); }
    for (const c of STATIC_CYLS) { const [px, py] = W2S(c.x, c.y); ctx.fillStyle = 'rgba(148,163,184,.8)'; ctx.beginPath(); ctx.arc(px, py, 2, 0, 7); ctx.fill(); }
  }
  // map origin axes
  if (mode !== 'stopped') {
    const [ox, oy] = W2S(START.x, START.y);
    ctx.lineWidth = 2; ctx.strokeStyle = '#f87171'; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + 0.4 * view.s, oy); ctx.stroke();
    ctx.strokeStyle = '#34d399'; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox, oy - 0.4 * view.s); ctx.stroke();
  }
  // stops
  stops.forEach((s, i) => {
    const [px, py] = W2S(s.x, s.y);
    ctx.fillStyle = 'rgba(251,191,36,.18)'; ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(px, py, 10, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fbbf24'; ctx.font = '600 11px Inter'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s.name, px, py);
  });
  if (stops.length > 1) { ctx.setLineDash([3, 4]); ctx.strokeStyle = 'rgba(251,191,36,.4)'; ctx.beginPath(); stops.concat([stops[0]]).forEach((s, i) => { const [px, py] = W2S(s.x, s.y); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.stroke(); ctx.setLineDash([]); }
  const pose = mode === 'navigation' ? loc.est : mode === 'mapping' ? robot : null;
  // plan
  const plan = mode === 'navigation' ? nav.plan : explore && explore.plan;
  if (layerOn.plan && plan) {
    ctx.strokeStyle = '#34d399'; ctx.lineWidth = 2.2; ctx.beginPath();
    plan.forEach(([a, b], i) => { const [px, py] = W2S(a, b); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.stroke();
  }
  if (nav.goal && mode === 'navigation') {
    const [px, py] = W2S(nav.goal.x, nav.goal.y);
    ctx.strokeStyle = '#34d399'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px, py, 7, 0, 7); ctx.stroke();
    if (nav.goal.yaw !== null) { ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + 18 * Math.cos(nav.goal.yaw), py - 18 * Math.sin(nav.goal.yaw)); ctx.stroke(); }
  }
  if (explore && explore.target) { const [px, py] = W2S(explore.target[0], explore.target[1]); ctx.strokeStyle = '#34d399'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(px, py, 9, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  // particles
  if (layerOn.parts && mode === 'navigation' && loc.parts.length) {
    ctx.fillStyle = 'rgba(244,114,182,.55)';
    const stepP = Math.max(1, Math.floor(loc.parts.length / 1200));
    for (let i = 0; i < loc.parts.length; i += stepP) { const p = loc.parts[i]; const [px, py] = W2S(p.x, p.y); ctx.fillRect(px - 1, py - 1, 2, 2); }
  }
  // LiDAR (drawn from the estimated pose, like RViz does in the map frame)
  const scanPose = mode === 'navigation' ? (loc.est || null) : mode === 'mapping' ? robot : null;
  if (layerOn.scan && lastScan && scanPose) {
    const lx = scanPose.x + lastScan.ox * Math.cos(scanPose.yaw), ly = scanPose.y + lastScan.ox * Math.sin(scanPose.yaw);
    ctx.fillStyle = '#22d3ee';
    for (let k = 0; k < LIDAR.beams; k++) {
      const r = lastScan.ranges[k]; if (r === Infinity) continue;
      const a = scanPose.yaw + lastScan.angles[k]; const [px, py] = W2S(lx + r * Math.cos(a), ly + r * Math.sin(a));
      ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
    }
  }
  if (layerOn.cam && lastCam && scanPose) {
    const ox = scanPose.x + CAM.x * Math.cos(scanPose.yaw), oy = scanPose.y + CAM.x * Math.sin(scanPose.yaw);
    ctx.strokeStyle = 'rgba(192,132,252,.25)'; ctx.lineWidth = 1;
    for (const p of lastCam.pts) { const a = scanPose.yaw + p.a, r = p.r === Infinity ? CAM.max : p.r; const [x0, y0] = W2S(ox, oy), [x1, y1] = W2S(ox + r * Math.cos(a), oy + r * Math.sin(a)); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
  }
  // person
  if (person) {
    const [px, py] = W2S(person.x, person.y);
    ctx.fillStyle = 'rgba(251,191,36,.25)'; ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px, py, person.r * view.s, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fbbf24'; ctx.font = '600 10px Inter'; ctx.textAlign = 'center'; ctx.fillText('person', px, py - person.r * view.s - 6);
  }
  // robot: ground truth (grey) and estimate (blue)
  if (mode !== 'stopped' && layerOn.world) drawRobot(robot.x, robot.y, robot.yaw, 'rgba(148,163,184,.10)', 'rgba(148,163,184,.7)');
  if (pose && mode === 'navigation' && loc.state !== 'no pose yet') {
    const lz = loc.state === 'LOCALIZED';
    drawRobot(pose.x, pose.y, pose.yaw, lz ? 'rgba(56,189,248,.22)' : 'rgba(56,189,248,.08)', '#38bdf8', lz ? 1 : 0.55);
    if (layerOn.zones && lz) {
      const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw), T = ([a, b]) => [pose.x + c * a - s * b, pose.y + s * a + c * b];
      const sf = FOOT.xf + 0.05 + Math.max(0, robot.cmd[0]) * 0.8, sb = FOOT.xb - 0.05, sy = FOOT.y + 0.05 + Math.abs(robot.cmd[1]) * 0.8;
      poly([[SLOW_ZONE.xf, SLOW_ZONE.y], [SLOW_ZONE.xf, -SLOW_ZONE.y], [SLOW_ZONE.xb, -SLOW_ZONE.y], [SLOW_ZONE.xb, SLOW_ZONE.y]].map(T), 'rgba(251,191,36,.45)', null, [4, 4]);
      poly([[sf, sy], [sf, -sy], [sb, -sy], [sb, sy]].map(T), nav.cmStop ? '#f87171' : 'rgba(248,113,113,.55)', nav.cmStop ? 'rgba(248,113,113,.18)' : null);
    }
  } else if (mode === 'mapping') {
    drawRobot(robot.x, robot.y, robot.yaw, 'rgba(56,189,248,.22)', '#38bdf8');
  }
  // drag arrow (goal / pose)
  if (drag && drag.moved) {
    const [ax, ay] = W2S(drag.x0, drag.y0), [bx, by] = W2S(drag.x1, drag.y1);
    ctx.strokeStyle = drag.tool === 'pose' ? '#f472b6' : '#34d399'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    const ang = Math.atan2(by - ay, bx - ax);
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - 10 * Math.cos(ang - 0.4), by - 10 * Math.sin(ang - 0.4)); ctx.lineTo(bx - 10 * Math.cos(ang + 0.4), by - 10 * Math.sin(ang + 0.4)); ctx.closePath(); ctx.fillStyle = ctx.strokeStyle; ctx.fill();
  }
  if (mode === 'stopped' && !mapState) {
    ctx.fillStyle = 'rgba(125,143,163,.6)'; ctx.font = '13px Inter'; ctx.textAlign = 'center';
    ctx.fillText(T('stoppedHint'), view.w / 2, 18);
  }
}

// ---------------------------------------------------------------- UI: status & buttons
const $ = id => document.getElementById(id);
function updateUI() {
  const stateTxt = { stopped: 'Stopped', mapping: 'Mapping', navigation: 'Navigation' }[mode];
  $('stateLine').textContent = `State: ${stateTxt}` + (mode === 'navigation' ? `  ·  loc: ${loc.state}` : '');
  const [st, cls, why] = robotStatus(simT);
  const r = $('robotLine'); r.textContent = `Robot: ${st}`; r.className = 'robot ' + cls;
  $('reasonLine').textContent = why && why !== 'ready' ? why : '';
  const h = $('healthLine');
  if (mode === 'stopped') { h.textContent = 'Health: -'; h.className = 'health'; }
  else if (simT < brokenUntil) { h.textContent = 'Health: controller_server DOWN, respawning'; h.className = 'health bad'; }
  else if (simT < lidarCutUntil) { h.textContent = 'Health: /scan silent'; h.className = 'health bad'; }
  else { h.textContent = `Health: OK (${mode === 'mapping' ? 9 : 16} nodes)  ·  contacts ${robot.contacts}`; h.className = 'health ok'; }
  const nv = mode === 'navigation';
  $('bStartMap').disabled = mode !== 'stopped';
  $('bExplore').disabled = mode !== 'mapping'; $('bExplore').classList.toggle('on', !!explore);
  $('bSaveMap').disabled = mode !== 'mapping'; $('bStopMap').disabled = mode !== 'mapping';
  $('bStartNav').disabled = mode !== 'stopped' || !mapState; $('bSample').disabled = mode !== 'stopped';
  $('bInitOrigin').disabled = !nv; $('bLocalize').disabled = !nv || loc.global; $('bCancel').disabled = !nv || (!nav.goal && !nav.route);
  $('bStopNav').disabled = !nv; $('bRunRoute').disabled = !nv || stops.length < 2; $('bClearRoute').disabled = !stops.length;
  $('fLidar').disabled = !nv; $('fNode').disabled = !nv; $('fKidnap').disabled = !nv || loc.state !== 'LOCALIZED';
  $('bClearObs').disabled = !userBoxes.length && !userCyls.length;
}
function resetRobot() {
  robot.x = START.x; robot.y = START.y; robot.yaw = START.yaw; robot.v = [0, 0, 0]; robot.cmd = [0, 0, 0];
  odom.x = odom.y = odom.yaw = 0; odomDelta = [0, 0, 0];
}
function startMapping() {
  hideOverlay(); logOdds.fill(0); camMark.fill(0); resetRobot(); mode = 'mapping'; mapDirty = true;
  log('Start Mapping: slam_toolbox + simulator started. Drive with W A S D (Q/E strafe) or press Auto-explore.', 'i');
}
function startNavigation() {
  hideOverlay(); resetRobot(); mode = 'navigation';
  loc.parts = []; loc.est = null; loc.state = 'no pose yet'; loc.global = false; loc.fit = 0;
  nav.goal = null; nav.plan = null; nav.route = null; obstLayer.fill(0); camLayer.fill(0); costDirty = true; rebuildCost(); mapDirty = true;
  log('Start Navigation: map_server, AMCL, Nav2 (MPPI), collision monitors, nav_watch, health_monitor started.', 'i');
  log('The robot starts where mapping began, which is x=0, y=0 on the map. Set Initial Pose or Localize.', 'i');
}
function stopAll() {
  mode = 'stopped'; explore = null; person = null; nav.goal = null; nav.plan = null; nav.route = null; robot.cmd = [0, 0, 0]; robot.v = [0, 0, 0]; mapDirty = true;
}
$('bStartMap').onclick = startMapping;
$('bExplore').onclick = () => { if (explore) { explore = null; log('Auto-explore stopped'); } else { explore = { target: null, plan: null, black: [], since: simT, planT: -99, idx: 0 }; log('Auto-explore: driving to the nearest frontier (edge of the known map)'); } };
$('bSaveMap').onclick = () => {
  saveMap();
  let occ = 0, free = 0; for (let k = 0; k < N; k++) { if (mapState[k] === 2) occ++; else if (mapState[k] === 1) free++; }
  log(`Saved: /data/maps/room.yaml (${(free * RES * RES).toFixed(1)} m² free, ${occ} occupied cells)`, 'g');
  log('current.yaml -> room.yaml', 'g');
};
$('bStopMap').onclick = () => { if (!mapState) log('Stop Mapping: the map was not saved', 'w'); stopAll(); log('Mapping stopped.'); };
$('bStartNav').onclick = startNavigation;
$('bSample').onclick = () => { sampleMap(); log('Loaded sample map: room.yaml (8 m × 6 m, LiDAR + camera layer)', 'g'); startNavigation(); };
$('bInitOrigin').onclick = () => { initParticles(START.x, START.y, START.yaw); log('Set Initial Pose: (0.00, 0.00, 0 deg)'); };
$('bLocalize').onclick = () => startGlobalLocalize(simT);
$('bCancel').onclick = () => { nav.route = null; endGoal('Goal cancelled.', 'w'); };
$('bStopNav').onclick = () => { stopAll(); log('Navigation stopped.'); };
$('bRunRoute').onclick = () => {
  nav.route = stops.map(s => ({ ...s })); nav.routeI = 0; nav.waitUntil = simT;
  // start with the nearest stop
  if (loc.est) { let bi = 0, bd = Infinity; nav.route.forEach((s, i) => { const d = hyp(s.x - loc.est.x, s.y - loc.est.y); if (d < bd) { bd = d; bi = i; } }); nav.routeI = bi; }
  nav.goal = null; log(`route: ${nav.route.map(s => s.name).join(' → ')} → … (loop, 2 s at each stop)`);
};
$('bClearRoute').onclick = () => { stops.length = 0; nav.route = null; };
$('fLidar').onclick = () => { lidarCutUntil = simT + 6; log('fault: sensor lidar CUT for 6 s', 'w'); setTimeout(() => {}, 0); };
$('fNode').onclick = () => {
  brokenUntil = simT + 4; log('fault: controller_server killed', 'w');
  const t0 = simT; const chk = setInterval(() => { if (simT >= t0 + 4) { clearInterval(chk); log('health_monitor: controller_server respawned, Nav2 lifecycle reactivated', 'g'); } }, 200);
};
$('fKidnap').onclick = () => {
  for (let g = 0; g < 200; g++) {
    const x = 0.6 + rand() * 6.8, y = 0.6 + rand() * 4.8, yaw = wrap(rand() * 6.28);
    if (!collides(x, y, yaw) && hyp(x - robot.x, y - robot.y) > 2.0) {
      robot.x = x; robot.y = y; robot.yaw = yaw; robot.v = [0, 0, 0];
      if (nav.goal) { nav.route = null; endGoal('Goal cancelled (robot moved by hand)', 'w'); }
      log('fault: robot picked up and moved (kidnapped). Odometry did not see it.', 'w'); return;
    }
  }
};
$('bClearObs').onclick = () => { userBoxes.length = 0; userCyls.length = 0; log('sim: added obstacles cleared'); };
$('personMode').onchange = e => log(`sim_person: mode ${e.target.value}`);

// tools
let tool = 'goal';
document.querySelectorAll('.tool').forEach(b => b.onclick = () => {
  tool = b.dataset.tool; document.querySelectorAll('.tool').forEach(x => x.classList.toggle('active', x === b));
});
function canvasPos(e) { const r = canvas.getBoundingClientRect(); return S2W(e.clientX - r.left, e.clientY - r.top); }
canvas.addEventListener('pointerdown', e => {
  const [x, y] = canvasPos(e);
  canvas.setPointerCapture(e.pointerId);
  drag = { tool, x0: x, y0: y, x1: x, y1: y, moved: false };
});
canvas.addEventListener('pointermove', e => {
  const [x, y] = canvasPos(e);
  const [mx, my] = toMap(x, y);
  $('coords').textContent = `map: (${f2(mx)}, ${f2(my)})`;
  if (drag) { drag.x1 = x; drag.y1 = y; if (hyp(x - drag.x0, y - drag.y0) > 0.15) drag.moved = true; }
});
canvas.addEventListener('pointerup', () => {
  if (!drag) return;
  const d = drag; drag = null;
  applyTool(d);
});
function applyTool(d) {
  const yaw = d.moved ? Math.atan2(d.y1 - d.y0, d.x1 - d.x0) : null;
  if (d.tool === 'goal') {
    if (mode !== 'navigation') { log(mode === 'mapping' ? 'Goals need navigation: Save Map, Stop Mapping, Start Navigation' : 'Start navigation first', 'w'); return; }
    sendGoal(d.x0, d.y0, yaw, simT);
  } else if (d.tool === 'pose') {
    if (mode !== 'navigation') { log('Start navigation first', 'w'); return; }
    initParticles(d.x0, d.y0, yaw === null ? (loc.est ? loc.est.yaw : 0) : yaw);
    const [mx, my] = toMap(d.x0, d.y0);
    log(`Set Initial Pose: (${f2(mx)}, ${f2(my)}, ${Math.round((yaw || 0) * 180 / Math.PI)} deg)`);
  } else if (d.tool === 'obstacle') {
    const hitI = userBoxes.findIndex(b => d.x0 >= b.x1 && d.x0 <= b.x2 && d.y0 >= b.y1 && d.y0 <= b.y2);
    if (hitI >= 0) { userBoxes.splice(hitI, 1); log('sim: obstacle removed'); return; }
    const hitC = userCyls.findIndex(c => hyp(d.x0 - c.x, d.y0 - c.y) <= c.r);
    if (hitC >= 0) { userCyls.splice(hitC, 1); log('sim: cylinder removed'); return; }
    let x1 = d.x0 - 0.25, y1 = d.y0 - 0.25, x2 = d.x0 + 0.25, y2 = d.y0 + 0.25;
    if (d.moved) { x1 = Math.min(d.x0, d.x1); x2 = Math.max(d.x0, d.x1); y1 = Math.min(d.y0, d.y1); y2 = Math.max(d.y0, d.y1); }
    if (x2 - x1 < 0.1) x2 = x1 + 0.1; if (y2 - y1 < 0.1) y2 = y1 + 0.1;
    const box = { x1, y1, x2, y2, z1: 0, z2: 1, name: 'obstacle', user: true };
    userBoxes.push(box);
    if (collides(robot.x, robot.y, robot.yaw)) { userBoxes.pop(); log('sim: not on top of the robot', 'w'); return; }
    log(`sim: obstacle added (${(x2 - x1).toFixed(2)} × ${(y2 - y1).toFixed(2)} m), not in the saved map`);
  } else if (d.tool === 'stop') {
    if (mapState && costAt(d.x0, d.y0) >= 253) { log('stop rejected: too close to an obstacle', 'w'); return; }
    stops.push({ name: `S${stops.length + 1}`, x: d.x0, y: d.y0 });
    const [mx, my] = toMap(d.x0, d.y0); log(`route: stop S${stops.length} at (${f2(mx)}, ${f2(my)})`);
  } else if (d.tool === 'cylinder') {
    const hitI = userCyls.findIndex(c => hyp(d.x0 - c.x, d.y0 - c.y) <= c.r);
    if (hitI >= 0) { userCyls.splice(hitI, 1); log('sim: cylinder removed'); return; }
    const r = d.moved ? clamp(hyp(d.x1 - d.x0, d.y1 - d.y0), 0.08, 0.8) : 0.2;
    userCyls.push({ x: d.x0, y: d.y0, r, z1: 0, z2: 1.0, name: 'cylinder', user: true });
    if (collides(robot.x, robot.y, robot.yaw)) { userCyls.pop(); log('sim: not on top of the robot', 'w'); return; }
    log(`sim: cylinder added (r ${r.toFixed(2)} m), not in the saved map`);
  }
}
window.addEventListener('keydown', e => {
  if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys.add(k); e.preventDefault(); }
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
document.querySelectorAll('#dpad button').forEach(b => {
  const k = b.dataset.k;
  const on = e => { e.preventDefault(); keys.add(k); b.classList.add('down'); };
  const off = () => { keys.delete(k); b.classList.remove('down'); };
  b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
});

// overlay
function hideOverlay() { $('overlay').hidden = true; }
$('ovQuick').onclick = () => {
  sampleMap(); log('Loaded sample map: room.yaml (8 m × 6 m, LiDAR + camera layer)', 'g'); startNavigation();
  initParticles(START.x, START.y, START.yaw); log('Set Initial Pose: (0.00, 0.00, 0 deg)');
  log('Tip: click on the map to send a goal (drag to give a heading).', 'i');
};
$('ovMap').onclick = () => { startMapping(); };

// ---------------------------------------------------------------- i18n (UI labels; robot messages stay in English like the real panel)
const I18N = {
  en: {},
  tr: {
    back: 'Proje', subtitle: 'navigasyon yığını · tarayıcı simülatörü', help: 'Nasıl kullanılır',
    h_mapping: 'Haritalama', startMap: 'Haritalamayı başlat', explore: 'Otomatik keşif', saveMap: 'Haritayı kaydet', stopMap: 'Haritalamayı durdur',
    h_nav: 'Navigasyon', startNav: 'Navigasyonu başlat', sample: 'Örnek harita', initOrigin: 'Başlangıç konumu (0, 0, 0)', localize: 'Konum bul', cancel: 'Hedefi iptal', stopNav: 'Navigasyonu durdur',
    h_route: 'Rota', runRoute: 'Rotayı çalıştır (döngü)', clearRoute: 'Durakları sil', routeHint: 'Haritanın üstünden “Durak ekle”yi seçip haritaya tıkla.',
    h_world: 'Dünya ve arızalar', person: 'Simüle insan', fLidar: 'LiDAR kes (6 sn)', fNode: 'controller_server öldür', fKidnap: 'Robotu kaçır', clearObs: 'Engellerimi kaldır',
    h_sim: 'Simülasyon', speed: 'Hız',
    tGoal: '2D Hedef', tSelect: 'Seç', tCyl: 'Silindir ekle', v3d: '3D dünya', v2d: '2D harita', tPose: '2D Konum tahmini', tObs: 'Engel ekle', tStop: 'Durak ekle',
    ovTitle: 'KELO navigasyonu, tarayıcında', ovText: 'Ferrara Üniversitesi’nde KELO Robile robotu için yazdığım ROS 2 yığınının JavaScript modeli. Aynı oda, aynı robot ölçüleri, aynı hız limitleri, aynı durum mesajları.',
    ovQuick: 'Hızlı başla: örnek harita → sür', ovMap: 'Haritayı kendim çıkarayım',
    L_world: 'Dünya (gerçek)', L_map: 'Harita', L_cost: 'Maliyet haritası', L_scan: 'LiDAR', L_cam: 'Derinlik kamerası', L_parts: 'Parçacıklar', L_plan: 'Plan', L_zones: 'Güvenlik bölgeleri',
    'G_occupied': 'dolu', 'G_free': 'boş', 'G_camera layer': 'kamera katmanı', 'G_lethal / inflation': 'engel / şişirme', 'G_new obstacle': 'yeni engel', 'G_LiDAR': 'LiDAR', 'G_plan': 'plan', 'G_person': 'insan', 'G_robot (truth)': 'robot (gerçek)', 'G_robot (estimate)': 'robot (tahmin)',
    stoppedHint: 'Haritalamayı başlat ya da örnek harita ile navigasyona geç',
  },
};
const HELP = {
  en: `<h2>How to use the simulator</h2>
  <ol>
  <li><b>Quick way:</b> <i>Use sample map</i> → <i>Set Initial Pose (0, 0, 0)</i> → click anywhere on the map to send a goal. Drag while clicking to give the goal a heading.</li>
  <li><b>Full way:</b> <i>Start Mapping</i>, drive with <kbd>W</kbd><kbd>S</kbd> (forward/back), <kbd>A</kbd><kbd>D</kbd> (turn), <kbd>Q</kbd><kbd>E</kbd> (sideways, it is omnidirectional) or press <i>Auto-explore</i>. Then <i>Save Map</i> → <i>Stop Mapping</i> → <i>Start Navigation</i>.</li>
  <li><b>Localize</b> without giving a position: the particle filter spreads over the whole map and the robot turns in place until the LiDAR scan fits the walls.</li>
  <li><b>Add obstacle</b> (click, or drag for a size) puts boxes that are not in the saved map. The robot sees them with the LiDAR, marks them in the costmap and plans around them. Click a box again to remove it.</li>
  <li><b>Simulated person</b>: while the robot drives, a person appears 1.8 m ahead on its path (like <code>sim_person.py</code>). The robot waits for people instead of squeezing past them.</li>
  <li><b>Faults</b>: cut the LiDAR, kill a Nav2 node or pick the robot up and put it somewhere else. Watch the status line: the reasons are the same texts as <code>nav_logic.py</code> in the real stack.</li>
  <li><b>Route</b>: choose <i>Add stop</i>, click two or more stops, then <i>Run route</i>.</li>
  </ol>
  <p>Grey outline = where the robot really is. Blue = where the robot thinks it is (AMCL). Pink dots = particles. Red box = collision-monitor stop zone (it grows with speed), yellow dashed = slow-down zone. Purple = obstacles only the depth camera sees (the table top is above the LiDAR plane).</p>
  <p class="muted">This is a faithful model, not the ROS stack itself: the real one is a ~5 GB Docker image (ROS 2 Jazzy, Nav2, slam_toolbox) that runs on a Jetson Orin Nano. Room, footprint (0.85 × 0.53 m), speed limits (0.25 m/s), inflation (0.70 m), safety zones and status messages come from the repository.</p>`,
  tr: `<h2>Simülatör nasıl kullanılır</h2>
  <ol>
  <li><b>Hızlı yol:</b> <i>Örnek harita</i> → <i>Başlangıç konumu (0, 0, 0)</i> → haritada herhangi bir yere tıkla, robot oraya gider. Tıklarken sürüklersen hedefin yönünü de verirsin.</li>
  <li><b>Tam yol:</b> <i>Haritalamayı başlat</i>, <kbd>W</kbd><kbd>S</kbd> (ileri/geri), <kbd>A</kbd><kbd>D</kbd> (dönüş), <kbd>Q</kbd><kbd>E</kbd> (yana, robot her yöne gidebiliyor) ile sür ya da <i>Otomatik keşif</i>e bas. Sonra <i>Haritayı kaydet</i> → <i>Haritalamayı durdur</i> → <i>Navigasyonu başlat</i>.</li>
  <li><b>Konum bul</b>: konum vermeden parçacık filtresi tüm haritaya dağılır, robot LiDAR taraması duvarlara oturana kadar yerinde döner.</li>
  <li><b>Engel ekle</b> (tıkla ya da boyut için sürükle): kayıtlı haritada olmayan kutular koyar. Robot bunları LiDAR ile görür, maliyet haritasına işler ve etrafından dolaşır. Kaldırmak için kutuya tekrar tıkla.</li>
  <li><b>Simüle insan</b>: robot giderken yolunun 1,8 m önünde bir insan belirir (<code>sim_person.py</code> gibi). Robot insanların arasından sıkışarak geçmez, beklemesi gerekir.</li>
  <li><b>Arızalar</b>: LiDAR’ı kes, bir Nav2 düğümünü öldür ya da robotu kaldırıp başka yere koy. Durum satırını izle: gerekçeler gerçek yığındaki <code>nav_logic.py</code> metinlerinin aynısı (İngilizce).</li>
  <li><b>Rota</b>: <i>Durak ekle</i>yi seç, iki ya da daha fazla durak koy, sonra <i>Rotayı çalıştır</i>.</li>
  </ol>
  <p>Gri çerçeve = robotun gerçek yeri. Mavi = robotun kendini sandığı yer (AMCL). Pembe noktalar = parçacıklar. Kırmızı kutu = çarpışma monitörünün durdurma bölgesi (hızla büyür), sarı kesikli = yavaşlatma bölgesi. Mor = sadece derinlik kamerasının gördüğü engeller (masa üstü LiDAR düzleminin üstünde).</p>
  <p class="muted">Bu, ROS yığınının kendisi değil, ona sadık bir model: gerçeği Jetson Orin Nano’da çalışan ~5 GB’lık bir Docker imajı (ROS 2 Jazzy, Nav2, slam_toolbox). Oda, robot ölçüsü (0,85 × 0,53 m), hız limitleri (0,25 m/s), şişirme (0,70 m), güvenlik bölgeleri ve durum mesajları depodan alındı.</p>`,
};
let lang = localStorage.getItem('lang') || ((navigator.language || '').startsWith('tr') ? 'tr' : 'en');
const EN_TEXT = new Map();
function T(key) { return (I18N[lang] && I18N[lang][key]) || ({ stoppedHint: 'Start Mapping, or use the sample map to go straight to navigation' })[key] || key; }
function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const k = el.dataset.i18n;
    if (!EN_TEXT.has(el)) EN_TEXT.set(el, el.textContent);
    el.textContent = lang === 'en' ? EN_TEXT.get(el) : (I18N.tr[k] || EN_TEXT.get(el));
  });
  $('langBtn').textContent = lang === 'en' ? 'TR' : 'EN';
  $('helpBody').innerHTML = HELP[lang];
}
$('langBtn').onclick = () => { lang = lang === 'en' ? 'tr' : 'en'; localStorage.setItem('lang', lang); applyLang(); };
$('helpBtn').onclick = () => { $('help').hidden = false; };
$('helpClose').onclick = () => { $('help').hidden = true; };
$('help').onclick = e => { if (e.target.id === 'help') $('help').hidden = true; };

// ---------------------------------------------------------------- run
window.addEventListener('resize', resize);
resize(); applyLang();
log('KELO simulator ready. Room 8 m × 6 m (sim_world.yaml). Pick Quick start or Start Mapping.', 'i');
let lastFrame = performance.now(), acc = 0, simPaused = false, stepRequest = 0, rtf = 0;
function frame(now) {
  const speed = parseFloat($('speed').value);
  const realDt = Math.min(0.1, (now - lastFrame) / 1000); lastFrame = now;
  const t0 = simT;
  if (!simPaused) acc += realDt * speed; else acc = 0;
  if (stepRequest > 0) { acc += stepRequest; stepRequest = 0; }
  let n = 0;
  while (acc >= DT && n++ < 60) { tick(DT); acc -= DT; }
  if (realDt > 0) rtf = 0.9 * rtf + 0.1 * ((simT - t0) / realDt);
  draw(); updateUI();
  if (window.render3d) window.render3d();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
