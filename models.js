'use strict';
/* Creatures and plants. Loaded before game.js and called from it, so the helpers
   (std, texture, blob, ball, limb, at, rnd, instanced) come from game.js. */

/* ---- smooth organic surfaces: blend simple shapes, then skin them (surface nets) ---- */
// a shape is [ax,ay,az, ra, bx,by,bz, rb]: a rounded cone from a to b
function skin(shapes, cell, blendK, colorAt) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const s of shapes) for (let i = 0; i < 3; i++) {
    lo[i] = Math.min(lo[i], s[i] - s[3], s[i + 4] - s[7]); hi[i] = Math.max(hi[i], s[i] + s[3], s[i + 4] + s[7]);
  }
  for (let i = 0; i < 3; i++) { lo[i] -= cell * 2; hi[i] += cell * 2; }
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 1);
  const field = (x, y, z) => {
    let d = 1e9;
    for (const s of shapes) {
      const dx = s[4] - s[0], dy = s[5] - s[1], dz = s[6] - s[2], l = dx * dx + dy * dy + dz * dz;
      let h = l ? ((x - s[0]) * dx + (y - s[1]) * dy + (z - s[2]) * dz) / l : 0;
      h = h < 0 ? 0 : h > 1 ? 1 : h;
      const e = Math.hypot(x - s[0] - dx * h, y - s[1] - dy * h, z - s[2] - dz * h) - s[3] - (s[7] - s[3]) * h;
      const k = Math.min(blendK, s[3] * .8, s[7] * 1.6), m = Math.max(k - Math.abs(d - e), 0) / (k || 1);
      d = Math.min(d, e) - m * m * k * .25;
    }
    return d;
  };
  const id = (i, j, k) => i + n[0] * (j + n[1] * k);
  const val = new Float32Array(n[0] * n[1] * n[2]), vert = new Int32Array(val.length).fill(-1);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++)
    val[id(i, j, k)] = field(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const pos = [], col = [], nor = [], idx = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const c = [];
    for (let m = 0; m < 8; m++) c.push(val[id(i + (m & 1), j + (m >> 1 & 1), k + (m >> 2))]);
    let x = 0, y = 0, z = 0, count = 0;
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) {
      const b = a | bit;
      if (a & bit || (c[a] < 0) === (c[b] < 0)) continue;
      const f = c[a] / (c[a] - c[b]);
      x += (a & 1) + ((b & 1) - (a & 1)) * f; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * f; z += (a >> 2) + ((b >> 2) - (a >> 2)) * f; count++;
    }
    if (!count) continue;
    const p = [lo[0] + (i + x / count) * cell, lo[1] + (j + y / count) * cell, lo[2] + (k + z / count) * cell];
    const e = cell * .5;
    const g = [field(p[0] + e, p[1], p[2]) - field(p[0] - e, p[1], p[2]), field(p[0], p[1] + e, p[2]) - field(p[0], p[1] - e, p[2]), field(p[0], p[1], p[2] + e) - field(p[0], p[1], p[2] - e)];
    const gl = Math.hypot(...g) || 1, normal = g.map(v => v / gl);
    vert[id(i, j, k)] = pos.length / 3;
    pos.push(...p); nor.push(...normal);
    const color = colorAt(p, normal); col.push(color.r, color.g, color.b);
  }
  // join neighbouring cells wherever the surface crosses a grid edge
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const here = val[id(i, j, k)] < 0;
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach((d, axis) => {
      if (here === (val[id(i + d[0], j + d[1], k + d[2])] < 0)) return;
      const u = [[0, 1, 0], [0, 0, 1], [1, 0, 0]][axis], v = [[0, 0, 1], [1, 0, 0], [0, 1, 0]][axis];
      const q = [[1, 1], [0, 1], [0, 0], [1, 0]].map(([a, b]) => vert[id(i - u[0] * a - v[0] * b, j - u[1] * a - v[1] * b, k - u[2] * a - v[2] * b)]);
      if (q.includes(-1)) return;
      const t = here ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      t.forEach(m => idx.push(q[m]));
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  return geo;
}
const noise3 = (x, y, z) => (Math.sin(x * 17 + Math.sin(z * 11) * 2) + Math.sin(y * 19 + Math.sin(x * 13) * 2) + Math.sin(z * 15 + Math.sin(y * 9) * 2)) / 3;
const C = hex => new THREE.Color(hex);
const keep = o => { o.userData.shared = true; return o; }; // never disposed

/* ---- frogs: three real-world kinds ---- */
const FROGS = [
  {back:'#2fae2a', dark:'#1d7a22', belly:'#f1ecd0', foot:'#f0811a', flank:'#2456c8', eye:'#e0261c', spots:.9},  // red-eyed tree frog
  {back:'#6d7d24', dark:'#2c3410', belly:'#ddd7a0', foot:'#8a8438', flank:'#8f9440', eye:'#d9a514', spots:.38}, // bullfrog
  {back:'#4f9430', dark:'#142408', belly:'#e8e6c4', foot:'#9aa050', flank:'#b9b25a', eye:'#c9971c', spots:.22}  // leopard frog
];
const frogCache = [];
function frogGeometry(v) {
  if (frogCache[v]) return frogCache[v];
  const f = FROGS[v], s = [];
  const add = (a, ra, b, rb) => s.push([...a, ra, ...b, rb]);
  add([0, .36, -.34], .2, [0, .47, .16], .3);                 // rump to chest
  add([0, .5, .2], .27, [0, .52, .62], .13);                  // head to snout
  add([0, .37, .12], .25, [0, .37, .4], .18);                 // belly and jaw
  for (const m of [-1, 1]) {
    add([.17 * m, .62, .38], .13, [.2 * m, .64, .42], .12);   // eye mounds
    // folded hind leg: thigh, shin, long foot, toes
    add([.16 * m, .33, -.32], .16, [.56 * m, .36, .06], .09);
    add([.56 * m, .36, .06], .09, [.4 * m, .14, -.46], .058);
    add([.4 * m, .14, -.46], .058, [.66 * m, .055, -.16], .04);
    [[.98, -.14], [.95, .06], [.82, .18], [.68, .2]].forEach(([x, z]) => {
      add([.66 * m, .05, -.16], .034, [x * m, .035, z], .022); add([x * m, .035, z], .036, [x * m, .035, z], .036);
    });
    // front leg and fingers
    add([.2 * m, .4, .24], .095, [.4 * m, .23, .3], .062);
    add([.4 * m, .23, .3], .062, [.36 * m, .06, .56], .042);
    [[.55, .6], [.5, .74], [.38, .8], [.24, .74]].forEach(([x, z]) => {
      add([.36 * m, .05, .56], .03, [x * m, .032, z], .02); add([x * m, .032, z], .033, [x * m, .032, z], .033);
    });
  }
  const back = C(f.back), dark = C(f.dark), belly = C(f.belly), foot = C(f.foot), flank = C(f.flank);
  return frogCache[v] = keep(skin(s, .027, .09, (p, n) => {
    const [x, y, z] = p, ax = Math.abs(x), c = back.clone();
    if (noise3(x * .8, y * .8, z * .8) > f.spots) c.lerp(dark, .85);
    else c.offsetHSL(0, 0, noise3(x * 3, y * 3, z * 3) * .035);
    if (v > 0 && ax > .4 && Math.sin((x + z) * 26) > .55) c.lerp(dark, .7);          // banded legs
    if (ax > .1 && ax < .15 && y > .52 && z < .3) c.lerp(belly, .45);                // back ridges
    if (ax > .2 && ax < .36 && y < .46 && y > .24 && z > -.2 && z < .2) c.lerp(flank, .8);
    if (n[1] < .05 && ax < .34 && y < .5) c.lerp(belly, Math.min(1, (.05 - n[1]) * 2.5));
    if (y < .09 || (v === 0 && ax > .66)) c.lerp(foot, .9);
    if (Math.abs(y - .47) < .012 && z > .3 && ax < .25) c.multiplyScalar(.3);        // mouth line
    return c;
  }));
}
function makeFrog() {
  const v = Math.random() * 3 | 0, f = FROGS[v], g = new THREE.Group();
  const body = new THREE.Mesh(frogGeometry(v), new THREE.MeshPhysicalMaterial({vertexColors:true, roughness:.42, clearcoat:.6, clearcoatRoughness:.3}));
  body.castShadow = body.receiveShadow = true; g.add(body);
  const iris = std({color:f.eye, roughness:.08, emissive:f.eye, emissiveIntensity:.18}), black = std({color:'#050505', roughness:.05});
  const lid = std({color:f.back, roughness:.45}), shine = new THREE.MeshBasicMaterial({color:'#fff'});
  for (const m of [-1, 1]) {
    g.add(at(ball(.105, iris), .25 * m, .69, .47));
    const pupil = at(ball(.05, black, v === 0 ? .5 : 1.25, v === 0 ? 1.5 : .65, .7), .305 * m, .695, .535); pupil.rotation.y = .6 * m; g.add(pupil);
    g.add(at(ball(.016, shine), .325 * m, .73, .57));
    const top = new THREE.Mesh(new THREE.SphereGeometry(.115, 18, 8, 0, TAU, 0, 1.05), lid); top.position.set(.25 * m, .69, .47); top.rotation.z = -.35 * m; g.add(top);
    g.add(at(ball(.015, black), .06 * m, .57, .74));
    g.add(at(ball(.065, std({color:f.dark, roughness:.3}), .4, 1, 1), .29 * m, .55, .26)); // ear drum
  }
  const throat = at(ball(.17, std({color:f.belly, roughness:.45}), 1.15, .75, 1), 0, .37, .44); g.add(throat);
  g.userData.throat = throat;
  return g;
}

/* ---- lizard, for the dry biomes ---- */
let lizardGeo;
function makeLizard() {
  if (!lizardGeo) {
    const s = [], add = (a, ra, b, rb) => s.push([...a, ra, ...b, rb]);
    add([0, .22, -.3], .18, [0, .24, .22], .17); add([0, .24, .22], .13, [0, .33, .5], .15); add([0, .33, .5], .15, [0, .3, .82], .045);
    add([0, .2, -.3], .14, [.12, .1, -.85], .07); add([.12, .1, -.85], .07, [-.1, .05, -1.35], .035); add([-.1, .05, -1.35], .035, [.05, .03, -1.7], .016);
    for (const m of [-1, 1]) for (const [z, fwd] of [[.18, .2], [-.28, -.12]]) {
      add([.12 * m, .2, z], .07, [.44 * m, .22, z + fwd * .3], .048); add([.44 * m, .22, z + fwd * .3], .048, [.52 * m, .04, z + fwd], .03);
      for (const k of [-1, 0, 1]) add([.52 * m, .035, z + fwd], .022, [(.62 + .03 * k) * m, .02, z + fwd + .1 * k + .05], .012);
    }
    const tan = C('#c09552'), band = C('#5a3d1e'), pale = C('#ead9ac');
    lizardGeo = keep(skin(s, .022, .07, (p, n) => {
      const c = tan.clone().offsetHSL(0, 0, noise3(p[0] * 4, p[1] * 4, p[2] * 4) * .08);
      if (Math.sin(p[2] * 17) > .55 && n[1] > .1) c.lerp(band, .8);
      if (n[1] < -.1) c.lerp(pale, .8);
      return c;
    }));
  }
  const g = new THREE.Group(), body = new THREE.Mesh(lizardGeo, std({vertexColors:true, roughness:.6})); body.castShadow = true; g.add(body);
  for (const m of [-1, 1]) g.add(at(ball(.04, std({color:'#0a0a0a', roughness:.05})), .11 * m, .4, .58));
  return g;
}

/* ---- mouse ---- */
let mouseGeo;
function makeMouse() {
  if (!mouseGeo) {
    const s = [], add = (a, ra, b, rb) => s.push([...a, ra, ...b, rb]);
    add([0, .34, -.3], .29, [0, .33, .08], .24);
    add([0, .36, .12], .22, [0, .38, .4], .17);
    add([0, .38, .4], .17, [0, .33, .72], .045);
    for (const m of [-1, 1]) {
      add([.19 * m, .25, -.28], .14, [.24 * m, .09, -.12], .06);
      add([.24 * m, .09, -.12], .045, [.26 * m, .03, .06], .025);
      add([.13 * m, .24, .24], .08, [.16 * m, .05, .36], .032);
      for (const k of [-1, 0, 1]) { add([.16 * m, .04, .36], .022, [(.16 + .05 * k) * m, .025, .47], .012); add([.26 * m, .03, .06], .022, [(.27 + .06 * k) * m, .02, .18], .012); }
    }
    const fur = C('#7d6552'), under = C('#cdbfae'), pink = C('#d9958f');
    mouseGeo = keep(skin(s, .022, .1, (p, n) => {
      const c = fur.clone().offsetHSL(0, 0, noise3(p[0] * 5, p[1] * 5, p[2] * 5) * .07);
      if (p[1] > .48) c.multiplyScalar(.8);
      if (n[1] < 0) c.lerp(under, Math.min(1, -n[1] * 1.6));
      if (p[1] < .08 || p[2] > .69) c.lerp(pink, .9);
      return c;
    }));
  }
  const g = new THREE.Group();
  const body = new THREE.Mesh(mouseGeo, std({vertexColors:true, roughness:.95})); body.castShadow = true; g.add(body);
  const pink = std({color:'#d9958f', side:THREE.DoubleSide, roughness:.7}), fur = std({color:'#6d5646', side:THREE.DoubleSide, roughness:.95});
  const black = std({color:'#080808', roughness:.05}), hair = new THREE.LineBasicMaterial({color:'#e8e0d4', transparent:true, opacity:.75});
  for (const m of [-1, 1]) {
    const ear = new THREE.Group();
    const outer = new THREE.Mesh(new THREE.SphereGeometry(.15, 18, 10, 0, TAU, 0, 1.15), fur); outer.rotation.x = -Math.PI / 2; outer.position.z = .11;
    ear.add(outer, at(ball(.105, pink, 1, 1.1, .12), 0, 0, -.015));
    ear.position.set(.17 * m, .58, .3); ear.rotation.y = .5 * m; g.add(ear);
    g.add(at(ball(.047, black), .13 * m, .46, .52), at(ball(.012, new THREE.MeshBasicMaterial({color:'#fff'})), .155 * m, .48, .55));
    for (let k = 0; k < 4; k++) g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V3(.04 * m, .34, .66), new V3(.32 * m, .3 + k * .05, .74 - k * .04)]), hair));
  }
  g.add(at(ball(.035, std({color:'#e58b90', roughness:.3})), 0, .33, .76));
  const curve = new THREE.CatmullRomCurve3([new V3(0, .26, -.55), new V3(.14, .08, -.85), new V3(-.12, .04, -1.15), new V3(.08, .03, -1.5)]);
  const tail = new THREE.TubeGeometry(curve, 30, .04, 7), pos = tail.attributes.position;
  for (let i = 0; i <= 30; i++) { // taper to the tip
    const mid = curve.getPointAt(i / 30), k = 1 - i / 34;
    for (let j = 0; j <= 7; j++) { const n = i * 8 + j; pos.setXYZ(n, mid.x + (pos.getX(n) - mid.x) * k, mid.y + (pos.getY(n) - mid.y) * k, mid.z + (pos.getZ(n) - mid.z) * k); }
  }
  g.add(new THREE.Mesh(tail, pink));
  return g;
}

