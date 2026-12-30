'use strict';
/* Scenery for each biome, and everything that makes it move.
   Uses helpers and state from game.js, so it only runs when called from there. */
const World = (() => {
  const wind = {value:0};
  let group, M, grounds = {}, movers = [];
  const cache = {};
  const once = (k, make) => cache[k] || (cache[k] = make());
  const shared = g => { g.userData.shared = true; return g; };

  /* ---- geometry helpers ---- */
  function paint(geo, colorAt) {
    const p = geo.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) { const c = colorAt(p.getX(i), p.getY(i), p.getZ(i), i); col.push(c.r, c.g, c.b); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return geo;
  }
  const merge = list => THREE.mergeGeometries(list.map(g => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; }));
  const solid = (geo, hex, vary = .06) => paint(geo, () => C(hex).offsetHSL(0, 0, rnd(-vary, vary)));
  function put(geo, mat, list, shadow) { const m = instanced(geo, mat, list, shadow); scene.remove(m); group.add(m); return m; }
  const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); group.add(m); return m; };
  function spots(n, lo, hi, s0, s1, isSolid, r) {
    const list = [];
    for (let i = 0, tries = 0; i < n && tries < n * 30; tries++) {
      const a = rnd(0, TAU), d = Math.sqrt(rnd(lo * lo, hi * hi)), p = {x:Math.cos(a) * d, z:Math.sin(a) * d};
      if (isSolid && (!inside(p, 3) || inner.some(o => dist(o, p) < 6))) continue;
      const s = rnd(s0, s1), item = {...p, y:-.05, s, ry:rnd(0, TAU), r:(r || .6) * s, shade:rnd(.85, 1.1)};
      list.push(item); if (isSolid) inner.push(item); i++;
    }
    return list;
  }

  /* ---- ground surfaces ---- */
  function groundFor(kind) {
    if (grounds[kind]) return grounds[kind];
    const rep = {sand:[18, 18], snow:[14, 14], lava:[12, 12], mud:[18, 18]}[kind];
    return grounds[kind] = texture(512, (g, n) => {
      const wrap = draw => { for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) { g.save(); g.translate(dx, dy); draw(); g.restore(); } };
      g.fillStyle = grey(kind === 'lava' ? 110 : kind === 'snow' ? 235 : 205); g.fillRect(0, 0, n, n);
      if (kind === 'sand') { // wind ripples: a light crest beside a soft shadow
        for (let y = 0; y < n; y += 32) for (const [off, color, w] of [[0, 'rgba(120,100,80,.22)', 12], [-8, 'rgba(255,255,255,.6)', 6]]) {
          g.strokeStyle = color; g.lineWidth = w; g.beginPath();
          for (let x = 0; x <= n; x += 8) g.lineTo(x, y + off + Math.sin(x / n * TAU * 2 + y / n * TAU) * 9);
          g.stroke();
        }
      }
      for (let i = 0; i < 9000; i++) blob(g, rnd(0, n), rnd(0, n), rnd(.6, 1.8), rnd(.6, 1.8), 0, `rgba(${i % 2 ? '255,255,255' : '70,60,50'},${kind === 'snow' ? .12 : .3})`);
      if (kind === 'snow') for (let i = 0; i < 60; i++) { const x = rnd(0, n), y = rnd(0, n), r = rnd(20, 60); wrap(() => blob(g, x, y, r, r * .6, 0, i % 2 ? 'rgba(150,175,210,.1)' : 'rgba(255,255,255,.25)')); }
      if (kind === 'mud') for (let i = 0; i < 90; i++) { const x = rnd(0, n), y = rnd(0, n), r = rnd(8, 34); wrap(() => { blob(g, x, y, r, r * .7, 0, 'rgba(40,30,20,.25)'); blob(g, x - 3, y - 3, r * .5, r * .2, 0, 'rgba(255,255,255,.18)'); }); }
      if (kind === 'lava') for (let i = 0; i < 70; i++) { // cracked black rock
        let x = rnd(0, n), y = rnd(0, n); const pts = [[x, y]];
        for (let k = 0; k < 5; k++) pts.push([x += rnd(-34, 34), y += rnd(-34, 34)]);
        wrap(() => { g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineWidth = 4; g.beginPath(); pts.forEach(p => g.lineTo(...p)); g.stroke(); });
      }
    }, rep);
  }

  /* ---- shared materials ---- */
  function materials() {
    const v = o => std({vertexColors:true, ...o});
    const sprite = (inner_, outer) => texture(128, g => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, inner_); r.addColorStop(1, outer); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    return {
      plain:v({roughness:.8}), rock:v({roughness:1, flatShading:true}), dune:v({roughness:1}),
      water:std({color:'#3f9fb8', roughness:.08, metalness:.45, transparent:true, opacity:.85}),
      lava:new THREE.MeshBasicMaterial({color:'#ffffff', map:texture(256, (g, n) => {
        g.fillStyle = '#c22a00'; g.fillRect(0, 0, n, n);
        for (let i = 0; i < 260; i++) blob(g, rnd(0, n), rnd(0, n), rnd(4, 20), rnd(3, 12), rnd(0, 3), ['#ff7a00', '#ffcc33', '#5a0e00', '#ff4400'][i % 4]);
      }, [2, 2])}),
      cloud:new THREE.SpriteMaterial({map:sprite('rgba(255,255,255,.95)', 'rgba(255,255,255,0)'), transparent:true, depthWrite:false, fog:false}),
      smoke:new THREE.SpriteMaterial({map:sprite('rgba(70,55,55,.85)', 'rgba(70,55,55,0)'), transparent:true, depthWrite:false, fog:false}),
      sun:new THREE.SpriteMaterial({map:sprite('rgba(255,255,230,1)', 'rgba(255,190,80,0)'), transparent:true, depthWrite:false, fog:false}),
      bird:std({color:'#ffffff', side:THREE.DoubleSide})
    };
  }

  /* ---- desert ---- */
  // a ribbed, rounded stem following a curve, studded with spines
  function cactusStem(points, radius, spiny) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new V3(...p)));
    const ribs = 11, around = ribs * 4, along = spiny ? 24 : 12;
    const geo = new THREE.CylinderGeometry(1, 1, 1, around, along, true), p = geo.attributes.position, col = [], spines = [];
    const frames = curve.computeFrenetFrames(along, false), green = C('#4f7d3a'), dark = C('#27461f'), tip = C('#7ea257');
    for (let i = 0; i < p.count; i++) {
      const u = p.getY(i) + .5, k = Math.round(u * along), a = Math.atan2(p.getZ(i), p.getX(i));
      const ridge = Math.pow(Math.abs(Math.cos(a * ribs / 2)), .6);
      const dome = u > .86 ? Math.sqrt(Math.max(0, 1 - Math.pow((u - .86) / .14, 2))) : 1;
      const r = radius * (.82 + .18 * ridge) * Math.max(.04, dome), mid = curve.getPointAt(Math.min(1, u));
      const out = frames.normals[k].clone().multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[k], Math.sin(a));
      p.setXYZ(i, mid.x + out.x * r, mid.y + out.y * r, mid.z + out.z * r);
      const c = dark.clone().lerp(green, ridge).lerp(tip, Math.max(0, u - .8)); col.push(c.r, c.g, c.b);
      if (spiny && ridge > .99 && k % 3 === 1 && u < .97) spines.push({at:new V3(p.getX(i), p.getY(i), p.getZ(i)), out});
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
    const needles = spines.flatMap(s => [-.6, .6].map(tilt => {
      const n = new THREE.ConeGeometry(.012, .17, 3); n.translate(0, .08, 0);
      const d = s.out.clone().add(new V3(0, tilt, 0)).normalize();
      n.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d)); n.translate(s.at.x, s.at.y, s.at.z);
      return solid(n, '#efe2b4');
    }));
    return [geo, ...needles];
  }
  function flower(x, y, z, hex) {
    return Array.from({length:8}, (_, i) => { const g = new THREE.SphereGeometry(.09, 8, 6); g.scale(.55, .3, 1.3); g.translate(0, 0, .1); g.rotateX(-.55); g.rotateY(i / 8 * TAU); g.translate(x, y, z); return solid(g, hex); })
      .concat(solid(new THREE.SphereGeometry(.07, 8, 6).translate(x, y + .03, z), '#ffd23f'));
  }
  const saguaro = (k, near) => once('saguaro' + k + near, () => {
    const h = 3.6 + k * .5, parts = [...cactusStem([[0, 0, 0], [.03, h * .5, 0], [0, h, 0]], .36, near), ...flower(0, h + .03, 0, '#fff1d0')];
    [[1, h * .36, h * .78], [-1, h * .5, h * .86], [1, h * .55, h * .72]].slice(0, k + 1).forEach(([m, from, to], i) => {
      const turn = i === 2 ? new THREE.Matrix4().makeRotationY(1.6) : new THREE.Matrix4();
      parts.push(...[...cactusStem([[.2 * m, from, 0], [.72 * m, from + .08, 0], [.95 * m, from + .5, 0], [.98 * m, to, 0]], .23, near), ...flower(.98 * m, to + .03, 0, '#fff1d0')].map(g => g.applyMatrix4(turn)));
    });
    return shared(merge(parts));
  });
  const pricklyPear = () => once('pear', () => {
    const parts = [];
    const pad = (x, y, z, s, rz, ry) => {
      const local = [solid(new THREE.SphereGeometry(.42, 18, 14).scale(.8, 1, .2), '#5d8f45', .03)];
      for (let i = 0; i < 16; i++) { const a = rnd(0, TAU), d = Math.sqrt(Math.random()) * .85, face = i % 2 ? 1 : -1; local.push(solid(new THREE.ConeGeometry(.012, .12, 3).rotateX(face * 1.57).translate(Math.cos(a) * d * .3, Math.sin(a) * d * .38, face * .12), '#f1e7bd')); }
      if (y > .9) for (let i = 0; i < 3; i++) local.push(solid(new THREE.SphereGeometry(.085, 8, 8).scale(1, 1.35, 1).translate((i - 1) * .18, .45 - Math.abs(i - 1) * .05, 0), '#c2255c'));
      local.forEach(g => { g.scale(s, s, s); g.rotateZ(rz); g.rotateY(ry); g.translate(x, y, z); parts.push(g); });
    };
    pad(0, .38, 0, 1, 0, 0); pad(-.32, .95, .05, .85, .5, .3); pad(.36, .9, -.05, .9, -.55, -.4); pad(.55, 1.5, 0, .65, -.2, 0); pad(-.5, .35, .3, .75, .9, 1.2);
    return shared(merge(parts));
  });
  const dryBush = () => once('dry', () => shared(merge(Array.from({length:45}, () => {
    const a = new V3(rnd(-.15, .15), 0, rnd(-.15, .15)), b = new V3(rnd(-.7, .7), rnd(.2, .9), rnd(-.7, .7)), d = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(.004, .018, d.length(), 4); g.translate(0, d.length() / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z); return solid(g, '#8a6a42', .12);
  }))));
  const mesa = () => once('mesa', () => {
    const g = new THREE.CylinderGeometry(5, 8, 11, 22, 14), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i), k = 1 + Math.sin(a * 7) * .09 + Math.sin(a * 13 + y) * .06 + (Math.floor(y * .9) % 2) * .07; p.setXYZ(i, p.getX(i) * k, y + 5, p.getZ(i) * k); }
    g.computeVertexNormals();
    return shared(paint(g, (x, y) => C(['#b0603a', '#c97c48', '#9c4f33', '#d79a62'][Math.abs(Math.floor(y * .85 + x * .05)) % 4])));
  });
  // rolling dunes with sharp crests, all round the edge of the desert
  function dunes() {
    const g = new THREE.RingGeometry(ARENA + 8, 130, 144, 30), p = g.attributes.position, offset = rnd(0, 9);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), d = Math.hypot(x, y), a = Math.atan2(y, x);
      const ridge = Math.pow(1 - Math.abs(Math.sin(a * 5 + d * .09 + offset + Math.sin(a * 3) * 1.5)), 2);
      p.setZ(i, ridge * Math.min(1, (d - ARENA - 8) / 18) * (5 + 3 * Math.sin(a * 2 + offset)));
    }
    g.rotateX(-Math.PI / 2); g.computeVertexNormals();
    paint(g, (x, y) => C('#d39a52').lerp(C('#f6d597'), Math.min(1, y / 5)));
    mesh(g, M.dune, 0, -.02, 0).receiveShadow = true;
  }
  function tumbleweeds() {
    const geo = once('tumble', () => { const pts = []; for (let i = 0; i < 160; i++) pts.push(new V3().randomDirection().multiplyScalar(rnd(.35, .65)), new V3().randomDirection().multiplyScalar(rnd(.35, .65))); return shared(new THREE.BufferGeometry().setFromPoints(pts)); });
    const mat = once('tumbleMat', () => new THREE.LineBasicMaterial({color:'#7a5a34'}));
    for (let i = 0; i < 5; i++) {
      const w = new THREE.LineSegments(geo, mat); group.add(w);
      let x = rnd(-30, 30), z = rnd(-30, 30);
      movers.push((dt, t) => { x += dt * 3.2; z += dt * Math.sin(t * .4 + i) * 1.2; if (x > 38) x = -38; w.position.set(x, .6 + Math.abs(Math.sin(t * 3 + i * 2)) * .45, z); w.rotation.z -= dt * 5; });
    }
  }

  /* ---- snow, fire, water ---- */
  const pine = () => once('pine', () => {
    const parts = [solid(new THREE.CylinderGeometry(.18, .36, 3, 9).translate(0, 1.5, 0), '#4a3424')];
    for (let i = 0; i < 9; i++) {
      const r = 2.3 - i * .22, y = 2 + i * .72;
      const cone = new THREE.ConeGeometry(r, 1.35, 22, 3, true), p = cone.attributes.position;
      for (let k = 0; k < p.count; k++) if (p.getY(k) < -.6) { const jag = k % 2 ? 1.18 : .78; p.setXYZ(k, p.getX(k) * jag, p.getY(k) - (k % 2 ? .22 : 0), p.getZ(k) * jag); }
      cone.computeVertexNormals(); cone.rotateY(i * .7); cone.translate(0, y, 0);
      parts.push(paint(cone, (x, yy, z) => Math.hypot(x, z) < r * .5 + rnd(-.25, .25) ? C('#f4f9ff') : C('#1f4a3c').offsetHSL(0, 0, rnd(-.04, .05))));
    }
    return shared(merge(parts));
  });
  const deadTree = () => once('dead', () => {
    const parts = [];
    const grow = (from, dir, len, r, depth) => {
      const to = from.clone().addScaledVector(dir, len), g = new THREE.CylinderGeometry(r * .65, r, len, 7); g.translate(0, len / 2, 0);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), dir)); g.translate(from.x, from.y, from.z); parts.push(solid(g, '#1d1512', .04));
      if (depth) for (let i = 0; i < 3; i++) grow(from.clone().addScaledVector(dir, len * rnd(.6, 1)), dir.clone().add(new V3(rnd(-1, 1), rnd(-.1, .8), rnd(-1, 1))).normalize(), len * .65, r * .5, depth - 1);
    };
    grow(new V3(), new V3(0, 1, 0), 3.4, .42, 3);
    return shared(merge(parts));
  });
  function volcano(cx, cz) {
    const g = new THREE.CylinderGeometry(6, 34, 30, 40, 16, true), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + Math.sin(a * 9 + p.getY(i) * .3) * .08; p.setXYZ(i, p.getX(i) * k, p.getY(i) + 15, p.getZ(i) * k); }
    g.computeVertexNormals();
    paint(g, (x, y, z) => { const s = Math.sin(Math.atan2(z, x) * 6 + Math.sin(y * .45) * 1.3); return s > .955 ? C('#ff6a00') : C('#241a1c').lerp(C('#6a2412'), y / 45); });
    const m = mesh(g, once('volcanoMat', () => new THREE.MeshBasicMaterial({vertexColors:true, fog:false})), cx, -2, cz);
    const crater = mesh(new THREE.CircleGeometry(6, 30).rotateX(-Math.PI / 2), M.lava, m.position.x, 27.5, m.position.z);
    crater.userData.glow = true;
    for (let i = 0; i < 16; i++) {
      const s = new THREE.Sprite(M.smoke); group.add(s);
      movers.push((dt, t) => { const u = (t * .06 + i / 16) % 1; s.position.set(cx + u * 28 + Math.sin(i * 3) * 4, 29 + u * 30, cz); s.scale.setScalar(8 + u * 24); });
    }
  }
  function ponds_(list, mat, rim) {
    list.forEach((o, i) => {
      const shape = new THREE.CircleGeometry(o.r, 48), p = shape.attributes.position;
      for (let k = 1; k < p.count; k++) { const a = Math.atan2(p.getY(k), p.getX(k)), w = 1 + Math.sin(a * 3 + i) * .12 + Math.sin(a * 5 + i * 2) * .08; p.setXY(k, p.getX(k) * w, p.getY(k) * w); }
      shape.rotateX(-Math.PI / 2);
      mesh(shape, mat, o.x, .045 + i * .0005, o.z);
      const bank = shape.clone(); bank.scale(1.14, 1, 1.14);
      mesh(bank, once('bank' + rim, () => std({color:rim, roughness:1})), o.x, .02 + i * .0005, o.z).receiveShadow = true;
    });
  }
  // a winding river made of overlapping pools, so wading slows the snake
  function river() {
    const phase = rnd(0, TAU), list = [];
    for (let x = -ARENA - 6; x <= ARENA + 6; x += 2.4) list.push({x, z:13 + Math.sin(x * .09 + phase) * 7, r:3});
    const flow = once('flow', () => texture(256, (g, n) => {
      g.fillStyle = '#2b88a6'; g.fillRect(0, 0, n, n);
      for (let i = 0; i < 90; i++) blob(g, rnd(20, n - 20), rnd(8, n - 8), rnd(8, 26), rnd(1, 2.5), 0, i % 3 ? '#8fd4e0' : '#e8ffff');
    }, [1.5, 1.5]));
    const mat = once('flowMat', () => std({map:flow, roughness:.1, metalness:.3}));
    movers.push(dt => flow.offset.x = (flow.offset.x - dt * .25) % 1);
    ponds_(list, mat, '#8a7a4c');
    return list;
  }
  function lilies(where, n) {
    if (!where.length) return;
    const pad = once('lily', () => shared(merge([solid(new THREE.CircleGeometry(.55, 20, .35, TAU - .7).rotateX(-Math.PI / 2), '#3f8a35')])));
    const bloom = once('bloom', () => shared(merge(flower(0, .1, 0, '#ff8fc8'))));
    const list = Array.from({length:n}, () => { const o = where[Math.random() * where.length | 0]; return {x:o.x + rnd(-.7, .7) * o.r, y:.08, z:o.z + rnd(-.7, .7) * o.r, ry:rnd(0, TAU), s:rnd(.6, 1.2)}; });
    put(pad, M.plain, list); put(bloom, M.plain, list.filter((_, i) => i % 5 === 0));
    const reed = once('reed', () => shared(merge([...Array.from({length:12}, () => { const h = rnd(.9, 1.8); return solid(new THREE.ConeGeometry(.03, h, 4).translate(0, h / 2, 0).rotateZ(rnd(-.25, .25)).translate(rnd(-.3, .3), 0, rnd(-.3, .3)), '#6f9a3a'); }),
      ...Array.from({length:3}, () => solid(new THREE.CylinderGeometry(.06, .06, .34, 8).translate(rnd(-.2, .2), rnd(1.4, 1.8), rnd(-.2, .2)), '#6b3f1f'))])));
    put(reed, M.plain, Array.from({length:n}, () => { const o = where[Math.random() * where.length | 0], a = rnd(0, TAU); return {x:o.x + Math.cos(a) * o.r * 1.1, y:0, z:o.z + Math.sin(a) * o.r * 1.1, s:rnd(.6, 1.1), ry:a}; }), true);
  }
  function mangroveRoots() {
    const roots = once('roots', () => shared(merge(Array.from({length:11}, (_, i) => {
      const a = i / 11 * TAU + rnd(-.2, .2), d = rnd(1.1, 2.1), h = rnd(.9, 2);
      return solid(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new V3(0, h, 0), new V3(Math.cos(a) * d * .8, h * 1.1, Math.sin(a) * d * .8), new V3(Math.cos(a) * d, -.1, Math.sin(a) * d)), 14, .075, 6), '#4a3a2c');
    }))));
    put(roots, M.plain, inner.map(o => ({x:o.x, y:0, z:o.z, s:o.s, ry:o.ry})), true);
  }

  /* ---- sky and wildlife ---- */
  function sky(l, horizon) {
    const dome = new THREE.SphereGeometry(140, 32, 20), top = C(l.sky).offsetHSL(0, .08, l.night ? -.02 : -.1);
    paint(dome, (x, y) => horizon.clone().lerp(top, Math.min(1, Math.max(0, y / 70))));
    const m = mesh(dome, once('domeMat', () => new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.BackSide, fog:false, depthWrite:false})));
    m.renderOrder = -1; movers.push(() => m.position.set(camera.position.x, 0, camera.position.z));
    const orb = new THREE.Sprite(M.sun); orb.position.set(55, l.name === 'Golden Dusk' ? 18 : 55, -100); orb.scale.setScalar(l.night ? 9 : l.name === 'Golden Dusk' ? 45 : 28);
    if (!l.rain) group.add(orb);
    M.cloud.color.set(l.rain ? '#5a646c' : l.night ? '#34405a' : l.name === 'Golden Dusk' ? '#ffc08a' : '#ffffff');
    const count = l.desert ? 5 : l.rain ? 46 : 18;
    for (let i = 0; i < count; i++) {
      const c = new THREE.Sprite(M.cloud), a = rnd(0, TAU), d = rnd(60, 115), y = rnd(24, 50), s = rnd(18, 40);
      c.scale.set(s, s * .42, 1); group.add(c);
      movers.push((dt, t) => c.position.set(Math.cos(a + t * .006) * d, y, Math.sin(a + t * .006) * d));
    }
    if (l.night) {
      const pts = Array.from({length:500}, () => { const v = new V3().randomDirection().multiplyScalar(130); v.y = Math.abs(v.y) + 8; return v; });
      group.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(pts), once('stars', () => new THREE.PointsMaterial({color:'#fff', size:.6, fog:false}))));
    }
  }
  function flock(n, color, size, height, radius, speed) {
    const wing = once('wing', () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .25, 0, 0, -.2, 1.1, 0, -.1], 3)); g.computeVertexNormals(); return shared(g); });
    const mat = once('bird' + color, () => std({color, side:THREE.DoubleSide}));
    for (let i = 0; i < n; i++) {
      const b = new THREE.Group(), l = new THREE.Mesh(wing, mat), r = new THREE.Mesh(wing, mat); r.scale.x = -1;
      const body = new THREE.Mesh(once('birdBody', () => shared(new THREE.SphereGeometry(.14, 8, 6).scale(1, 1, 2.4))), mat);
      b.add(l, r, body); b.scale.setScalar(size); group.add(b);
      const off = i * .22 + rnd(0, .3), rad = radius + rnd(-3, 3), h = height + rnd(-1.5, 1.5);
      movers.push((dt, t) => {
        const a = t * speed + off; b.position.set(Math.cos(a) * rad, h + Math.sin(t + i) * .6, Math.sin(a) * rad); b.rotation.y = -a;
        const flap = Math.sin(t * (size > 1.5 ? 2 : 9) + i) * (size > 1.5 ? .18 : .7); l.rotation.z = flap; r.rotation.z = -flap;
      });
    }
  }
  // falling leaves, snow, rising embers or blowing sand around the snake
  function drifting(n, color, size, vx, vy, spread) {
    const geo = new THREE.BufferGeometry(), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = rnd(-16, 16); a[i * 3 + 1] = rnd(0, spread); a[i * 3 + 2] = rnd(-16, 16); }
    geo.setAttribute('position', new THREE.BufferAttribute(a, 3));
    const pts = new THREE.Points(geo, once('drift' + color, () => new THREE.PointsMaterial({color, size, map:dotTex, alphaTest:.3, transparent:true})));
    pts.frustumCulled = false; group.add(pts);
    movers.push((dt, t) => {
      for (let i = 0; i < n; i++) {
        let x = a[i * 3] + (vx + Math.sin(t * 1.4 + i)) * dt * .8, y = a[i * 3 + 1] + vy * dt, z = a[i * 3 + 2] + Math.cos(t + i) * dt * .5;
        if (y < 0) y += spread; if (y > spread) y -= spread; if (x > 16) x -= 32; if (x < -16) x += 32;
        a[i * 3] = x; a[i * 3 + 1] = y; a[i * 3 + 2] = z;
      }
      pts.position.set(snake.x, 0, snake.z); geo.attributes.position.needsUpdate = true;
    });
  }

  /* ---- put a biome together ---- */
  function clear() {
    if (group) {
      scene.remove(group);
      group.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh || o.isPoints) { if (!o.geometry.userData.shared) o.geometry.dispose(); } });
    }
    group = new THREE.Group(); scene.add(group); movers = [];
  }
  // true when the biome brings its own trees, so the broadleaf forest is not wanted
  const ownTrees = l => !!(l.desert || l.snow || l.ember);
  function build(l) {
    M = M || materials(); clear();
    groundMat.map = l.desert ? groundFor('sand') : l.snow ? groundFor('snow') : l.ember ? groundFor('lava') : l.rain || l.night ? groundFor('mud') : groundTex;
    groundMat.needsUpdate = true;
    sky(l, scene.background.clone());
    ponds.length = 0;
    const pools = (n, lo, hi) => Array.from({length:n}, () => { const a = rnd(0, TAU), d = rnd(8, R); return {x:Math.cos(a) * d, z:Math.sin(a) * d, r:rnd(lo, hi)}; });
    if (l.desert) {
      for (let k = 0; k < 3; k++) { put(saguaro(k, true), M.plain, spots(4, 9, ARENA, .8, 1.15, true, .5), true); put(saguaro(k, false), M.plain, spots(9, ARENA + 2, ARENA + 24, .9, 1.7)); }
      put(pricklyPear(), M.plain, spots(7, 8, ARENA, .7, 1.1, true, .8), true);
      put(pricklyPear(), M.plain, spots(30, ARENA, ARENA + 16, .8, 1.5), true);
      put(dryBush(), M.plain, spots(150, 4, ARENA + 14, .4, 1.2), true);
      put(mesa(), M.rock, Array.from({length:9}, (_, i) => ({x:Math.cos(i * .72) * rnd(72, 92), y:-.5, z:Math.sin(i * .72) * rnd(72, 92), s:rnd(.7, 1.5), ry:rnd(0, TAU)})));
      dunes(); tumbleweeds(); flock(4, '#3a2a20', 1.9, 15, 17, .22); drifting(220, '#f3d49a', .06, 5, -.15, 3);
      const oasis = pools(1, 4, 5); ponds.push(...oasis); ponds_(oasis, M.water, '#8f9a4a'); lilies(oasis, 14);
    } else if (l.snow) {
      put(pine(), M.plain, spots(16, 9, ARENA, .8, 1.15, true, .65), true);
      put(pine(), M.plain, spots(150, ARENA + 1, ARENA + 24, .9, 1.8), true);
      put(dryBush(), M.plain, spots(70, 4, ARENA, .3, .8));
      const ice = pools(4, 3, 6); ponds.push(...ice); ponds_(ice, once('ice', () => std({color:'#a8d8ee', roughness:.05, metalness:.55})), '#e8f4ff');
      drifting(700, '#ffffff', .09, .6, -1.5, 9); flock(5, '#40485a', .7, 12, 20, .35);
    } else if (l.ember) {
      put(deadTree(), M.plain, spots(14, 9, ARENA, .7, 1.1, true, .55), true);
      put(deadTree(), M.plain, spots(80, ARENA + 1, ARENA + 22, .9, 1.7), true);
      put(mesa(), once('basalt', () => std({color:'#2a2022', roughness:1, flatShading:true})), Array.from({length:8}, (_, i) => ({x:Math.cos(i * .8) * 68, y:-4, z:Math.sin(i * .8) * 68, s:rnd(.4, .9), ry:rnd(0, TAU)})));
      const lava = pools(6, 1.6, 3.4); ponds.push(...lava); ponds_(lava, M.lava, '#140b0a');
      movers.push(dt => M.lava.map.offset.x = (M.lava.map.offset.x + dt * .03) % 1);
      volcano(-15, -100); volcano(30, 105); volcano(105, -10); drifting(320, '#ff8a20', .09, .5, 1.1, 8);
    } else {
      if (l.name === 'Riverside') { const water = river(); ponds.push(...water); lilies(water, 60); }
      else if (l.ponds) { const water = pools(l.ponds, 1.8, 4); ponds.push(...water); ponds_(water, M.water, l.night ? '#1c241a' : '#4a3c24'); lilies(water, l.ponds * 5); }
      if (l.name === 'Mangrove Night') mangroveRoots();
      if (l.name === 'Bamboo Grove') drifting(160, '#c8d860', .11, 1.2, -.7, 7);
      else if (!l.rain && !l.night) drifting(110, l.name === 'Golden Dusk' ? '#e88a20' : '#7aa83a', .12, .7, -.6, 7);
      if (!l.rain && !l.night) flock(7, l.name === 'Golden Dusk' ? '#3a1d14' : '#e0402a', .55, 9, 19, .32);
    }
  }
  function update(dt, t) { wind.value = t; movers.forEach(m => m(dt, t)); }
  return {build, update, ownTrees, wind};
})();
