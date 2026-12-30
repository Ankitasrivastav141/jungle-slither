'use strict';
const $ = id => document.getElementById(id);
const V3 = THREE.Vector3, TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const ARENA = 45;

const WIND = ['lowpass', 420, .06, .5, .09], WATER = ['bandpass', 700, .09, .7, .6], RAIN = ['highpass', 1400, .11, .4];
const LEVELS = [
  {name:'Deep Jungle', song:'tribal', sky:'#a9d8e8', fog:'#86ab7c', ground:'#4b5e2a', leaf:'#4f9a32', grass:'#6db33f', sun:'#fff0c8', light:2.6,
   beds:[WIND], wild:{bird:2.5, monkey:9, parrot:8, cicada:5, frog:6}},
  {name:'Bamboo Grove', song:'tribal', sky:'#d8f0d0', fog:'#a9c48c', ground:'#77733a', leaf:'#8cb83a', grass:'#b3c64e', sun:'#fff7d0', light:2.7, bamboo:300,
   beds:[['lowpass', 900, .07, .5, .2]], wild:{bird:1.8, drip:4, monkey:12}},
  {name:'Desert Dunes', song:'arabic', sky:'#8fc8f0', fog:'#e8c690', ground:'#e2b56a', leaf:'#5f9a48', grass:'#b09a50', sun:'#ffe2a8', light:2.9, desert:true,
   beds:[['bandpass', 650, .13, 1.2, .16]], wild:{}},
  {name:'Riverside', song:'tribal', sky:'#bfe6f2', fog:'#8fc0b4', ground:'#55703a', leaf:'#3f9d5c', grass:'#8ac858', sun:'#ffffff', light:2.5, ponds:9,
   beds:[WATER, WIND], wild:{bird:2.5, frog:2.5, drip:2}},
  {name:'Monsoon Storm', song:'night', sky:'#5d6e78', fog:'#56696a', ground:'#2f4526', leaf:'#2f7a40', grass:'#4f8a45', sun:'#b8c8d8', light:1.7, ponds:6, rain:true,
   beds:[RAIN, ['lowpass', 500, .12, .5, .3]], wild:{thunder:9, frog:2}},
  {name:'Golden Dusk', song:'tribal', sky:'#f3a35c', fog:'#c98a55', ground:'#8a6232', leaf:'#a08a2c', grass:'#c9a94a', sun:'#ffb060', light:2.8,
   beds:[WIND], wild:{cicada:2.5, cricket:2, parrot:7, monkey:10}},
  {name:'Mangrove Night', song:'night', sky:'#0b1730', fog:'#0d2328', ground:'#1f3428', leaf:'#23604a', grass:'#2f7a58', sun:'#a9c6ff', light:2.2, ponds:12, night:true,
   beds:[WATER], wild:{cricket:.9, owl:6, frog:1.8}},
  {name:'Frost Forest', song:'frost', sky:'#dbe9f2', fog:'#b7ccd9', ground:'#cfdde6', leaf:'#a9ccc4', grass:'#d5e8e4', sun:'#eaf4ff', light:2.0, snow:true,
   beds:[['bandpass', 500, .16, 1.5, .13]], wild:{wolf:9, owl:11}},
  {name:'Volcano Edge', song:'war', sky:'#3a1210', fog:'#4a2018', ground:'#2a2020', leaf:'#5a3a22', grass:'#7a4a24', sun:'#ff8a50', light:2.4, ember:true, night:true,
   beds:[['lowpass', 180, .35, .7, .2]], wild:{rumble:5, owl:12}}
];
// need = creatures to catch, time = seconds allowed (0 = none), size = clearing radius
const STAGES = [
  {need:6,  time:80, size:38, speed:5.0, rocks:3,  hunters:0, thorns:false},
  {need:8,  time:75, size:35, speed:5.8, rocks:6,  hunters:1, thorns:true},
  {need:9,  time:70, size:33, speed:6.5, rocks:8,  hunters:1, thorns:true},
  {need:10, time:70, size:32, speed:7.1, rocks:10, hunters:2, thorns:true},
  {need:11, time:68, size:31, speed:7.6, rocks:11, hunters:2, thorns:true},
  {need:12, time:66, size:30, speed:8.1, rocks:12, hunters:2, thorns:true},
  {need:12, time:64, size:29, speed:8.5, rocks:12, hunters:3, thorns:true},
  {need:13, time:62, size:28, speed:9.0, rocks:12, hunters:3, thorns:true}
];
// after level 8 the worlds repeat, a little faster and with less time
function stage() {
  const s = STAGES[Math.min(level, 7)], extra = Math.max(0, level - 7);
  return {...s, speed:Math.min(s.speed + extra * .4, 10), time:s.time && Math.max(45, s.time - extra * 4)};
}
const POINTS = {frog:15, mouse:25, butterfly:20};

/* ---------- renderer ---------- */
const renderer = new THREE.WebGLRenderer({canvas:$('game'), antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#86ab7c', 12, 75);
const camera = new THREE.PerspectiveCamera(68, 1, .1, 300);
const hemi = new THREE.HemisphereLight('#ffffff', '#33401f', 1.5);
const sun = new THREE.DirectionalLight('#fff0c8', 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, {left:-18, right:18, top:18, bottom:-18, near:1, far:70});
sun.shadow.bias = -.0008;
scene.add(hemi, sun, sun.target);

/* ---------- textures drawn in code ---------- */
function texture(size, paint, repeat) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  paint(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const blob = (g, x, y, rx, ry, a, color) => { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, TAU); g.fill(); };
const grey = v => `rgb(${v},${v},${v})`;

const groundTex = texture(512, (g, s) => {
  g.fillStyle = grey(175); g.fillRect(0, 0, s, s);
  for (let i = 0; i < 2600; i++) blob(g, rnd(0, s), rnd(0, s), rnd(2, 11), rnd(1, 4), rnd(0, 3), grey(rnd(90, 255) | 0));
}, [22, 22]);
const barkTex = texture(256, (g, s) => {
  g.fillStyle = '#6b4a30'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 700; i++) blob(g, rnd(0, s), rnd(0, s), rnd(1, 4), rnd(8, 40), rnd(-.08, .08), ['#3d2716', '#8a6644', '#54381f', '#9c7a52'][i % 4]);
  for (let i = 0; i < 60; i++) blob(g, rnd(0, s), rnd(0, s), rnd(4, 14), rnd(3, 9), 0, '#55702f88');
}, [2, 2]);
const leafTex = texture(512, (g, s) => {
  for (let i = 0; i < 42; i++) {
    const len = rnd(45, 72);
    g.save(); g.translate(rnd(80, s - 80), rnd(80, s - 80)); g.rotate(rnd(0, TAU));
    g.fillStyle = grey(rnd(150, 250) | 0); g.beginPath(); g.moveTo(-len, 0);
    g.quadraticCurveTo(-len * .2, -len * .65, len, 0); g.quadraticCurveTo(-len * .2, len * .65, -len, 0); g.fill();
    g.strokeStyle = '#ffffffaa'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-len, 0); g.lineTo(len * .85, 0);
    for (let k = -.5; k < .5; k += .3) for (const m of [-1, 1]) { g.moveTo(len * k, 0); g.lineTo(len * (k + .28), m * len * .22); }
    g.stroke(); g.restore();
  }
});
function paintScales(g, n, head) {
  g.fillStyle = '#121418'; g.fillRect(0, 0, n, n);
  const diamond = (x, y, w, h, color) => { g.fillStyle = color; g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + w, y); g.lineTo(x, y + h); g.lineTo(x - w, y); g.fill(); };
  if (!head) {
    for (let y = 0; y <= n; y += 128) { // u = .25 is the middle of the back
      diamond(n * .25, y, 78, 66, '#e8b23a'); diamond(n * .25, y, 62, 52, '#8c120c'); diamond(n * .25, y, 34, 30, '#0b0b0d');
      for (const u of [.035, .465]) diamond(n * u, y + 64, 20, 30, '#b8231a');
    }
    g.fillStyle = '#6e4a1c'; g.fillRect(n * .62, 0, n * .26, n);
    g.fillStyle = '#2b1a0a'; for (let y = 0; y < n; y += 16) g.fillRect(n * .62, y, n * .26, 3);
  }
  for (let r = 0; r * 9 <= n; r++) for (let x = 0; x <= n; x += 13) {
    const px = x + (r % 2) * 6.5, py = r * 9;
    g.strokeStyle = '#000000b0'; g.lineWidth = 2; g.beginPath(); g.arc(px, py, 7.5, .15, Math.PI - .15); g.stroke();
    g.strokeStyle = '#ffffff24'; g.lineWidth = 1; g.beginPath(); g.moveTo(px, py - 3); g.lineTo(px, py + 5); g.stroke();
  }
}
const scaleTex = texture(512, (g, n) => paintScales(g, n, false), [1, 1]);
// warm edge light, so the snake stands out from the jungle
function rim(material) {
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>',
      '#include <dithering_fragment>\n float edge = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.6);\n gl_FragColor.rgb += vec3(1.0, 0.42, 0.08) * edge * 0.75;');
  };
  return material;
}
const frogSkin = base => texture(128, (g, s) => {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 90; i++) blob(g, rnd(0, s), rnd(0, s), rnd(2, 8), rnd(2, 7), rnd(0, 3), i % 3 ? '#1d3d0c99' : '#d6e86a77');
});

