// Visualização 3D do porta-pallet (three.js local em vendor/three).
// Recebe os níveis já avaliados pelo cálculo (window.rackRenderResult) e só desenha:
// o 3D nunca calcula nada por conta própria, então não pode divergir da tabela.
import * as THREE from './vendor/three/three.module.min.js';
import { OrbitControls } from './vendor/three/OrbitControls.js';

const host = document.getElementById('rack3d');
const fallback = document.getElementById('rackVisualWrap');

function webglOk() {
  try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); }
  catch (e) { return false; }
}

if (host && webglOk()) init();

function init() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = false;
  controls.minDistance = 3;
  controls.maxDistance = 45;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.addEventListener('change', render);

  // Luzes de galpão
  scene.add(new THREE.HemisphereLight(0xf2f6ff, 0x4a4036, 0.9));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-8, 16, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -12; sun.shadow.camera.right = 12;
  sun.shadow.camera.top = 16; sun.shadow.camera.bottom = -4;
  sun.shadow.bias = -0.0004;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xcfe0ff, 0.45);
  fill.position.set(10, 6, -6);
  scene.add(fill);

  // ---------- Texturas procedurais ----------
  function canvasTex(w, h, draw, repeatX = 1, repeatY = 1) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    t.anisotropy = 4;
    return t;
  }
  const concreteTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#9a9c9e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { const v = 120 + Math.random() * 60 | 0; g.fillStyle = `rgba(${v},${v},${v},.18)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    g.strokeStyle = 'rgba(60,60,60,.35)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h);
  }, 8, 8);
  const woodTex = canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#b98a55'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(${90 + Math.random() * 40 | 0},${60 + Math.random() * 25 | 0},30,.25)`; g.lineWidth = 1 + Math.random() * 2; g.beginPath(); const y = Math.random() * h; g.moveTo(0, y); g.bezierCurveTo(w * .3, y + 4 * Math.random(), w * .6, y - 4 * Math.random(), w, y + 2); g.stroke(); }
  });
  const cardboardTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#c49a64'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(110,75,35,${Math.random() * .08})`; g.fillRect(Math.random() * w, Math.random() * h, 3, 1); }
    g.fillStyle = 'rgba(150,110,60,.55)'; g.fillRect(w * .44, 0, w * .12, h); // fita
  });
  // Montante perfurado (furos tipo gota/retangulares em passo de ~50 mm)
  const uprightTex = canvasTex(64, 256, (g, w, h) => {
    g.fillStyle = '#1d4f9c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0b1f40';
    for (let y = 6; y < h; y += 16) { g.fillRect(w * .22, y, w * .13, 8); g.fillRect(w * .65, y, w * .13, 8); }
    g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, 0, w * .08, h);
  });

  const M = {
    floor: new THREE.MeshStandardMaterial({ map: concreteTex, roughness: .95, metalness: 0 }),
    upright: new THREE.MeshStandardMaterial({ map: uprightTex, roughness: .45, metalness: .45 }),
    uprightSide: new THREE.MeshStandardMaterial({ color: 0x1d4f9c, roughness: .45, metalness: .45 }),
    brace: new THREE.MeshStandardMaterial({ color: 0x2a5fb0, roughness: .5, metalness: .4 }),
    beam: new THREE.MeshStandardMaterial({ color: 0xf26b1d, roughness: .4, metalness: .35 }),
    plate: new THREE.MeshStandardMaterial({ color: 0x5b6470, roughness: .6, metalness: .5 }),
    wood: new THREE.MeshStandardMaterial({ map: woodTex, roughness: .85 }),
    box: new THREE.MeshStandardMaterial({ map: cardboardTex, roughness: .9 }),
    wrap: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .14, roughness: .15, transmission: 0, clearcoat: .6 }),
    ghostBad: new THREE.MeshStandardMaterial({ color: 0xdc2626, transparent: true, opacity: .28, depthWrite: false }),
    ghostOut: new THREE.MeshStandardMaterial({ color: 0x64748b, transparent: true, opacity: .16, depthWrite: false }),
    edgeBad: new THREE.LineBasicMaterial({ color: 0xdc2626 }),
    edgeOut: new THREE.LineDashedMaterial({ color: 0x94a3b8, dashSize: .12, gapSize: .08 }),
  };

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), M.floor);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  scene.add(floor);
  // Faixa amarela de corredor
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(14, .1), new THREE.MeshStandardMaterial({ color: 0xf5c400, roughness: .7 }));
  stripe.rotation.x = -Math.PI / 2; stripe.position.set(0, .002, 1.25); scene.add(stripe);

  const rackGroup = new THREE.Group();
  scene.add(rackGroup);

  function box(w, h, d, mat, x, y, z, shadow = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true;
    return m;
  }
  function disposeGroup(g) {
    g.traverse(o => { if (o.geometry) o.geometry.dispose(); const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []); for (const m of ms) if (m.userData && m.userData.own) { if (m.map) m.map.dispose(); m.dispose(); } });
    g.clear();
  }

  // Etiqueta de nível (placa na longarina)
  const STC = { ok: ['#16a34a', '#ffffff'], warn: ['#d97706', '#ffffff'], bad: ['#dc2626', '#ffffff'], out: ['#475569', '#e2e8f0'], none: ['#334155', '#e2e8f0'] };
  function label(text, sub, st, isMax, sub2) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 200;
    const g = c.getContext('2d'); const [bg, fg] = STC[st] || STC.none;
    g.fillStyle = bg; roundRect(g, 4, 4, 504, 192, 26); g.fill();
    if (isMax) { g.strokeStyle = '#ffffff'; g.lineWidth = 8; roundRect(g, 10, 10, 492, 180, 22); g.stroke(); }
    g.fillStyle = fg; g.font = '800 62px Inter, system-ui, sans-serif'; g.fillText(text, 28, 76);
    g.font = '600 36px Inter, system-ui, sans-serif'; const lines = [sub, sub2].filter(Boolean); lines.forEach((t, n) => g.fillText(t, 28, 126 + n * 44, 460));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: t, depthTest: true }); mat.userData.own = true;
    const s = new THREE.Sprite(mat); s.scale.set(2.3, .9, 1); return s;
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  // Pallet PBR 1,00 x 1,20 m (frente de 1,00 m), com carga em caixas
  function pallet(x, y, z, loadH, seed = 0) {
    const g = new THREE.Group();
    const W = 1.0, D = 1.2, deck = .022, block = .1;
    for (let i = 0; i < 7; i++) g.add(box(W, deck, .1, M.wood, 0, block + deck * 1.5 + deck / 2, -D / 2 + .05 + i * (D - .1) / 6));
    for (const zz of [-D / 2 + .05, 0, D / 2 - .05]) g.add(box(W, deck, .1, M.wood, 0, block + deck * 1.5 - deck / 2, zz));
    for (const xx of [-W / 2 + .05, 0, W / 2 - .05]) for (const zz of [-D / 2 + .05, 0, D / 2 - .05]) g.add(box(.1, block, .1, M.wood, xx, deck + block / 2, zz));
    for (const xx of [-W / 2 + .05, 0, W / 2 - .05]) g.add(box(.1, deck, D, M.wood, xx, deck / 2, 0));
    const baseH = block + deck * 3;
    if (loadH > .05) {
      const rows = Math.max(1, Math.round(loadH / .3)); const bh = loadH / rows;
      for (let r = 0; r < rows; r++) for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) {
        const b = box(W / 2 - .01, bh - .01, D / 3 - .01, M.box, -W / 4 + i * W / 2, baseH + bh * r + bh / 2, -D / 3 + j * D / 3);
        b.rotation.y = (((r * 7 + i * 3 + j * 5 + seed) % 11) / 11 - .5) * .02; g.add(b);
      }
      const wrap = new THREE.Mesh(new THREE.BoxGeometry(W + .01, loadH + .02, D + .01), M.wrap);
      wrap.position.set(0, baseH + loadH / 2, 0); g.add(wrap);
    }
    g.position.set(x, y, z);
    return g;
  }
  function ghost(x, y, z, h, st) {
    const g = new THREE.Group();
    const geo = new THREE.BoxGeometry(1.0, h, 1.2);
    const m = new THREE.Mesh(geo, st === 'out' ? M.ghostOut : M.ghostBad); m.position.y = h / 2; g.add(m);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), st === 'out' ? M.edgeOut : M.edgeBad);
    e.position.y = h / 2; if (st === 'out') e.computeLineDistances(); g.add(e);
    if (st === 'bad') { // X vermelho na face frontal
      const pts = [new THREE.Vector3(-.45, .05, .61), new THREE.Vector3(.45, h - .05, .61), new THREE.Vector3(.45, .05, .61), new THREE.Vector3(-.45, h - .05, .61)];
      g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), M.edgeBad));
    }
    g.position.set(x, y, z); return g;
  }

  let firstFrame = true;
  function build(data) {
    disposeGroup(rackGroup);
    const rows = (data.rows || []).slice().sort((a, b) => a.h - b.h);
    if (!rows.length) { render(); return; }
    const P = Math.max(1, Math.min(4, data.pallets | 0 || 1));
    const BAYS = 3, gap = .1, upW = .09, upD = .07, depth = 1.1, beamH = .11, beamD = .05;
    const bayW = P * 1.0 + (P + 1) * gap; // vão livre entre montantes
    const total = BAYS * bayW + (BAYS + 1) * upW;
    const levels = rows.map(r => r.h / 1000);
    const top = levels[levels.length - 1];
    const H = Math.max(2.4, top + 1.6);
    const x0 = -total / 2;
    const zF = depth / 2, zB = -depth / 2;

    // Montantes + contraventamento das cabeceiras
    for (let k = 0; k <= BAYS; k++) {
      const x = x0 + upW / 2 + k * (bayW + upW);
      for (const z of [zF, zB]) {
        const mats = [M.uprightSide, M.uprightSide, M.uprightSide, M.uprightSide, M.upright, M.upright];
        const u = new THREE.Mesh(new THREE.BoxGeometry(upW, H, upD), mats);
        u.material.forEach(m => { if (m.map) m.map.repeat.set(1, H / .8); });
        u.position.set(x, H / 2, z); u.castShadow = true; u.receiveShadow = true; rackGroup.add(u);
        rackGroup.add(box(.16, .012, .14, M.plate, x, .006, z));
      }
      // diagonais em zigue-zague
      const step = 1.1; let y = .15, up = true;
      rackGroup.add(box(.03, .03, depth - upD, M.brace, x, .15, 0));
      while (y + step < H - .1) {
        const y2 = y + step; const len = Math.hypot(step, depth - upD);
        const d = box(.03, len, .03, M.brace, x, (y + y2) / 2, 0);
        d.rotation.x = (up ? 1 : -1) * Math.atan2(depth - upD, step); rackGroup.add(d);
        rackGroup.add(box(.03, .03, depth - upD, M.brace, x, y2, 0));
        y = y2; up = !up;
      }
    }

    // Longarinas, pallets e etiquetas por nível
    rows.forEach((r, i) => {
      const yb = r.h / 1000;
      const next = i + 1 < rows.length ? rows[i + 1].h / 1000 - beamH : H - .25;
      const baseY = yb > 0 ? yb : 0;
      const loadH = Math.max(.2, Math.min(1.2, next - baseY - .16 - .15));
      for (let k = 0; k < BAYS; k++) {
        const xl = x0 + upW + k * (bayW + upW);
        if (yb > 0) for (const z of [zF - beamD / 2, zB + beamD / 2]) {
          rackGroup.add(box(bayW, beamH, beamD, M.beam, xl + bayW / 2, yb - beamH / 2, z));
        }
        for (let p = 0; p < P; p++) {
          const px = xl + gap + .5 + p * (1.0 + gap);
          if (r.st === 'ok' || r.st === 'warn') rackGroup.add(pallet(px, baseY, 0, loadH, i * 13 + k * 5 + p));
          else if (r.st === 'bad' || r.st === 'out') rackGroup.add(ghost(px, baseY, 0, loadH + .16, r.st));
          else rackGroup.add(pallet(px, baseY, 0, 0));
        }
      }
      const s = label(`N${r.idx} · ${(r.h / 1000).toFixed(2).replace('.', ',')} m`, (r.st === 'none' || r.st === 'out' ? '' : r.label + (r.idx === data.maxOk ? ' · MÁX' : '')), r.st, r.idx === data.maxOk, r.maxTxt || (r.st === 'out' ? 'Fora de alcance' : ''));
      s.position.set(x0 - 1.35, baseY + .45, zF + .1);
      rackGroup.add(s);
    });

    // Enquadramento da câmera
    const cx = -.5, cy = H / 2;
    controls.target.set(cx, cy, 0);
    if (firstFrame) {
      // distância para caber a altura (vertical) e a largura + etiquetas (horizontal) no quadro
      const vfov = camera.fov * Math.PI / 180;
      const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
      const fitH = (H * .62) / Math.tan(vfov / 2);
      const fitW = ((total + 3) * .62) / Math.tan(hfov / 2);
      const dist = Math.max(fitH, fitW, 4);
      const dir = new THREE.Vector3(.42, .12, 1).normalize();
      camera.position.set(cx + dir.x * dist, cy + dir.y * dist, dir.z * dist);
      firstFrame = false;
    }
    controls.update();
    render();
  }

  function resize() {
    const w = host.clientWidth || 600, h = host.clientHeight || 440;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    camera.aspect = w / h; camera.updateProjectionMatrix(); render();
  }
  function render() { renderer.render(scene, camera); }
  new ResizeObserver(resize).observe(host);

  // Celular: o toque rola a página; o giro só liga ao tocar em "Girar 3D"
  const coarse = window.matchMedia && matchMedia('(pointer:coarse)').matches;
  if (coarse) {
    controls.enabled = false; renderer.domElement.style.touchAction = 'auto';
    const t = document.createElement('button'); t.type = 'button'; t.className = 'btn rack-3d-reset'; t.style.right = 'auto'; t.style.left = '10px'; t.textContent = 'Girar 3D';
    t.onclick = () => { controls.enabled = !controls.enabled; renderer.domElement.style.touchAction = controls.enabled ? 'none' : 'auto'; t.textContent = controls.enabled ? 'Parar giro' : 'Girar 3D'; };
    host.appendChild(t);
  }
  let pending = null;
  function schedule(d) { const first = !pending; pending = d; if (first) requestAnimationFrame(() => { const x = pending; pending = null; build(x); }); }
  window.rack3dView = {
    update: schedule,
    resetView() { firstFrame = true; if (window.__rackLast) build(window.__rackLast); }
  };
  host.classList.add('ready');
  if (fallback) fallback.classList.add('rack-hidden');
  resize();
  if (window.__rackLast) build(window.__rackLast);
}