/* ---- butterflies with painted wings ---- */
const WINGS = [
  {inner:'#ffb01f', outer:'#e8620c', edge:'#120a06'},  // monarch
  {inner:'#7fe3ff', outer:'#0b5fe0', edge:'#05070f'},  // blue morpho
  {inner:'#fff06a', outer:'#f2c40f', edge:'#14100a'}   // swallowtail
];
const wingCache = [];
function wingTexture(v) {
  if (wingCache[v]) return wingCache[v];
  const w = WINGS[v];
  return wingCache[v] = keep(texture(512, (g, n) => {
    const fore = () => { g.beginPath(); g.moveTo(8, 236); g.bezierCurveTo(90, 90, 300, 4, 490, 26); g.bezierCurveTo(516, 80, 450, 190, 380, 262); g.bezierCurveTo(270, 290, 110, 270, 8, 262); g.closePath(); };
    const hind = () => { g.beginPath(); g.moveTo(8, 254); g.bezierCurveTo(160, 240, 370, 260, 384, 342); g.bezierCurveTo(390, 420, 300, 490, 214, 472); g.bezierCurveTo(196, 508, 160, 512, 152, 462); g.bezierCurveTo(80, 430, 24, 340, 8, 270); g.closePath(); };
    for (const [path, tips] of [[hind, [[370, 300], [384, 370], [340, 450], [240, 470], [130, 440], [60, 370]]], [fore, [[470, 30], [490, 70], [450, 160], [390, 250], [290, 272], [170, 270]]]]) {
      g.save(); path(); g.clip();
      const fill = g.createRadialGradient(20, 252, 10, 20, 252, 440); fill.addColorStop(0, w.inner); fill.addColorStop(1, w.outer);
      g.fillStyle = fill; g.fillRect(0, 0, n, n);
      g.strokeStyle = w.edge; g.lineCap = 'round';
      for (const [x, y] of tips) { // veins
        g.lineWidth = 5; g.beginPath(); g.moveTo(14, 252); g.quadraticCurveTo(x * .45, y * .7 + 70, x, y); g.stroke();
        g.lineWidth = 3; g.beginPath(); g.moveTo(x * .55, y * .66 + 85); g.lineTo(x * .85, y + 25); g.stroke();
      }
      if (v === 2) for (let i = 0; i < 4; i++) { g.lineWidth = 17; g.beginPath(); g.moveTo(90 + i * 85, 0); g.lineTo(50 + i * 90, 215 - i * 12); g.stroke(); }
      g.lineWidth = 58; path(); g.stroke();
      g.restore(); g.save(); path(); g.clip();
      for (let i = 0; i < tips.length - 1; i++) for (let k = .15; k < 1; k += .28) {
        const x = tips[i][0] + (tips[i + 1][0] - tips[i][0]) * k, y = tips[i][1] + (tips[i + 1][1] - tips[i][1]) * k;
        blob(g, x + (20 - x) * .035, y + (252 - y) * .06, 5.5, 5.5, 0, '#fff');
      }
      g.restore();
    }
  }));
}
function makeButterfly() {
  const v = Math.random() * 3 | 0, map = wingTexture(v), g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({map, alphaTest:.5, side:THREE.DoubleSide, roughness:.6, emissive:'#fff', emissiveMap:map, emissiveIntensity:.28});
  g.userData.wings = [-1, 1].map(m => {
    const plane = new THREE.PlaneGeometry(1.05, 1.05); plane.translate(.525, 0, 0); plane.rotateX(Math.PI / 2);
    const pivot = new THREE.Group(), wing = new THREE.Mesh(plane, mat);
    wing.scale.x = m; wing.castShadow = true; pivot.add(wing); g.add(pivot); return pivot;
  });
  const dark = std({color:'#17100c', roughness:.8});
  g.add(at(ball(.075, dark, 1, 1, 1.6), 0, 0, .08), at(ball(.06, dark, 1, 1, 3.2), 0, -.01, -.19), at(ball(.065, dark), 0, .01, .25));
  for (const m of [-1, 1]) { const tip = new V3(.22 * m, .2, .6); g.add(limb(new V3(.02 * m, .05, .28), tip, .008, .006, dark), at(ball(.022, dark), tip.x, tip.y, tip.z)); }
  return g;
}