const std = o => new THREE.MeshStandardMaterial({roughness:.75, ...o});
const ball = (r, mat, sx = 1, sy = 1, sz = 1) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat);
  m.scale.set(sx, sy, sz); m.castShadow = true; return m;
};
function limb(a, b, r1, r2, mat) {
  const d = b.clone().sub(a);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, d.length(), 8), mat);
  m.position.copy(a).addScaledVector(d, .5);
  m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize());
  m.castShadow = true; return m;
}
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

/* ---------- ground and sky ---------- */
const groundMat = std({map:groundTex, roughness:1});
const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), groundMat);
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

/* ---------- forest ---------- */
const barkMat = std({map:barkTex, roughness:1});
const leafMat = new THREE.MeshLambertMaterial({map:leafTex, alphaTest:.5, side:THREE.DoubleSide});
const grassMat = new THREE.MeshLambertMaterial({side:THREE.DoubleSide});
const dummy = new THREE.Object3D();
function instanced(geo, mat, list, shadow) {
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((p, i) => {
    dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0); dummy.scale.setScalar(p.s || 1);
    dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
    if (p.shade) m.setColorAt(i, new THREE.Color().setScalar(p.shade));
  });
  m.castShadow = !!shadow; m.frustumCulled = false; scene.add(m); return m;
}

function trunkGeometry() {
  const parts = [];
  const main = new THREE.CylinderGeometry(.38, .62, 11, 12, 10);
  const p = main.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + 5.5, a = Math.atan2(p.getZ(i), p.getX(i));
    const k = 1 + Math.max(0, 1 - y / 1.6) * (.7 + .5 * Math.sin(a * 5)) + Math.sin(a * 9 + y) * .06;
    p.setXYZ(i, p.getX(i) * k + Math.sin(y * .5) * .25, p.getY(i), p.getZ(i) * k);
  }
  main.translate(0, 5.5, 0); main.computeVertexNormals(); parts.push(main);
  [[0, 6, 1], [2.3, 7.4, .9], [4.4, 8.6, .8]].forEach(([a, y, s]) => {
    const b = new THREE.CylinderGeometry(.07, .2, 3.6 * s, 7);
    b.translate(0, 1.8 * s, 0); b.rotateZ(-.95); b.rotateY(a); b.translate(0, y, 0); parts.push(b);
  });
  return THREE.mergeGeometries(parts);
}

const inner = [], forest = [];
let greenery = [];
const trunkGeo = trunkGeometry();
const card = new THREE.PlaneGeometry(2.6, 2.6);
const vineGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(0, 2, 0), new V3(.25, .3, .1), new V3(-.15, -1.5, -.1), new V3(.1, -3, 0)]), 20, .045, 5);
const vineMat = std({color:'#3f5f22'});
let wobble = [];
function newShape() { wobble = [[2, .11], [3, .09], [5, .07], [8, .03]].map(([f, amp]) => ({f, amp:amp * rnd(.5, 1.2), p:rnd(0, TAU)})); }
// distance from the middle to the border in direction a
const edge = a => Math.min(ARENA - 1, R * (1 + wobble.reduce((s, w) => s + w.amp * Math.sin(w.f * a + w.p), 0)));
const inside = (p, margin) => Math.hypot(p.x, p.z) < edge(Math.atan2(p.z, p.x)) - margin;

function buildForest(count) {
  forest.forEach(m => { scene.remove(m); m.dispose(); }); forest.length = 0; inner.length = 0;
  greenery.forEach(m => m.visible = !World.ownTrees(L()));
  if (World.ownTrees(L())) return;
  const trees = [];
  const addTree = (x, z, s) => trees.push({x, y:-.1, z, s, ry:rnd(0, TAU), r:.75 * s});
  for (let i = 0; i < count; i++) {
    let p, n = 0;
    do { const a = rnd(0, TAU), d = rnd(9, ARENA); p = {x:Math.cos(a) * d, z:Math.sin(a) * d}; }
    while (++n < 80 && (!inside(p, 3) || trees.some(t => dist(t, p) < 6.5)));
    if (inside(p, 3)) addTree(p.x, p.z, rnd(.7, 1.15));
  }
  inner.push(...trees);
  for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 44 + ring * 8; i++) {
    const a = i / (44 + ring * 8) * TAU + rnd(-.06, .06), d = ARENA + 2.5 + ring * 6 + rnd(-2, 2);
    addTree(Math.cos(a) * d, Math.sin(a) * d, rnd(.85, 1.45));
  }
  const leaves = [], vines = [];
  trees.forEach((t, i) => {
    const n = i < inner.length ? 46 : 26;
    for (let k = 0; k < n; k++) {
      const a = rnd(0, TAU), d = Math.sqrt(Math.random()) * 4.2 * t.s;
      leaves.push({x:t.x + Math.cos(a) * d, y:(rnd(7.2, 12.5) - d * .25) * t.s, z:t.z + Math.sin(a) * d,
        rx:rnd(-1.2, 1.2), ry:rnd(0, TAU), rz:rnd(-.6, .6), s:rnd(.7, 1.25) * t.s, shade:rnd(.55, 1.15)});
    }
    if (i % 3 === 0) vines.push({x:t.x + rnd(-2, 2), y:6 * t.s, z:t.z + rnd(-2, 2), s:t.s});
  });
  forest.push(instanced(trunkGeo, barkMat, trees, true), instanced(card, leafMat, leaves, true), instanced(vineGeo, vineMat, vines));
}

