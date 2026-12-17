// Visualização 3D do porta-pallet (three.js local em vendor/three), com materiais PBR.
// Recebe os níveis já avaliados pelo cálculo (window.rackRenderResult) e só desenha:
// o 3D nunca calcula nada por conta própria, então não pode divergir da tabela.
import * as THREE from './vendor/three/three.module.min.js';
import { OrbitControls } from './vendor/three/OrbitControls.js';
import { RoomEnvironment } from './vendor/three/RoomEnvironment.js';
import { RoundedBoxGeometry } from './vendor/three/RoundedBoxGeometry.js';
import { mergeGeometries } from './vendor/three/BufferGeometryUtils.js';

const host = document.getElementById('rack3d');
const fallback = document.getElementById('rackVisualWrap');

function webglOk() {
  try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); }
  catch (e) { return false; }
}

if (host && webglOk()) init();

// Gerador pseudoaleatório determinístico (a cena não "treme" a cada redesenho)
function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function init() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  // Iluminação baseada em imagem (IBL): reflexos e luz ambiente fisicamente coerentes
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = false;
  controls.minDistance = 1.2;
  controls.maxDistance = 45;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.addEventListener('change', render);

  // Luz principal (luminárias do galpão) + preenchimento
  scene.add(new THREE.HemisphereLight(0xf4f7ff, 0x5a5046, 0.35));
  const sun = new THREE.DirectionalLight(0xfff6e8, 2.1);
  sun.position.set(-8, 16, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -12; sun.shadow.camera.right = 12;
  sun.shadow.camera.top = 16; sun.shadow.camera.bottom = -4;
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xcfe0ff, 0.5);
  fill.position.set(10, 6, -6);
  scene.add(fill);

  // ---------- Texturas procedurais PBR (cor, relevo e rugosidade) ----------
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  function makeCanvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
  function tex(canvas, srgb, rx = 1, ry = 1) {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = Math.min(8, maxAniso);
    return t;
  }
  // Mapa de normais a partir de um mapa de altura (diferenças finitas)
  function normalFromHeight(hc, strength = 2) {
    const w = hc.width, h = hc.height, src = hc.getContext('2d').getImageData(0, 0, w, h).data;
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    const g = out.getContext('2d'), img = g.createImageData(w, h), d = img.data;
    const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (H(x - 1, y) - H(x + 1, y)) * strength, dy = (H(x, y - 1) - H(x, y + 1)) * strength;
      const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
      d[i] = (dx / l * .5 + .5) * 255; d[i + 1] = (dy / l * .5 + .5) * 255; d[i + 2] = (1 / l * .5 + .5) * 255; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0); return out;
  }
  // Madeira de pinus: veios longitudinais, nós e variação de tom
  function woodSet(base, seed) {
    const R = rng(seed);
    const W = 512, Hh = 128;
    const height = makeCanvas(W, Hh, (g, w, h) => {
      g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) { const y = R() * h, a = .05 + R() * .18; g.strokeStyle = `rgba(${R() < .5 ? 40 : 200},${R() < .5 ? 40 : 200},${R() < .5 ? 40 : 200},${a})`; g.lineWidth = .6 + R() * 2.2; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x / (40 + R() * 60) + i) * (1 + R() * 3)); g.stroke(); }
      for (let k = 0; k < 2; k++) { const kx = R() * w, ky = R() * h; for (let r = 10; r > 1; r -= 2) { g.strokeStyle = `rgba(30,30,30,${.12})`; g.beginPath(); g.ellipse(kx, ky, r * 2.2, r, 0, 0, Math.PI * 2); g.stroke(); } }
      for (let i = 0; i < 1800; i++) { g.fillStyle = `rgba(0,0,0,${R() * .06})`; g.fillRect(R() * w, R() * h, 2 + R() * 6, 1); }
    });
    const color = makeCanvas(W, Hh, (g, w, h) => {
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'multiply'; g.globalAlpha = .55; g.drawImage(height, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(90,55,25,${R() * .05})`; g.fillRect(0, R() * h, w, 1 + R() * 2); }
    });
    const rough = makeCanvas(W, Hh, (g, w, h) => { g.fillStyle = '#d6d6d6'; g.fillRect(0, 0, w, h); g.globalAlpha = .35; g.drawImage(height, 0, 0); g.globalAlpha = 1; });
    return new THREE.MeshStandardMaterial({ map: tex(color, true), normalMap: tex(normalFromHeight(height, 3), false), normalScale: new THREE.Vector2(.6, .6), roughnessMap: tex(rough, false), roughness: 1, metalness: 0, envMapIntensity: .6 });
  }
  // Caixa industrial de papelão ondulado (kraft, parede dupla), sobre o pallet
  // Faces: [+x lateral, -x lateral, topo, fundo, frente, trás]
  function kraftSet() {
    const R = rng(77);
    function heightCanvas(w, h, vertical) {
      return makeCanvas(w, h, (g, W, H) => {
        g.fillStyle = '#808080'; g.fillRect(0, 0, W, H);
        // ondas do miolo aparecendo levemente pela capa
        for (let k = 0; k < (vertical ? W : H); k += 7) { g.fillStyle = 'rgba(255,255,255,.07)'; vertical ? g.fillRect(k, 0, 3, H) : g.fillRect(0, k, W, 3); }
        for (let i = 0; i < 2200; i++) { g.fillStyle = `rgba(0,0,0,${R() * .07})`; g.fillRect(R() * W, R() * H, 1 + R() * 5, 1 + R() * 2); }
      });
    }
    function kraftBase(g, W, H) {
      g.fillStyle = '#b98a57'; g.fillRect(0, 0, W, H);
      const grd = g.createLinearGradient(0, 0, W, H); grd.addColorStop(0, 'rgba(255,228,185,.10)'); grd.addColorStop(1, 'rgba(70,42,15,.14)'); g.fillStyle = grd; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 3500; i++) { g.fillStyle = `rgba(95,60,25,${R() * .07})`; g.fillRect(R() * W, R() * H, 2 + R() * 5, 1); }
    }
    function mat(colorCanvas, hc, rough) {
      return new THREE.MeshStandardMaterial({ map: tex(colorCanvas, true), normalMap: tex(normalFromHeight(hc, 2), false), normalScale: new THREE.Vector2(.45, .45), roughness: rough, metalness: 0, envMapIntensity: .5 });
    }
    // Frente: etiqueta de endereço/código de barras e tabela "Brutto / Tara"
    const fh = heightCanvas(1024, 512, true);
    const front = makeCanvas(1024, 512, (g, W, H) => {
      kraftBase(g, W, H);
          // vinco/aba inferior e superior
      g.fillStyle = 'rgba(60,35,12,.25)'; g.fillRect(0, 10, W, 3); g.fillRect(0, H - 14, W, 3);
      // etiqueta branca com código
      g.fillStyle = '#f6f4ee'; g.fillRect(70, 150, 300, 150); g.strokeStyle = 'rgba(0,0,0,.25)'; g.strokeRect(70, 150, 300, 150);
      g.fillStyle = '#151515'; g.font = 'bold 30px monospace'; g.fillText('04C.103.170', 90, 192);
      for (let x = 90; x < 350; x += 3 + (R() * 3 | 0)) g.fillRect(x, 208, 1 + (R() * 3 | 0), 62);
      g.font = '18px monospace'; g.fillText('02M-J-01-1-A', 90, 292);
      // tabela impressa em preto: Brutto max. / Tara
      g.strokeStyle = '#1d1a17'; g.lineWidth = 4; g.strokeRect(700, 110, 250, 260);
      g.lineWidth = 2; for (const y of [175, 240, 305]) { g.beginPath(); g.moveTo(700, y); g.lineTo(950, y); g.stroke(); }
      g.fillStyle = '#1d1a17'; g.textAlign = 'center'; g.font = 'bold 24px sans-serif';
      g.fillText('Brutto', 825, 140); g.font = 'bold 22px sans-serif'; g.fillText('max. 335 kg', 825, 165);
      g.font = 'bold 22px sans-serif'; g.fillText('Tara 25 kg', 825, 215); g.fillText('Pallet + caixa', 825, 280);
      g.font = 'bold 34px sans-serif'; g.fillText('↑ ↑', 825, 350); g.textAlign = 'left';
      // símbolo de reciclagem/manuseio
      g.strokeStyle = '#1d1a17'; g.lineWidth = 3; g.beginPath(); g.arc(520, 240, 34, 0, Math.PI * 2); g.stroke();
      g.font = 'bold 20px sans-serif'; g.fillStyle = '#1d1a17'; g.fillText('KRAFT', 490, 247);
    });
    // Laterais: alça vazada e indicação de lado
    const sh = heightCanvas(512, 512, true);
    const side = makeCanvas(512, 512, (g, W, H) => {
      kraftBase(g, W, H);
      g.fillStyle = 'rgba(60,35,12,.25)'; g.fillRect(0, 10, W, 3); g.fillRect(0, H - 14, W, 3);
      g.fillStyle = '#2a1d10'; roundRect(g, W / 2 - 70, 70, 140, 34, 17); g.fill();
      g.fillStyle = '#1d1a17'; g.font = 'bold 42px sans-serif'; g.textAlign = 'center'; g.fillText('↑ ↑', W / 2, 300); g.textAlign = 'left';
    });
    // Tampa: abas fechadas com junta central e fita
    const th = heightCanvas(1024, 512, false);
    const top = makeCanvas(1024, 512, (g, W, H) => {
      kraftBase(g, W, H);
      g.fillStyle = 'rgba(40,22,8,.45)'; g.fillRect(0, H / 2 - 2, W, 4);                 // junta das abas
      g.fillStyle = 'rgba(208,178,128,.9)'; g.fillRect(0, H / 2 - 34, W, 68);             // fita
      g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(0, H / 2 - 34, W, 6);
      g.fillStyle = 'rgba(60,35,12,.22)'; g.fillRect(W * .22, 0, 3, H); g.fillRect(W * .78, 0, 3, H); // vincos das abas
    });
    const plainC = makeCanvas(256, 256, kraftBase);
    const mFront = mat(front, fh, .92), mSide = mat(side, sh, .94), mTop = mat(top, th, .9);
    const mPlain = new THREE.MeshStandardMaterial({ map: tex(plainC, true), roughness: .95, metalness: 0, envMapIntensity: .5 });
    return [mSide, mSide, mTop, mPlain, mFront, mFront];
  }
  // Concreto polido do piso
  function concreteSet() {
    const R = rng(5), W = 512;
    const height = makeCanvas(W, W, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let i = 0; i < 14000; i++) { const v = R() * 255 | 0; g.fillStyle = `rgba(${v},${v},${v},.10)`; g.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 3); } g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h); });
    const color = makeCanvas(W, W, (g, w, h) => { g.fillStyle = '#a3a5a6'; g.fillRect(0, 0, w, h); g.globalAlpha = .45; g.drawImage(height, 0, 0); g.globalAlpha = 1; for (let i = 0; i < 20; i++) { g.fillStyle = `rgba(60,55,50,${R() * .05})`; g.beginPath(); g.ellipse(R() * w, R() * h, 20 + R() * 80, 10 + R() * 40, R() * 3, 0, Math.PI * 2); g.fill(); } });
    const rough = makeCanvas(W, W, (g, w, h) => { g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(255,255,255,${R() * .12})`; g.beginPath(); g.ellipse(R() * w, R() * h, 30 + R() * 90, 15 + R() * 50, R() * 3, 0, Math.PI * 2); g.fill(); } });
    return new THREE.MeshStandardMaterial({ map: tex(color, true, 10, 10), normalMap: tex(normalFromHeight(height, 1.2), false, 10, 10), normalScale: new THREE.Vector2(.4, .4), roughnessMap: tex(rough, false, 10, 10), roughness: 1, metalness: 0 });
  }
  // Montante perfurado em aço com pintura eletrostática
  function uprightSet(face) {
    const height = makeCanvas(64, 256, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#000'; if (face) for (let y = 6; y < h; y += 16) { g.fillRect(w * .22, y, w * .13, 8); g.fillRect(w * .65, y, w * .13, 8); } g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, 0, w * .06, h); g.fillRect(w * .94, 0, w * .06, h); });
    const color = makeCanvas(64, 256, (g, w, h) => { g.fillStyle = '#1d4f9c'; g.fillRect(0, 0, w, h); g.fillStyle = '#071426'; if (face) for (let y = 6; y < h; y += 16) { g.fillRect(w * .22, y, w * .13, 8); g.fillRect(w * .65, y, w * .13, 8); } });
    return new THREE.MeshPhysicalMaterial({ map: tex(color, true), normalMap: tex(normalFromHeight(height, 4), false), roughness: .42, metalness: .15, clearcoat: .35, clearcoatRoughness: .4 });
  }

  const woods = [woodSet('#c9a171', 11), woodSet('#bf935f', 23), woodSet('#d3ad7f', 37)];
  const woodDark = woodSet('#a8794a', 51);
  const M = {
    floor: concreteSet(),
    upright: uprightSet(true),
    uprightSide: uprightSet(false),
    brace: new THREE.MeshPhysicalMaterial({ color: 0x2a5fb0, roughness: .45, metalness: .15, clearcoat: .3 }),
    beam: new THREE.MeshPhysicalMaterial({ color: 0xf2661a, roughness: .38, metalness: .12, clearcoat: .45, clearcoatRoughness: .3 }),
    plate: new THREE.MeshStandardMaterial({ color: 0x6b7480, roughness: .55, metalness: .7 }),
    box: kraftSet(),
    ghostBad: new THREE.MeshStandardMaterial({ color: 0xdc2626, transparent: true, opacity: .28, depthWrite: false }),
    ghostOut: new THREE.MeshStandardMaterial({ color: 0x64748b, transparent: true, opacity: .16, depthWrite: false }),
    edgeBad: new THREE.LineBasicMaterial({ color: 0xdc2626 }),
    edgeOut: new THREE.LineDashedMaterial({ color: 0x94a3b8, dashSize: .12, gapSize: .08 }),
  };

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), M.floor);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  scene.add(floor);
  // Faixa amarela de demarcação do corredor
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(14, .1), new THREE.MeshStandardMaterial({ color: 0xf5c400, roughness: .55 }));
  stripe.rotation.x = -Math.PI / 2; stripe.position.set(0, .002, 1.25); stripe.receiveShadow = true; scene.add(stripe);

  const rackGroup = new THREE.Group();
  scene.add(rackGroup);

  function box(w, h, d, mat, x, y, z, shadow = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true;
    return m;
  }
  function disposeGroup(g) {
    g.traverse(o => {
      if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
      const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const m of ms) if (m.userData && m.userData.own) { if (m.map) m.map.dispose(); m.dispose(); }
    });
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
    const mat = new THREE.SpriteMaterial({ map: t, depthTest: true, toneMapped: false }); mat.userData.own = true;
    const s = new THREE.Sprite(mat); s.scale.set(2.3, .9, 1); return s;
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  // ---------- Pallet + caixa industrial (medidas aproximadas informadas pela operação) ----------
  // Pallet 1475 × 1120 × 120 mm: 3 tábuas inferiores, 9 blocos 120 × 80 × 120 mm e 7 tábuas de tampo.
  // Caixa de papelão kraft 1475 × 1120 × 710 mm (parede 25 mm) → conjunto com 830 mm de altura.
  const PW = 1.475, PD = 1.12, DECK = .02, BLOCK = .08, BOARD_W = .12, TOP_W = .13;
  const PALLET_H = DECK + BLOCK + DECK;
  const BOX_H = .71;
  function piece(w, h, d, x, y, z, rot = 0) {
    const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(.005, h / 3, w / 3, d / 3));
    if (rot) g.rotateY(rot);
    g.translate(x, y, z); return g;
  }
  let palletParts = null;
  function palletTemplate() {
    if (palletParts) return palletParts;
    const R = rng(2024);
    const byTone = [[], [], []], dark = [];
    const zs = [-PD / 2 + BOARD_W / 2, 0, PD / 2 - BOARD_W / 2], xs = [-PW / 2 + .06, 0, PW / 2 - .06];
    // 3 tábuas inferiores ao longo do comprimento (frente, meio e fundo)
    zs.forEach((z, k) => byTone[k % 3].push(piece(PW, DECK, BOARD_W, 0, DECK / 2, z)));
    // 9 blocos (madeira de topo, mais escura)
    for (const x of xs) for (const z of zs) dark.push(piece(.12, BLOCK, .12, x, DECK + BLOCK / 2, z));
    // 7 tábuas do tampo, atravessando a profundidade, com pequenos desvios
    for (let i = 0; i < 7; i++) {
      const x = -PW / 2 + TOP_W / 2 + (i / 6) * (PW - TOP_W);
      byTone[i % 3].push(piece(TOP_W, DECK, PD + (R() - .5) * .006, x + (R() - .5) * .004, DECK + BLOCK + DECK / 2, (R() - .5) * .004, (R() - .5) * .004));
    }
    palletParts = byTone.map((list, i) => ({ geo: mergeGeometries(list), mat: woods[i] })).concat([{ geo: mergeGeometries(dark), mat: woodDark }]);
    palletParts.forEach(p => { p.geo.userData.shared = true; });
    return palletParts;
  }
  // Caixa (cacheada por centímetro de altura; normalmente 710 mm)
  const loadCache = new Map();
  function loadTemplate(boxH) {
    const key = Math.round(boxH * 100);
    if (loadCache.has(key)) return loadCache.get(key);
    const g = new RoundedBoxGeometry(PW - .004, boxH, PD - .004, 3, .012);
    g.translate(0, PALLET_H + boxH / 2, 0); g.userData.shared = true;
    loadCache.set(key, g); return g;
  }
  function pallet(x, y, z, boxH) {
    const g = new THREE.Group();
    for (const p of palletTemplate()) { const m = new THREE.Mesh(p.geo, p.mat); m.castShadow = true; m.receiveShadow = true; g.add(m); }
    if (boxH > .05) { const b = new THREE.Mesh(loadTemplate(boxH), M.box); b.castShadow = true; b.receiveShadow = true; g.add(b); }
    g.position.set(x, y, z);
    return g;
  }
  function ghost(x, y, z, h, st) {
    const g = new THREE.Group();
    const geo = new THREE.BoxGeometry(PW, h, PD);
    const m = new THREE.Mesh(geo, st === 'out' ? M.ghostOut : M.ghostBad); m.position.y = h / 2; g.add(m);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), st === 'out' ? M.edgeOut : M.edgeBad);
    e.position.y = h / 2; if (st === 'out') e.computeLineDistances(); g.add(e);
    if (st === 'bad') { // X vermelho na face frontal
      const fx = PW / 2 - .05, fz = PD / 2 + .01;
      const pts = [new THREE.Vector3(-fx, .05, fz), new THREE.Vector3(fx, h - .05, fz), new THREE.Vector3(fx, .05, fz), new THREE.Vector3(-fx, h - .05, fz)];
      g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), M.edgeBad));
    }
    g.position.set(x, y, z); return g;
  }

  let firstFrame = true, focusPoint = null;
  function build(data) {
    disposeGroup(rackGroup); focusPoint = null;
    const rows = (data.rows || []).slice().sort((a, b) => a.h - b.h);
    if (!rows.length) { render(); return; }
    const P = Math.max(1, Math.min(4, data.pallets | 0 || 1));
    const BAYS = 3, gap = .1167, upW = .1, upD = .085, depth = 1.1, beamH = .12, beamD = .055;
    const bayW = P * PW + (P + 1) * gap; // vão livre: 2 pallets de 1475 mm + 3 folgas ≈ 3300 mm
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
      const loadH = Math.max(.2, Math.min(BOX_H, next - baseY - PALLET_H - .15));
      for (let k = 0; k < BAYS; k++) {
        const xl = x0 + upW + k * (bayW + upW);
        if (yb > 0) for (const z of [zF - beamD / 2, zB + beamD / 2]) {
          rackGroup.add(box(bayW, beamH, beamD, M.beam, xl + bayW / 2, yb - beamH / 2, z));
        }
        for (let p = 0; p < P; p++) {
          const px = xl + gap + PW / 2 + p * (PW + gap);
          if (r.st === 'ok' || r.st === 'warn') { rackGroup.add(pallet(px, baseY, 0, loadH)); if (!focusPoint || baseY < focusPoint.y - .01) focusPoint = new THREE.Vector3(px, baseY, 0); }
          else if (r.st === 'bad' || r.st === 'out') rackGroup.add(ghost(px, baseY, 0, loadH + PALLET_H, r.st));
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
      const hfov = 2 * Math.atan(Math.tan(vfov / 2) * Math.max(.3, (viewW - shiftPx * 2) / viewH));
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

  // Painel de consulta sobre o 3D: desloca a imagem para o centro da área livre
  let shiftPx = 0, viewW = 600, viewH = 440;
  function panelShift() {
    const stage = document.getElementById('rackStage'), panel = document.getElementById('stagePanel');
    if (!stage || !panel || stage.classList.contains('panel-hidden') || getComputedStyle(panel).position !== 'absolute') return 0;
    return (panel.offsetWidth + 14) / 2;
  }
  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return; // página oculta
    viewW = w; viewH = h; shiftPx = panelShift();
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    camera.aspect = w / h;
    if (shiftPx) camera.setViewOffset(w, h, -shiftPx, 0, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix(); render();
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
  const near = document.createElement('button'); near.type = 'button'; near.className = 'btn rack-3d-reset'; near.style.top = '46px'; near.textContent = 'Ver pallet de perto';
  near.onclick = () => {
    const p = focusPoint || new THREE.Vector3(0, 0, 0);
    controls.target.set(p.x + .1, p.y + .4, p.z + .3);
    camera.position.set(p.x + 1.7, p.y + .9, p.z + 2.5);
    controls.update(); render();
  };
  host.appendChild(near);
  window.rack3dView = {
    update: schedule,
    resetView() { firstFrame = true; if (window.__rackLast) build(window.__rackLast); },
    layout() { resize(); if (firstFrame === false && window.__rackLast) { firstFrame = true; build(window.__rackLast); } }
  };
  host.classList.add('ready');
  if (fallback) fallback.classList.add('rack-hidden');
  resize();
  if (window.__rackLast) build(window.__rackLast);
}