/* ---- plants ---- */
const plantMats = []; // tinted to suit each level
// a leaf that rises from the ground and arches over
function arched(width, length, rise, droop, angle, lift) {
  const geo = new THREE.PlaneGeometry(width, 1, 4, 10), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getY(i) + .5, x = p.getX(i);
    p.setXYZ(i, x, lift + Math.sin(u * Math.PI * .72) * rise - u * u * droop + Math.abs(x) * .35, u * length);
  }
  geo.rotateY(angle); geo.computeVertexNormals(); return geo;
}
const lumpy = (geos) => THREE.mergeGeometries(geos);
function buildPlants(mat) {
  const fernTex = texture(512, (g, n) => {
    g.strokeStyle = '#b9b9b9'; g.lineWidth = 7; g.beginPath(); g.moveTo(n / 2, n); g.lineTo(n / 2, 20); g.stroke();
    for (let y = n - 30; y > 30; y -= 21) {
      const len = Math.sin(Math.PI * Math.min(.92, (n - y) / n * .85 + .1)) * 235;
      for (const m of [-1, 1]) for (let k = 14; k < len; k += 17) blob(g, n / 2 + m * k, y - k * .28, 14, 9 * (1 - k / len * .6), -.35 * m, grey(rnd(185, 250) | 0));
    }
  });
  const broadTex = texture(512, (g, n) => {
    g.save(); g.beginPath(); g.moveTo(256, 4); g.bezierCurveTo(430, 110, 530, 360, 380, 480); g.bezierCurveTo(320, 520, 270, 470, 256, 430);
    g.bezierCurveTo(242, 470, 192, 520, 132, 480); g.bezierCurveTo(-18, 360, 82, 110, 256, 4); g.clip();
    g.fillStyle = grey(200); g.fillRect(0, 0, n, n);
    for (let i = 0; i < 1800; i++) blob(g, rnd(0, n), rnd(0, n), rnd(2, 7), rnd(2, 7), 0, `rgba(${i % 2 ? '255,255,255' : '90,90,90'},.16)`);
    g.strokeStyle = '#f4f4f4'; g.lineCap = 'round'; g.lineWidth = 9; g.beginPath(); g.moveTo(256, 500); g.lineTo(256, 10); g.stroke();
    g.lineWidth = 4;
    for (let y = 440; y > 60; y -= 55) for (const m of [-1, 1]) { g.beginPath(); g.moveTo(256, y); g.quadraticCurveTo(256 + 110 * m, y - 30, 256 + 230 * m, y - 130); g.stroke(); }
    g.restore();
  });
  const leafy = map => new THREE.MeshStandardMaterial({map, alphaTest:.45, side:THREE.DoubleSide, roughness:.6});
  const fernMat = leafy(fernTex), broadMat = leafy(broadTex);
  plantMats.push(fernMat, broadMat);
  const clearing = (n, s0, s1) => Array.from({length:n}, () => {
    const a = rnd(0, TAU), d = 3 + Math.sqrt(Math.random()) * (ARENA + 3);
    return {x:Math.cos(a) * d, y:0, z:Math.sin(a) * d, ry:rnd(0, TAU), s:rnd(s0, s1), shade:rnd(.7, 1.15)};
  });
  const fern = lumpy(Array.from({length:9}, (_, i) => arched(.6, rnd(1.1, 1.6), rnd(.6, 1), rnd(.25, .5), i / 9 * TAU + rnd(-.25, .25), 0)));
  instanced(fern, fernMat, clearing(130, .45, 1));
  const stems = [], blades = [];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU + rnd(-.3, .3), h = rnd(.45, .95), out = rnd(.18, .35), len = rnd(.65, .95);
    stems.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new V3(0, 0, 0), new V3(0, h, 0), new V3(Math.sin(a) * out, h, Math.cos(a) * out)), 8, .022, 5));
    const leaf = arched(len * .85, len, .14, .32, 0, 0); leaf.translate(0, h, out); leaf.rotateY(a); blades.push(leaf);
  }
  const broad = clearing(75, .5, 1.15);
  instanced(lumpy(blades), broadMat, broad, true);
  const stemMat = std({color:'#3f6b24'});
  instanced(lumpy(stems), stemMat, broad);
  const grassGeo = lumpy(Array.from({length:9}, () => {
    const b = new THREE.PlaneGeometry(.055, 1, 1, 5), p = b.attributes.position, h = rnd(.35, .8), bend = rnd(.1, .4);
    for (let i = 0; i < p.count; i++) { const u = p.getY(i) + .5; p.setXYZ(i, p.getX(i) * (1 - u), u * h, u * u * bend); }
    b.rotateY(rnd(0, TAU)); b.translate(rnd(-.2, .2), 0, rnd(-.2, .2)); b.computeVertexNormals(); return b;
  }));
  instanced(grassGeo, mat, clearing(1300, .55, 1.2));
  // flowers on stems: orchids and hibiscus colours
  const flowers = clearing(90, .6, 1.2);
  const petals = lumpy([0, 1, 2, 3, 4].map(i => { const p = new THREE.SphereGeometry(.1, 10, 6); p.scale(.75, .18, 1.25); p.translate(0, 0, .12); p.rotateX(-.45); p.rotateY(i / 5 * TAU); p.translate(0, .62, 0); return p; }));
  [['#ff3d77', 0], ['#ffb31a', 30], ['#e9e4ff', 60]].forEach(([color, from]) => instanced(petals, std({color, roughness:.5, emissive:color, emissiveIntensity:.12}), flowers.slice(from, from + 30), true));
  const stalk = new THREE.CylinderGeometry(.015, .022, .62, 5); stalk.translate(0, .31, 0);
  instanced(stalk, stemMat, flowers);
  const pollen = new THREE.SphereGeometry(.045, 8, 6); pollen.translate(0, .66, 0);
  instanced(pollen, std({color:'#ffe14d'}), flowers);
}