/* ---------- biome extras: bamboo, water, rain ---------- */
const bambooGeo = THREE.mergeGeometries([
  ...Array.from({length:9}, (_, i) => { const c = new THREE.CylinderGeometry(.13, .14, .98, 8); c.translate(0, i + .5, 0); return c; }),
  ...Array.from({length:10}, (_, i) => { const c = new THREE.CylinderGeometry(.165, .165, .07, 8); c.translate(0, i, 0); return c; })
]);
const bambooMat = std({color:'#8fae3c', roughness:.45});
const waterMat = std({color:'#2f8fa8', roughness:.06, metalness:.5, transparent:true, opacity:.8});
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({length:1400}, () => { const x = rnd(-22, 22), y = rnd(0, 14), z = rnd(-22, 22); return [x, y, z, x + .08, y + .7, z]; }).flat(), 3));
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({color:'#cfe4f0', transparent:true, opacity:.45}));
rain.frustumCulled = false; rain.visible = false; scene.add(rain);
let extras = [], ponds = [], flash = 0;
function buildExtras() {
  extras.forEach(m => { scene.remove(m); if (m.isInstancedMesh) m.dispose(); else m.geometry.dispose(); }); extras = []; ponds = [];
  const l = L();
  if (l.bamboo) {
    const list = [];
    while (list.length < l.bamboo) { // clumps of stems, clear of the middle
      const a = rnd(0, TAU), d = rnd(9, ARENA + 12), x = Math.cos(a) * d, z = Math.sin(a) * d;
      for (let i = 0; i < 7; i++) list.push({x:x + rnd(-.8, .8), y:-.1, z:z + rnd(-.8, .8), s:rnd(.55, 1.1), rz:rnd(-.08, .08), rx:rnd(-.08, .08)});
    }
    extras.push(instanced(bambooGeo, bambooMat, list, true));
  }
  World.build(l);
  if (l.bamboo) { // leafy tops on the bamboo
    const stems = extras[0], tops = [], m4 = new THREE.Matrix4(), p = new V3(), q = new THREE.Quaternion(), sc = new V3();
    for (let i = 0; i < stems.count; i++) { stems.getMatrixAt(i, m4); m4.decompose(p, q, sc); for (let k = 0; k < 3; k++) tops.push({x:p.x + rnd(-.6, .6), y:rnd(5, 9) * sc.y, z:p.z + rnd(-.6, .6), rx:rnd(-1.4, 1.4), ry:rnd(0, TAU), s:rnd(.3, .6), shade:rnd(.8, 1.3)}); }
    extras.push(instanced(card, leafMat, tops));
  }
  rain.visible = !!l.rain;
}

const beforeGreen = scene.children.length;
// bushes and ferns
const bushes = [];
for (let i = 0; i < 520; i++) {
  const a = rnd(0, TAU), d = i < 180 ? rnd(6, ARENA) : rnd(ARENA, ARENA + 14);
  bushes.push({x:Math.cos(a) * d, y:rnd(0, .5), z:Math.sin(a) * d, rx:rnd(-.5, .5), ry:rnd(0, TAU), s:i < 180 ? rnd(.25, .55) : rnd(.7, 1.6), shade:rnd(.6, 1.1)});
}
instanced(card, leafMat, bushes, true);
buildPlants(grassMat);
const afterGreen = scene.children.length;

// drifting fireflies / snow
const flyGeo = new THREE.BufferGeometry();
flyGeo.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({length:500}, () => [rnd(-40, 40), rnd(.3, 8), rnd(-40, 40)]).flat(), 3));
const dotTex = texture(32, g => blob(g, 16, 16, 14, 14, 0, '#fff'));
const flyMat = new THREE.PointsMaterial({map:dotTex, alphaTest:.3, size:.12, color:'#ffe98a', transparent:true, opacity:.85, depthWrite:false});
const flies = new THREE.Points(flyGeo, flyMat); scene.add(flies);

// soft shafts of sunlight
const rayMat = new THREE.MeshBasicMaterial({color:'#fff3c0', transparent:true, opacity:.055, depthWrite:false, side:THREE.DoubleSide, blending:THREE.AdditiveBlending});
for (let i = 0; i < 14; i++) {
  const ray = new THREE.Mesh(new THREE.CylinderGeometry(.4, 2, 16, 12, 1, true), rayMat);
  ray.position.set(rnd(-30, 30), 7, rnd(-30, 30)); ray.rotation.z = .3; scene.add(ray);
}

// ring of thorn bushes: the edge of the play area, closer in on every level
const thornGeo = THREE.mergeGeometries(Array.from({length:14}, () => {
  const c = new THREE.ConeGeometry(.09, rnd(.8, 1.5), 4); c.translate(0, .55, 0);
  c.rotateZ(rnd(-1.1, 1.1)); c.rotateY(rnd(0, TAU)); return c;
}));
const thornMat = std({color:'#5a3a22'});
const berryGeo = new THREE.SphereGeometry(.13, 8, 6);
const berryMat = std({color:'#e0303a', emissive:'#80101a'});
let ring = [];
function buildRing() {
  ring.forEach(m => { scene.remove(m); m.dispose(); });
  const n = Math.round(TAU * R / 1.15), at_ = i => { const a = i / n * TAU, d = edge(a) + rnd(-.35, .35); return {x:Math.cos(a) * d, z:Math.sin(a) * d}; };
  ring = [
    instanced(thornGeo, thornMat, Array.from({length:n}, (_, i) => ({...at_(i), y:0, ry:rnd(0, TAU), s:rnd(.8, 1.2)})), true),
    instanced(berryGeo, berryMat, Array.from({length:n}, (_, i) => ({...at_(i + .5), y:rnd(.4, 1)})))
  ];
}

