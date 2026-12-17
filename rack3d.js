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

if (host && webglOk()) { Promise.resolve(document.fonts?.ready).then(()=>{try{init()}catch(e){console.warn("Vista 3D indisponível; esquema 2D mantido.",e);host.classList.remove("ready");fallback?.classList.remove("rack-hidden")}}) }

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
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 500);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = false;
  controls.minDistance = 3;
  controls.maxDistance = 230;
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
  const STC = { compatible: ['#12675e', '#ffffff'], demo: ['#8d510c', '#ffffff'], bad: ['#a12739', '#ffffff'], none: ['#475569', '#ffffff'] };
  function label(text, sub, st, isMax, sub2) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 200;
    const g = c.getContext('2d'); const [bg, fg] = STC[st] || STC.none;
    g.fillStyle = bg; roundRect(g, 4, 4, 504, 192, 26); g.fill();
    if (isMax) { g.strokeStyle = '#ffffff'; g.lineWidth = 8; roundRect(g, 10, 10, 492, 180, 22); g.stroke(); }
    g.fillStyle = fg; g.font = '700 56px Montserrat, sans-serif'; g.fillText(text, 28, 76, 460);
    g.font = '700 33px Montserrat, sans-serif'; const lines = [sub, sub2].filter(Boolean); lines.forEach((t, n) => g.fillText(t, 28, 126 + n * 44, 460));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: t, depthTest: true }); mat.userData.own = true;
    const s = new THREE.Sprite(mat); s.scale.set(2.3, .9, 1); return s;
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  let firstFrame = true;
  function build(data) {
    disposeGroup(rackGroup);
    const rows = (data.rows || []).slice().sort((a, b) => a.h - b.h);
    if (!rows.length) { render(); return; }
    const BAYS = 1, upW = .09, upD = .07, depth = 1.1, beamH = .10, beamD = .05;
    const maxPositions=Math.max(1,...rows.map(r=>r.positions||2));
    const maxWidth=Math.max(1,...rows.flatMap(r=>(r.loads||[]).map(p=>(p.width||1000)/1000)));
    const bayW=Math.max(2.4,maxPositions*(maxWidth+.2)); // esquema, não dimensão de projeto
    const total = BAYS * bayW + (BAYS + 1) * upW;
    const levels = rows.map(r => r.h / 1000);
    const top = levels[levels.length - 1];
    const topLoad=Math.max(1,...rows.flatMap(r=>(r.loads||[]).map(p=>(p.height||1000)/1000)));
    const H = Math.max(2.4, top + topLoad + .15);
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
      const baseY = Math.max(0, yb);
      for (let k = 0; k < BAYS; k++) {
        const xl = x0 + upW + k * (bayW + upW);
        if (yb > 0) for (const z of [zF - beamD / 2, zB + beamD / 2]) {
          rackGroup.add(box(bayW, beamH, beamD, M.beam, xl + bayW / 2, yb - beamH / 2, z));
        }
      }
      // Desenha somente a distribuição calculada ou as alternativas explícitas.
      for(const p of r.loads||[]){
        const count=r.positions||maxPositions, x=x0+upW+(p.slot-.5)*bayW/count;
        const w=p.width/1000,d=p.depth/1000,h=p.height/1000;
        if(![w,d,h].every(v=>Number.isFinite(v)&&v>0))continue;
        const base=Math.min(.14,h*.2);
        rackGroup.add(box(w,base,d,M.wood,x,baseY+base/2,0));
        if(h>base)rackGroup.add(box(w,h-base,d,M.box,x,baseY+base+(h-base)/2,0));
        const tag=label(p.name,p.weight,p.demo?'demo':'compatible',false,'');
        tag.scale.set(Math.min(1.25,w),.43,1);tag.position.set(x,baseY+Math.max(.23,h*.48),d/2+.06);rackGroup.add(tag);
      }
      const s = label(`${r.name || ('N'+r.idx)} · ${(r.h / 1000).toFixed(3).replace('.', ',')} m`, r.label || '', r.st, false, '');
      s.position.set(x0 + bayW + 1.06, Math.max(.24,baseY + .29), zF + .35);
      rackGroup.add(s);
    });

    // Enquadramento da câmera
    const cx = 0, cy = H / 2;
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
  if (typeof ResizeObserver === 'function') new ResizeObserver(resize).observe(host);
  else window.addEventListener('resize',resize);

  // Celular: o toque rola a página; o giro só liga ao tocar em "Girar 3D"
  const coarse = window.matchMedia && matchMedia('(pointer:coarse)').matches;
  if (coarse) {
    controls.enabled = false; renderer.domElement.style.touchAction = 'auto';
    const t = document.createElement('button'); t.type = 'button'; t.className = 'btn secondary rack-3d-reset'; t.style.right = 'auto'; t.style.left = '10px'; t.textContent = 'Girar 3D';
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
