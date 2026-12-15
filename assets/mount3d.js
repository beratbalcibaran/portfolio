// Interactive STL viewer for the LiDAR mount; re-attaches when the project cards are re-rendered.
import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

let geometry = null, loading = null, current = null;
function loadGeo(src) {
  if (geometry) return Promise.resolve(geometry);
  if (!loading) loading = new Promise((res, rej) => new STLLoader().load(src, g => { g.computeVertexNormals(); g.center(); g.rotateX(-Math.PI / 2); g.computeBoundingSphere(); geometry = g; res(g); }, undefined, rej));
  return loading;
}

function attach() {
  const host = document.getElementById('mountView');
  if (!host || host.dataset.ready) return;
  host.dataset.ready = '1';
  if (current) current.stop();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 5000);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x0b1220, 1.0));
  const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(1, 1.4, 1); scene.add(key);
  const rim = new THREE.DirectionalLight(0x5ad1f5, 1.0); rim.position.set(-1.2, 0.4, -1); scene.add(rim);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.autoRotate = true; controls.autoRotateSpeed = 2.0; controls.enableZoom = false;
  let alive = true, visible = true;
  const io = new IntersectionObserver(e => { visible = e[0].isIntersecting; }); io.observe(host);
  const size = () => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  loadGeo(host.dataset.src).then(g => {
    if (!alive) return;
    scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.5, metalness: 0.05 })));
    const r = g.boundingSphere.radius;
    camera.position.set(r * 1.9, r * 1.2, r * 2.2); camera.near = r / 100; camera.far = r * 50; camera.updateProjectionMatrix();
    controls.update();
    host.querySelector('.loading')?.remove(); host.appendChild(renderer.domElement); size();
  }).catch(() => { const l = host.querySelector('.loading'); if (l) l.textContent = '3D model not available'; });
  addEventListener('resize', size);
  renderer.domElement.addEventListener('pointerdown', () => { controls.autoRotate = false; });
  (function loop() { if (!alive) return; requestAnimationFrame(loop); if (!visible) return; controls.update(); renderer.render(scene, camera); })();
  current = { stop() { alive = false; io.disconnect(); renderer.dispose(); removeEventListener('resize', size); } };
}
document.addEventListener('mountready', attach);
attach();