/* ---------- creatures ---------- */
/* ---------- snake ---------- */
const SEG = 110, RING = 16;
const snakeMat = rim(std({map:scaleTex, roughness:.3, metalness:.2, emissive:'#ffffff', emissiveMap:scaleTex, emissiveIntensity:.16}));
const bodyGeo = new THREE.BufferGeometry();
{
  const pos = new Float32Array((SEG + 1) * (RING + 1) * 3), uv = new Float32Array((SEG + 1) * (RING + 1) * 2), idx = [];
  for (let i = 0; i < SEG; i++) for (let j = 0; j < RING; j++) {
    const a = i * (RING + 1) + j, b = a + RING + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  bodyGeo.setIndex(idx);
  bodyGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  bodyGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
const bodyMesh = new THREE.Mesh(bodyGeo, snakeMat);
bodyMesh.castShadow = bodyMesh.receiveShadow = true; bodyMesh.frustumCulled = false; scene.add(bodyMesh);

const head = new THREE.Group(); // built facing +z
{
  const headTex = texture(512, (g, n) => {
    paintScales(g, n, true);
    g.lineCap = 'round';
    for (const u of [.19, .31]) for (const [color, width] of [['#e8b23a', 13], ['#8c120c', 6]]) {
      g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.moveTo(n * u, n * .12); g.quadraticCurveTo(n * (u + (u - .25) * 1.2), n * .5, n * .25, n * .86); g.stroke();
    }
  });
  const hide = rim(std({map:headTex, roughness:.28, metalness:.2})), dark = std({color:'#08090b', roughness:.35});
  
  const skull = new THREE.SphereGeometry(1, 36, 24), p = skull.attributes.position;
  for (let i = 0; i < p.count; i++) { // broad jaws behind, narrow blunt snout
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const width = z > -.35 ? .56 - (z + .35) * .28 : .56 * (1 - Math.pow((-z - .35) / .65, 2) * .55);
    p.setXYZ(i, x * width, y * (y > 0 ? .22 : .16) * (1 - Math.max(0, z) * .4), z * .8 + .26);
  }
  skull.computeVertexNormals();
  const top = new THREE.Mesh(skull, hide); top.castShadow = true; head.add(top);
  head.add(at(ball(.3, std({color:'#6e4a1c', roughness:.5}), 1.15, .34, 2.1), 0, -.12, .2));
  for (const s of [-1, 1]) {
    head.add(at(ball(.115, std({color:'#ffb000', roughness:.04, emissive:'#c25a00', emissiveIntensity:.8})), .3 * s, .11, .5));
    const slit = at(ball(.085, std({color:'#000', roughness:.03}), .22, 1.15, .55), .405 * s, .12, .53); slit.rotation.y = .3 * s; head.add(slit);
    const brow = at(ball(.12, hide, .95, .28, 1.45), .29 * s, .19, .47); brow.rotation.set(.12, -.2 * s, -.42 * s); head.add(brow);
    head.add(at(ball(.03, dark), .09 * s, .07, 1.02));
    head.add(limb(new V3(.14 * s, -.1, .86), new V3(.15 * s, -.32, .8), .032, .003, std({color:'#f5f0df', roughness:.2})));
  }
}
const tongue = new THREE.Group();
{
  const red = std({color:'#d91e4a'});
  tongue.add(limb(new V3(0, 0, 0), new V3(0, 0, .5), .025, .02, red));
  for (const s of [-1, 1]) tongue.add(limb(new V3(0, 0, .5), new V3(.13 * s, 0, .78), .018, .005, red));
  tongue.position.set(0, -.08, .9); head.add(tongue);
}
scene.add(head);

/* ---------- game state ---------- */
let state = 'menu', score = 0, level = 0, lives = 3, caught = 0, best = 0, viewMode = 0;
let snake, prey = [], rocks = [], parts = [];
let R = 42, timeLeft = 0, hiss = 4, stamina = 1, sprinting = false, strike = 0, startAt = 0, turnNow = 0, roll = 0, flashRed = 0;
let t = 0, last = 0, safe = 0, bannerTime = 0, muted = false, audio, chirp = 0, shake = 0;
const held = {l:false, r:false, f:false}, touches = new Map();
try { best = +localStorage.getItem('jungleBest') || 0; } catch (e) {}
const L = () => LEVELS[level % LEVELS.length];
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function theme() {
  const l = L(), night = !!l.night, snow = !!l.snow;
  scene.background = new THREE.Color(l.fog).lerp(new THREE.Color(l.sky), l.desert ? .9 : .5);
  scene.fog.color.copy(scene.background);
  scene.fog.far = night ? 55 : 80;
  groundMat.color.set(l.ground); leafMat.color.set(l.leaf); grassMat.color.set(l.grass);
  plantMats.forEach((m, i) => m.color.set(i ? l.leaf : l.grass).offsetHSL(0, 0, .04));
  sun.color.set(l.sun); sun.intensity = l.light; hemi.intensity = night ? 1.5 : 1.6;
  flyMat.color.set(l.ember ? '#ff7a20' : snow ? '#ffffff' : night ? '#9dffb0' : '#ffe98a'); flyMat.size = night ? .2 : .12;
  flies.visible = !World.ownTrees(l);
  rayMat.opacity = night || l.desert ? .02 : .055;
  if (l.desert) scene.fog.far = 120;
  if (l.snow) scene.fog.far = 70;
  if (l.ember) scene.fog.far = 90;
}

function freeSpot(minHead) {
  let p;
  for (let i = 0; i < 100; i++) {
    const a = rnd(0, TAU), d = Math.sqrt(Math.random()) * (edge(a) - 3);
    p = {x:Math.cos(a) * d, z:Math.sin(a) * d};
    if (dist(p, snake) > minHead && [...inner, ...rocks].every(o => dist(p, o) > o.r + 2)) break;
  }
  return p;
}

function spawnPrey() {
  // keep a mix in the clearing: three frogs, two mice, two butterflies
  const count = k => prey.filter(p => p.type === k).length;
  const type = !count('frog') ? 'frog' : !count('butterfly') ? 'butterfly' : !count('mouse') ? 'mouse' : count('frog') < 3 ? 'frog' : count('mouse') < 2 ? 'mouse' : 'butterfly';
  // the first few appear close by, ahead of the snake
  const near = prey.length < 2 && state !== 'menu';
  let p = freeSpot(8);
  if (near) p = {x:snake.x + Math.cos(snake.a) * (7 + prey.length * 5) + rnd(-2, 2), z:snake.z + Math.sin(snake.a) * (7 + prey.length * 5) + rnd(-2, 2)};
  if (!inside(p, 2)) p = freeSpot(8);
  const mesh = type === 'frog' ? (L().desert || L().ember ? makeLizard() : makeFrog()) : type === 'mouse' ? makeMouse() : makeButterfly();
  mesh.scale.setScalar(type === 'frog' ? 1.15 : type === 'butterfly' ? .95 : 1.05);
  scene.add(mesh);
  prey.push({...p, type, mesh, a:rnd(0, TAU), p:rnd(0, 9), hop:0});
}
function dispose(o) {
  scene.remove(o);
  o.traverse(c => {
    if (c.geometry && !c.geometry.userData.shared) c.geometry.dispose();
    if (c.material) { const m = c.material.map; if (m && !m.userData.shared) m.dispose(); c.material.dispose(); }
  });
}

function makeRock(spot, i) {
  const r = rnd(.8, 1.4);
  const geo = new THREE.IcosahedronGeometry(r, 2), p = geo.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const s = 1 + Math.sin(p.getX(k) * 4) * Math.sin(p.getY(k) * 5) * Math.sin(p.getZ(k) * 3) * .28;
    p.setXYZ(k, p.getX(k) * s, p.getY(k) * s * .75, p.getZ(k) * s);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, std({color:L().desert ? '#d9a066' : L().snow ? '#c5d0da' : L().ember ? '#4a3434' : '#77736a', map:groundTex.clone(), flatShading:true}));
  mesh.material.map.repeat.set(2, 2); mesh.castShadow = mesh.receiveShadow = true;
  mesh.position.set(spot.x, r * .35, spot.z); mesh.rotation.y = i; scene.add(mesh);
  return {...spot, r, mesh};
}

function resetSnake(len) {
  // start at the middle, facing the direction with fewest trees
  snake = {x:0, z:0, a:0, len:len || 9, path:[], moved:0};
  let bestGap = -1;
  for (let k = 0; k < 16; k++) {
    const a = k / 16 * TAU;
    const gap = Math.min(...[...inner, ...rocks].map(o => {
      const along = o.x * Math.cos(a) + o.z * Math.sin(a), side = Math.abs(o.z * Math.cos(a) - o.x * Math.sin(a));
      return along > -10 && side < o.r + 1.5 ? Math.abs(along) : 99;
    }));
    if (gap > bestGap) { bestGap = gap; snake.a = a; }
  }
  for (let d = 0; d < snake.len; d += .1) snake.path.push({x:-Math.cos(snake.a) * d, z:-Math.sin(snake.a) * d});
  safe = 2.5; camReady = false;
}

function banner(text) { $('banner').textContent = text; $('banner').style.opacity = 1; bannerTime = 2.5; }

function startLevel() {
  caught = 0;
  R = stage().size; timeLeft = stage().time;
  prey.forEach(p => dispose(p.mesh)); prey = [];
  rocks.forEach(r => dispose(r.mesh)); rocks = [];
  newShape(); theme();
  hunters.forEach(h => dispose(h.mesh)); hunters = []; removeRare(); shield = 0;
  buildForest(18 + Math.min(level, 6) * 2); buildExtras(); buildRing();
  resetSnake(snake && state === 'play' ? snake.len : 9);
  for (let i = 0; i < stage().rocks; i++) rocks.push(makeRock(freeSpot(10), i));
  for (let i = 0; i < 7; i++) spawnPrey();
  for (let i = 0; i < stage().hunters; i++) { const h = {mesh:makeMongoose()}; scene.add(h.mesh); placeHunter(h); hunters.push(h); }
  ambient(); hud();
  banner('Level ' + (level + 1) + ': ' + L().name + ' · catch ' + stage().need + (timeLeft ? ' in ' + timeLeft + 's' : '') + (hunters.length ? ' · mongoose hunting!' : ''));
}
function newGame() { score = 0; level = startAt; lives = 3; stamina = 1; snake = null; startLevel(); }
function hud() {
  $('score').textContent = 'Score ' + score;
  $('level').textContent = 'Level ' + (level + 1) + ' · ' + caught + '/' + stage().need + (timeLeft ? ' · ⏱' + Math.ceil(timeLeft) : '');
  $('lives').textContent = '♥'.repeat(lives);
}

function ambient() { if (audio) { Snd.ambient(L().name, L().beds, L().wild); Snd.setSong(L().song); } }
function show(title, msg, button) {
  $('title').textContent = title; $('msg').textContent = msg; $('play').textContent = button;
  $('screen').classList.remove('hidden');
}
function hurt() {
  lives--; shake = .6; flashRed = 1; stamina = 1; Snd.hurt(); hud();
  hunters.forEach(h => h.rest = 3);
  if (lives > 0) { banner('Ouch! Watch out'); resetSnake(snake.len); hunters.forEach(placeHunter); return; }
  state = 'over';
  if (score > best) { best = score; try { localStorage.setItem('jungleBest', best); } catch (e) {} }
  show('Game over', 'Score: ' + score + '\nBest: ' + best, 'Play again');
}

function burst(x, z, color) {
  for (let i = 0; i < 18; i++) {
    const m = ball(.035, new THREE.MeshBasicMaterial({color:i % 3 ? color : '#fff'}));
    m.castShadow = false; m.position.set(x, .6, z); scene.add(m);
    parts.push({m, v:new V3(rnd(-3, 3), rnd(1, 5), rnd(-3, 3)), life:rnd(.4, .9)});
  }
}
function eat(i) {
  const q = prey.splice(i, 1)[0];
  burst(q.x, q.z, q.type === 'frog' ? '#b6f23a' : q.type === 'mouse' ? '#e8c8a8' : '#ff7ad9');
  dispose(q.mesh);
  score += POINTS[q.type]; caught++; snake.len += 1.1; shake = .2; strike = .28; stamina = Math.min(1, stamina + .25);
  Snd.crunch(); if (Math.random() < .35) Snd.hiss(.7);
  banner('+' + POINTS[q.type]);
  if (caught >= stage().need) {
    score += Math.ceil(timeLeft) * 2; // bonus for spare time
    level++;
    Snd.level();
    startLevel();
  } else { spawnPrey(); hud(); }
}

const angle = a => Math.atan2(Math.sin(a), Math.cos(a));

function update(dt) {
  const touchAll = [...touches.values()], both = touchAll.some(x => x > innerWidth / 2) && touchAll.some(x => x <= innerWidth / 2);
  const want = held.f || both;
  sprinting = want && stamina > (sprinting ? 0 : .25);
  stamina = Math.max(0, Math.min(1, stamina + (sprinting ? -.45 : .16) * dt));
  const speed = stage().speed * (ponds.some(o => dist(o, snake) < o.r) ? .7 : 1) * (sprinting ? 1.55 : 1);
  if (shield > 0) shield -= dt;
  hiss -= dt; if (hiss <= 0) { hiss = rnd(7, 13); Snd.hiss(.6); }
  if (timeLeft > 0) {
    const before = Math.ceil(timeLeft);
    timeLeft -= dt;
    if (timeLeft <= 0) { timeLeft = stage().time; hurt(); if (state === 'play') banner('Time up! Try again'); return; }
    if (Math.ceil(timeLeft) !== before) { hud(); if (timeLeft <= 10) Snd.tick(); }
  }
  const touch = [...touches.values()];
  const turn = (held.r || touch.some(x => x > innerWidth / 2)) - (held.l || touch.some(x => x <= innerWidth / 2));
  snake.a += turn * (1.9 + stage().speed * .09) * dt; turnNow = turn;
  snake.x += Math.cos(snake.a) * speed * dt; snake.z += Math.sin(snake.a) * speed * dt;
  snake.moved += speed * dt;

  // thorns at the edge: harmless early on, deadly from level 3
  const out = !inside(snake, .6);
  if (out && stage().thorns && safe <= 0 && shield <= 0) return hurt();
  if (!inside(snake, stage().thorns && shield <= 0 ? .6 : 2)) {
    const home = angle(Math.atan2(-snake.z, -snake.x) - snake.a);
    snake.a += Math.sign(home) * Math.min(Math.abs(home), 5 * dt);
  }
  // tree trunks are solid but harmless: slide around them
  for (const o of inner) {
    const d = dist(o, snake), min = o.r + .5;
    if (d < min) {
      const nx = (snake.x - o.x) / d, nz = (snake.z - o.z) / d;
      snake.x = o.x + nx * min; snake.z = o.z + nz * min;
      const side = Math.sign(angle(Math.atan2(nz, nx) - snake.a)) || 1;
      snake.a += side * 3 * dt;
    }
  }
  snake.path.unshift({x:snake.x, z:snake.z});
  let total = 0;
  for (let i = 1; i < snake.path.length; i++) {
    total += dist(snake.path[i], snake.path[i - 1]);
    if (total > snake.len) { snake.path.length = i + 1; break; }
  }

  for (let i = prey.length - 1; i >= 0; i--) {
    const q = prey[i];
    if (dist(q, snake) < 1.25) { const before = level; eat(i); if (level !== before) return; }
  }

  if (safe > 0 || shield > 0) return;
  if (rocks.some(r => dist(r, snake) < r.r + .25)) return hurt();
  let run = 0;
  for (let i = 1; i < snake.path.length; i++) {
    run += dist(snake.path[i], snake.path[i - 1]);
    if (run > 3 && dist(snake.path[i], snake) < .45) return hurt();
  }
}

function movePrey(dt) {
  chirp -= dt;
  for (const q of prey) {
    q.p += dt;
    const m = q.mesh;
    let y = 0, speed = 0;
    if (q.type === 'frog') {
      if (state === 'play' && q.hop <= 0 && level > 0 && dist(q, snake) < 4.5 && Math.random() < dt * (1 + level * .3)) { q.hop = 1; q.a = Math.atan2(q.z - snake.z, q.x - snake.x) + rnd(-.8, .8); }
      if (q.hop > 0) { q.hop -= dt * 2; speed = 2.6; y = Math.sin(Math.max(0, q.hop) * Math.PI) * .9; }
      else if (Math.random() < dt * .3) { q.hop = 1; q.a += rnd(-1.5, 1.5); }
      if (m.userData.throat) m.userData.throat.scale.y = .8 + Math.max(0, Math.sin(q.p * 6)) * .35;
      if (chirp <= 0 && !L().desert && !L().ember && state === 'play' && dist(q, snake) < 14) { chirp = rnd(1.5, 3.5); Snd.frog(1 - dist(q, snake) / 16, panOf(q)); }
    } else if (q.type === 'mouse') {
      speed = Math.sin(q.p * 1.3) > .2 ? 1.6 + level * .15 : 0; q.a += rnd(-2, 2) * dt;
      if (speed && state === 'play' && dist(q, snake) < 6 && Math.random() < dt) Snd.mouse(1, panOf(q));
    } else {
      speed = 1.1; y = .65 + Math.sin(q.p * 2.5) * .3; q.a += rnd(-2.5, 2.5) * dt;
      m.userData.wings[0].rotation.z = Math.sin(q.p * 14) * 1; m.userData.wings[1].rotation.z = -Math.sin(q.p * 14) * 1;
    }
    const nx = q.x + Math.cos(q.a) * speed * dt, nz = q.z + Math.sin(q.a) * speed * dt;
    if (!inside({x:nx, z:nz}, 1.5) || [...inner, ...rocks].some(o => Math.hypot(nx - o.x, nz - o.z) < o.r + .8)) q.a += Math.PI;
    else { q.x = nx; q.z = nz; }
    m.position.set(q.x, y, q.z);
    m.rotation.y = Math.PI / 2 - q.a;
  }
}

/* ---------- hunters: the mongoose, a snake's natural enemy ---------- */
let mongooseGeo, hunters = [];
function makeMongoose() {
  if (!mongooseGeo) {
    const shapes = [], add = (a, ra, b, rb) => shapes.push([...a, ra, ...b, rb]);
    add([0, .55, -.6], .32, [0, .6, .35], .3); add([0, .65, .35], .25, [0, .82, .72], .2); add([0, .82, .72], .2, [0, .74, 1.16], .06);
    add([0, .55, -.6], .2, [0, .5, -1.25], .17); add([0, .5, -1.25], .17, [0, .7, -1.9], .05);
    for (const m of [-1, 1]) {
      add([.2 * m, .5, .28], .14, [.25 * m, .07, .42], .065); add([.22 * m, .5, -.5], .19, [.3 * m, .07, -.42], .07);
      add([.14 * m, .98, .68], .07, [.16 * m, 1.04, .66], .035);
    }
    const fur = C('#7a6648'), dk = C('#2e2418'), pale = C('#bba77e');
    mongooseGeo = keep(skin(shapes, .035, .12, (p, nm) => {
      const c = fur.clone().lerp(noise3(p[0] * 3, p[1] * 3, p[2] * 3) > 0 ? pale : dk, Math.abs(noise3(p[0] * 3, p[1] * 3, p[2] * 3)) * .9);
      if (p[1] < .2 || p[2] > 1.07 || p[2] < -1.7) c.lerp(dk, .85);
      return c;
    }));
  }
  const g = new THREE.Group(), body = new THREE.Mesh(mongooseGeo, std({vertexColors:true, roughness:.95}));
  body.castShadow = true; g.add(body);
  for (const m of [-1, 1]) g.add(at(ball(.05, std({color:'#ff3b1f', emissive:'#c01800', roughness:.1})), .14 * m, .88, .88));
  return g;
}
function placeHunter(h) {
  let p, n = 0;
  do p = freeSpot(16); while (++n < 20 && dist(p, snake) < 16);
  h.x = p.x; h.z = p.z; h.a = rnd(0, TAU); h.rest = 2;
}
function moveHunters(dt) {
  for (const h of hunters) {
    const d = dist(h, snake);
    let v = 2, want = h.a + rnd(-1.5, 1.5);
    if (h.rest > 0) { h.rest -= dt; v = 1.2; }
    else if (d < 20) { // chase, or run away while the snake is shielded
      want = Math.atan2(snake.z - h.z, snake.x - h.x) + (shield > 0 ? Math.PI : 0);
      v = stage().speed * .78;
      h.cry = (h.cry || 0) - dt;
      if (h.cry <= 0 && d < 14) { h.cry = rnd(1.5, 3); Snd.chitter(1 - d / 16, panOf(h)); if (d < 7) Snd.hiss(.8); }
    }
    h.a += Math.max(-1.7 * dt, Math.min(1.7 * dt, angle(want - h.a)));
    const nx = h.x + Math.cos(h.a) * v * dt, nz = h.z + Math.sin(h.a) * v * dt;
    if (!inside({x:nx, z:nz}, 1) || [...inner, ...rocks].some(o => Math.hypot(nx - o.x, nz - o.z) < o.r + .5)) h.a += 2.5 * dt + .2;
    else { h.x = nx; h.z = nz; }
    h.mesh.position.set(h.x, Math.abs(Math.sin(t * v * 2.4)) * .12, h.z);
    h.mesh.rotation.y = Math.PI / 2 - h.a;
    if (state === 'play' && safe <= 0 && shield <= 0 && d < 1.15) { h.rest = 4; return hurt(); }
  }
}

const RARE = {
  gold:  {name:'Golden frog',  color:'#ffd21f', text:'+100 and 15 extra seconds'},
  jewel: {name:'Jewel beetle', color:'#2ff5d0', text:'Shield for 8 seconds'},
  moon:  {name:'Moon moth',    color:'#c9a6ff', text:'Extra life'}
};
let rare = null, rareWait = 14, shield = 0;
function makeRare(type) {
  const info = RARE[type], shine = new THREE.MeshStandardMaterial({color:info.color, metalness:.85, roughness:.18, emissive:info.color, emissiveIntensity:.45});
  let g;
  if (type === 'jewel') {
    g = new THREE.Group();
    g.add(at(ball(.36, shine, 1, .7, 1.35), 0, .35, 0), at(ball(.2, shine), 0, .34, .55));
    const leg = std({color:'#0b3b33'});
    for (const m of [-1, 1]) { for (const z of [-.3, 0, .3]) g.add(limb(new V3(.2 * m, .3, z), new V3(.62 * m, .04, z * 1.6), .045, .02, leg)); g.add(limb(new V3(.07 * m, .42, .65), new V3(.3 * m, .62, .95), .02, .012, leg)); }
  } else if (type === 'moon') {
    g = makeButterfly();
    g.traverse(c => { if (c.material && c.material.map) { c.material.color.set(info.color); c.material.emissive.set(info.color); c.material.emissiveIntensity = .8; } });
  } else {
    g = makeFrog();
    g.traverse(c => { if (c.material) { c.material.dispose(); c.material = shine; } });
  }
  const halo = new THREE.Mesh(new THREE.CylinderGeometry(.55, .8, 9, 16, 1, true), new THREE.MeshBasicMaterial({color:info.color, transparent:true, opacity:.2, side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending}));
  halo.position.y = 4; g.add(halo);
  g.scale.setScalar(1.25);
  return g;
}
function removeRare() { if (rare) dispose(rare.mesh); rare = null; rareWait = rnd(14, 26); }
function moveRare(dt) {
  if (state !== 'play') return;
  if (!rare) {
    if ((rareWait -= dt) > 0) return;
    const roll = Math.random(), type = roll < .45 ? 'gold' : roll < .8 ? 'jewel' : 'moon';
    let p = freeSpot(12);
    rare = {...p, type, left:11, mesh:makeRare(type)};
    scene.add(rare.mesh); Snd.rare(); banner(RARE[type].name + ' appeared! 11 seconds');
  }
  rare.left -= dt;
  rare.mesh.position.set(rare.x, rare.type === 'moon' ? 1 + Math.sin(t * 3) * .2 : 0, rare.z);
  rare.mesh.rotation.y += dt * 1.5;
  if (rare.type === 'moon') rare.mesh.userData.wings.forEach((w, i) => w.rotation.z = (i ? -1 : 1) * Math.sin(t * 10) * .8);
  if (dist(rare, snake) < 1.5) {
    const info = RARE[rare.type];
    if (rare.type === 'gold') { score += 100; if (timeLeft) timeLeft += 15; }
    else if (rare.type === 'jewel') shield = 8;
    else lives = Math.min(5, lives + 1);
    burst(rare.x, rare.z, info.color); Snd.rare(); banner(info.name + ': ' + info.text); removeRare(); hud();
  } else if (rare.left <= 0) { banner(RARE[rare.type].name + ' got away'); removeRare(); }
}
// left/right position of a sound, relative to where the snake is heading
const panOf = o => { const d = dist(o, snake) || 1; return ((o.z - snake.z) * Math.cos(snake.a) - (o.x - snake.x) * Math.sin(snake.a)) / d; };

/* ---------- drawing ---------- */
const spine = Array.from({length:SEG + 1}, () => ({x:0, z:0}));
function shapeSnake() {
  const p = snake.path, step = snake.len / SEG;
  let i = 1, run = 0;
  for (let n = 0; n <= SEG; n++) {
    const want = n * step;
    while (i < p.length - 1 && run + dist(p[i], p[i - 1]) < want) { run += dist(p[i], p[i - 1]); i++; }
    const a = p[i - 1], b = p[i], d = dist(a, b) || 1, f = Math.max(0, Math.min(1, (want - run) / d));
    spine[n].x = a.x + (b.x - a.x) * f; spine[n].z = a.z + (b.z - a.z) * f;
  }
  const pos = bodyGeo.attributes.position, uv = bodyGeo.attributes.uv;
  const pts = spine.map((s, n) => {
    const a = spine[Math.max(0, n - 1)], b = spine[Math.min(SEG, n + 1)];
    let tx = a.x - b.x, tz = a.z - b.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const d = n * step, wave = Math.sin((snake.moved - d) * 1.7) * .22 * Math.min(1, d / 2.5);
    return {x:s.x - tz * wave, z:s.z + tx * wave, tx, tz, d};
  });
  let k = 0;
  for (let n = 0; n <= SEG; n++) {
    const s = pts[n], u = n / SEG;
    const r = .4 * (.8 + .18 * Math.min(1, s.d / 1.2)) * Math.max(.04, 1 - Math.pow(u, 2.4));
    for (let j = 0; j <= RING; j++, k++) {
      const a = j / RING * TAU, side = Math.cos(a) * r * 1.08, up = Math.sin(a) * r * .92;
      pos.setXYZ(k, s.x - s.tz * side, r * .9 + up + .02, s.z + s.tx * side);
      uv.setXY(k, j / RING, s.d * .55);
    }
  }
  pos.needsUpdate = uv.needsUpdate = true; bodyGeo.computeVertexNormals();
  head.position.set(snake.x, .46, snake.z);
  head.rotation.y = Math.PI / 2 - snake.a;
  if (strike > 0) { // head lunges as it catches
    const lunge = Math.sin((1 - strike / .28) * Math.PI) * .7;
    head.position.x += Math.cos(snake.a) * lunge; head.position.z += Math.sin(snake.a) * lunge; head.position.y += lunge * .25;
  }
  const flick = (t % 1.5) < .4;
  tongue.visible = flick; tongue.rotation.x = Math.sin(t * 38) * .18;
}

const camPos = new V3(), camLook = new V3();
let camReady = false;
// views: 0 = riding behind the snake's head, 1 = through its eyes, 2 = high up
const VIEWS = ['Snake view', 'Eye view', 'High view'];
function moveCamera(dt) {
  const fx = Math.cos(snake.a), fz = Math.sin(snake.a), eyes = viewMode === 1;
  const sway = Math.sin(snake.moved * 1.7) * (eyes ? .12 : .07);
  const want = new V3(), look = new V3();
  if (eyes) { want.set(snake.x + fx * .35, .95, snake.z + fz * .35); look.set(snake.x + fx * 6, .5, snake.z + fz * 6); }
  else {
    const back = viewMode === 2 ? 3.8 : 2.15, up = viewMode === 2 ? 3.1 : 1.75;
    want.set(snake.x - fx * back, up, snake.z - fz * back); look.set(snake.x + fx * 3.8, .4, snake.z + fz * 3.8);
    for (const o of inner) { // never let a trunk hide the snake
      const d = Math.hypot(want.x - o.x, want.z - o.z), min = o.r + .7;
      if (d < min && d > 0) { want.x = o.x + (want.x - o.x) / d * min; want.z = o.z + (want.z - o.z) / d * min; want.y = up + .7; }
    }
  }
  want.x -= fz * sway; want.z += fx * sway;
  const k = camReady ? 1 - Math.exp(-dt * (eyes ? 20 : 10)) : 1;
  camPos.lerp(want, k); camLook.lerp(look, k); camReady = true;
  camera.position.copy(camPos);
  camera.position.y += Math.sin(snake.moved * 3.4) * (eyes ? .05 : .025);
  if (shake > 0) { shake -= dt; camera.position.x += rnd(-.2, .2) * shake; camera.position.y += rnd(-.2, .2) * shake; }
  camera.lookAt(camLook);
  roll += ((state === 'play' ? turnNow : 0) * .05 - roll) * Math.min(1, dt * 6);
  camera.rotateZ(-roll);
  const fov = (camera.aspect < 1 ? 80 : 68) + (sprinting ? 10 : 0) - (strike > 0 ? 5 : 0);
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 8); camera.updateProjectionMatrix();
  head.scale.setScalar(eyes ? .6 : .85);
  head.children.forEach(c => c.visible = c === tongue ? tongue.visible : !eyes);
  sun.position.set(snake.x + 10, 24, snake.z + 7); sun.target.position.set(snake.x, 0, snake.z);
}

// scent arrow to the nearest food, warning arrow to a nearby hunter, screen effects
function senses(dt) {
  const playing = state === 'play';
  const point = (el, list, range) => {
    let best = null;
    for (const o of list) if (!best || dist(o, snake) < dist(best, snake)) best = o;
    const show = playing && best && dist(best, snake) < range;
    el.style.opacity = show ? 1 : 0;
    if (show) el.firstElementChild.style.transform = 'rotate(' + angle(Math.atan2(best.z - snake.z, best.x - snake.x) - snake.a) + 'rad)';
    return show;
  };
  point($('scent'), rare ? [rare] : prey, 99);
  const danger = point($('danger'), hunters, 11);
  flashRed = Math.max(0, flashRed - dt * 1.6);
  $('fx').style.boxShadow = 'inset 0 0 ' + (danger || flashRed ? 140 : 90) + 'px ' + (flashRed ? 'rgba(220,0,0,' + flashRed + ')' : danger ? 'rgba(190,20,0,' + (.45 + Math.sin(t * 8) * .25) + ')' : shield > 0 && playing ? 'rgba(40,240,210,.6)' : 'rgba(0,0,0,.55)');
  $('stamina').style.width = stamina * 100 + '%';
  return danger;
}

const radar = $('radar').getContext('2d');
function drawRadar() {
  const c = 130, k = 118 / 30;
  radar.clearRect(0, 0, 260, 260);
  radar.fillStyle = '#0009'; radar.beginPath(); radar.arc(c, c, 126, 0, TAU); radar.fill();
  radar.strokeStyle = '#8ee06b'; radar.lineWidth = 4; radar.stroke();
  const fx = Math.cos(snake.a), fz = Math.sin(snake.a);
  const dot = (o, color, size) => { // the top of the map is straight ahead
    const dx = o.x - snake.x, dz = o.z - snake.z;
    let px = (-dx * fz + dz * fx) * k, py = -(dx * fx + dz * fz) * k;
    const d = Math.hypot(px, py); if (d > 114) { px *= 114 / d; py *= 114 / d; }
    radar.fillStyle = color; radar.beginPath(); radar.arc(c + px, c + py, size, 0, TAU); radar.fill();
  };
  radar.save(); radar.beginPath(); radar.arc(c, c, 122, 0, TAU); radar.clip();
  radar.strokeStyle = '#ff5a5a'; radar.lineWidth = 5; radar.beginPath();
  for (let i = 0; i <= 90; i++) {
    const a = i / 90 * TAU, dx = Math.cos(a) * edge(a) - snake.x, dz = Math.sin(a) * edge(a) - snake.z;
    radar.lineTo(c + (-dx * fz + dz * fx) * k, c - (dx * fx + dz * fz) * k);
  }
  radar.stroke(); radar.restore();
  rocks.filter(r => dist(r, snake) < 29).forEach(r => dot(r, '#999', 8));
  prey.forEach(q => dot(q, q.type === 'frog' ? '#b6f23a' : q.type === 'mouse' ? '#e8c8a8' : '#ff7ad9', 9));
  hunters.forEach(h => dot(h, '#ff2a2a', 12));
  if (rare) dot(rare, RARE[rare.type].color, 11 + Math.sin(t * 10) * 5);
  radar.fillStyle = '#fff'; radar.beginPath(); radar.moveTo(c, c - 16); radar.lineTo(c + 10, c + 10); radar.lineTo(c - 10, c + 10); radar.fill();
}

function frame(now) {
  const dt = Math.min((now - last) / 1000 || 0, .05); last = now;
  if (state !== 'pause') {
    t += dt;
    if (state === 'play') { safe -= dt; update(dt); }
    movePrey(dt); moveHunters(dt); moveRare(dt);
    if (state === 'play') Snd.tick_ambient(dt);
    if (rain.visible) {
      rain.position.set(snake.x, -((t * 14) % 5), snake.z);
      flash -= dt; if (flash < -rnd(6, 12)) { flash = .25; Snd.thunder(); }
      hemi.intensity = flash > 0 ? 5 : 1.6;
    }
    if (bannerTime > 0 && (bannerTime -= dt) <= 0) $('banner').style.opacity = 0;
    parts = parts.filter(p => {
      p.life -= dt; p.v.y -= 9 * dt; p.m.position.addScaledVector(p.v, dt);
      if (p.life > 0) return true;
      dispose(p.m); return false;
    });
    flies.position.set(Math.sin(t * .2) * 2, L().snow ? -((t * .8) % 3) : Math.sin(t * .6) * .3, Math.cos(t * .17) * 2);
    strike -= dt;
    shapeSnake(); World.update(dt, t); moveCamera(dt); drawRadar();
    const danger = senses(dt);
    if (state === 'play' || state === 'menu') Snd.playSong(dt, danger);
    bodyMesh.visible = !(safe > 0 && state === 'play' && Math.sin(t * 16) > .6);
    snakeMat.emissive.set(shield > 0 ? '#2ff5d0' : '#ffffff'); snakeMat.emissiveIntensity = shield > 0 ? .9 : .16;
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 80 : 66;
  camera.updateProjectionMatrix();
  if (state === 'pause') renderer.render(scene, camera);
}

function play() {
  try { audio = audio || new AudioContext(); audio.resume(); Snd.init(audio); Snd.mute(muted); } catch (e) {}
  if (state !== 'pause') { state = 'play'; newGame(); Snd.hiss(1.2); }
  state = 'play'; ambient(); $('screen').classList.add('hidden');
}
function togglePause() {
  if (state === 'play') { state = 'pause'; if (audio) audio.suspend(); held.l = held.r = held.f = false; touches.clear(); show('Paused', 'Your snake will wait.', 'Resume'); }
  else if (state === 'pause') play();
}
function toggleView() { viewMode = (viewMode + 1) % 3; camReady = false; if (state === 'play') banner(VIEWS[viewMode]); }

$('play').onclick = play;
$('pause').onclick = e => { e.currentTarget.blur(); togglePause(); };
$('view').onclick = e => { e.currentTarget.blur(); toggleView(); };
$('mute').onclick = e => { muted = !muted; Snd.mute(muted); e.currentTarget.textContent = muted ? '🔇' : '🔊'; e.currentTarget.blur(); };

const keyDir = k => ['ArrowUp', 'w', 'W', 'Shift'].includes(k) ? 'f' : ['ArrowLeft', 'a', 'A'].includes(k) ? 'l' : ['ArrowRight', 'd', 'D'].includes(k) ? 'r' : null;
addEventListener('keydown', e => {
  const k = keyDir(e.key);
  if (k) { e.preventDefault(); held[k] = true; }
  else if (e.key === ' ' || e.key === 'p') { e.preventDefault(); togglePause(); }
  else if (e.key === 'c' || e.key === 'C') toggleView();
  else if (e.key === 'h' || e.key === 'H') Snd.hiss(1.4);
  else if (e.key === 'Enter' && state !== 'play') { e.preventDefault(); play(); }
});
addEventListener('keyup', e => { const k = keyDir(e.key); if (k) held[k] = false; });
$('game').addEventListener('pointerdown', e => touches.set(e.pointerId, e.clientX));
addEventListener('pointermove', e => { if (touches.has(e.pointerId)) touches.set(e.pointerId, e.clientX); });
['pointerup', 'pointercancel'].forEach(n => addEventListener(n, e => touches.delete(e.pointerId)));
addEventListener('blur', () => { held.l = held.r = held.f = false; touches.clear(); });
$('sprint').addEventListener('pointerdown', e => { e.preventDefault(); held.f = true; });
['pointerup', 'pointercancel'].forEach(n => addEventListener(n, () => held.f = false));
let musicOn = true;
$('music').onclick = e => { musicOn = !musicOn; Snd.music(musicOn); e.currentTarget.style.opacity = musicOn ? 1 : .4; e.currentTarget.blur(); };
LEVELS.forEach((l, i) => $('start').add(new Option('Level ' + (i + 1) + ' · ' + l.name, i)));
$('start').onchange = e => { startAt = +e.target.value; level = startAt; newShape(); theme(); buildForest(20); buildExtras(); buildRing(); resetSnake(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') togglePause(); });
addEventListener('resize', resize);

greenery = scene.children.slice(beforeGreen, afterGreen);
// leaves right in front of the lens dissolve, so they never block the snake's view
for (const m of [leafMat, grassMat, ...plantMats]) m.onBeforeCompile = shader => {
  shader.uniforms.uWind = World.wind;
  shader.vertexShader = 'uniform float uWind;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
      float phase = instanceMatrix[3].x * .35 + instanceMatrix[3].z * .27;
      float bend = .03 + .07 * clamp(position.y, 0.0, 1.5);
      transformed.x += sin(uWind * 1.7 + phase) * bend;
      transformed.z += cos(uWind * 1.3 + phase * 1.4) * bend * .7;
    #endif`);
  shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (length(vViewPosition) < 2.6) discard;');
};
resize(); newShape(); theme(); buildForest(20); buildExtras(); buildRing(); resetSnake();
for (let i = 0; i < 7; i++) spawnPrey();
requestAnimationFrame(frame);
