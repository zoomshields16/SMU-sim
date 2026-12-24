// The parts of campus that need more than a plain block or a green square:
// the track, sports fields, Doak Walker Plaza, the church, fountains and the flagpole.
import * as THREE from './vendor/three.module.min.js';

export const PLAZA = { x: 122.3, z: 352, r: 23.5 };
const CHURCH = 'Highland Park United Methodist Church';

const inside = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };

// Corrections to the map data, made before anything is drawn.
export function fixData(data) {
  const heights = { [CHURCH]: 13, 'George W. Bush Presidential Center': 14 };
  for (const b of data.buildings) if (heights[b.n]) b.h = heights[b.n];
  const pitches = data.areas.filter(a => a.k === 'pitch');
  data.trees = data.trees.filter(([x, z]) => Math.hypot(x - PLAZA.x, z - PLAZA.z) > PLAZA.r + 3 && !pitches.some(a => inside(x, z, a.p)));
}

export function buildCampus({ scene, data, flat, quads, add, solid, tex, poolT, tickers }) {
  const line = '#e9e4d6', yellow = solid(0xe0b53a), stone = solid(0xcfc4ab), bronze = solid(0x7a5230, { roughness: .45, metalness: .35 });
  const box = p => { const xs = p.map(q => q[0]), zs = p.map(q => q[1]); return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]; };
  const shape = pts => new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const sheet = (s, order, color, map = null) => { const g = new THREE.ShapeGeometry(s, 32); g.rotateX(-Math.PI / 2); return flat(g, map, order, color); };

  // Finds the middle, size and direction of a field, so markings can be drawn along it. `at(a, b)` is a point a along and b across.
  function frame(p) {
    let c, u, L, W;
    if (p.length === 4) {
      c = [0, 1].map(k => p.reduce((s, q) => s + q[k], 0) / 4);
      const e = [[p[1][0] - p[0][0], p[1][1] - p[0][1]], [p[2][0] - p[1][0], p[2][1] - p[1][1]]].sort((a, b) => Math.hypot(...b) - Math.hypot(...a));
      [L, W] = e.map(d => Math.hypot(...d)); u = [e[0][0] / L, e[0][1] / L];
    } else {
      const [x0, x1, z0, z1] = box(p), wide = x1 - x0 > z1 - z0; c = [(x0 + x1) / 2, (z0 + z1) / 2]; u = wide ? [1, 0] : [0, 1]; L = Math.max(x1 - x0, z1 - z0); W = Math.min(x1 - x0, z1 - z0);
    }
    return { L, W, yaw: Math.atan2(u[0], u[1]), at: (a, b, y = 0) => [c[0] + u[0] * a - u[1] * b, y, c[1] + u[1] * a + u[0] * b] };
  }
  const paint = (f, L, W, map, order = -13, a = 0, b = 0) => { map.repeat.set(1, 1); return flat(quads([[f.at(a - L / 2, b - W / 2), f.at(a + L / 2, b - W / 2), f.at(a + L / 2, b + W / 2), f.at(a - L / 2, b + W / 2), [[0, 1], [1, 1], [1, 0], [0, 0]]]]), map, order); };
  const bar = (w, h, l, mat, [x, y, z], yaw) => { const m = add(new THREE.BoxGeometry(w, h, l), mat, x, y, z); m.rotation.y = yaw; return m; };

  // ---------- fields ----------
  // Every drawing is made lying on its side, with the long way across the canvas. `u` is one meter.
  const court = (long, wide, size, draw) => tex(size, (g, s) => { const h = Math.round(s * wide / long); g.canvas.height = h; g.lineWidth = Math.max(1, s / 400); g.strokeStyle = line; draw(g, s, h, s / long); });
  const footballT = court(109.7, 48.8, 2560, (g, w, h) => {
    const yd = w / 120;
    for (let i = 0; i < 24; i++) { g.fillStyle = i % 2 ? '#5f8040' : '#688a47'; g.fillRect(i * yd * 5, 0, yd * 5 + 1, h); }
    g.strokeRect(1, 1, w - 2, h - 2); g.fillStyle = line;
    for (let i = 0; i <= 20; i++) g.fillRect(Math.round(yd * (10 + i * 5)), 0, i % 20 ? 1 : 2, h);
    for (let i = 1; i < 100; i++) for (const y of [.02, .375, .61, .965]) g.fillRect(Math.round(yd * (10 + i)), h * y, 1, 3);
    g.font = `bold ${Math.round(h * .1)}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 1; i < 10; i++) { const n = String(10 * Math.min(i, 10 - i)), x = yd * (10 + i * 10); g.fillText(n, x, h * .87); g.save(); g.translate(x, h * .13); g.rotate(Math.PI); g.fillText(n, 0, 0); g.restore(); }
  });
  const soccerT = court(100, 64, 1536, (g, w, h, u) => {
    for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#5f8040' : '#6b8d49'; g.fillRect(i * w / 12, 0, w / 12 + 1, h); }
    g.strokeRect(2, 2, w - 4, h - 4); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); g.beginPath(); g.arc(w / 2, h / 2, 9.15 * u, 0, 7); g.stroke();
    for (const [d, r] of [[16.5, 20.2], [5.5, 9.2]]) { g.strokeRect(2, h / 2 - r * u, d * u, r * 2 * u); g.strokeRect(w - 2 - d * u, h / 2 - r * u, d * u, r * 2 * u); }
  });
  const tennisT = court(34, 17, 512, (g, w, h, u) => {
    g.fillStyle = '#5b7355'; g.fillRect(0, 0, w, h); const x = 5.1 * u, y = 3 * u, L = 23.8 * u, W = 11 * u;
    g.fillStyle = '#4b6488'; g.fillRect(x, y, L, W); g.strokeRect(x, y, L, W); g.strokeRect(x, y + 1.4 * u, L, W - 2.8 * u); g.strokeRect(x + L / 2 - 6.4 * u, y + 1.4 * u, 12.8 * u, W - 2.8 * u);
    g.beginPath(); g.moveTo(x + L / 2 - 6.4 * u, h / 2); g.lineTo(x + L / 2 + 6.4 * u, h / 2); g.stroke();
  });
  const basketT = court(28, 15, 512, (g, w, h, u) => {
    g.fillStyle = '#8a7f73'; g.fillRect(0, 0, w, h); g.fillStyle = '#4b6488'; for (const x of [0, w - 5.8 * u]) g.fillRect(x, h / 2 - 2.4 * u, 5.8 * u, 4.8 * u);
    g.strokeRect(1, 1, w - 2, h - 2); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); g.beginPath(); g.arc(w / 2, h / 2, 1.8 * u, 0, 7); g.stroke();
    g.beginPath(); g.arc(1.6 * u, h / 2, 6.7 * u, -Math.PI / 2, Math.PI / 2); g.stroke(); g.beginPath(); g.arc(w - 1.6 * u, h / 2, 6.7 * u, Math.PI / 2, Math.PI * 1.5); g.stroke();
  });

  function goalPosts(f, end) { // a bit thicker than real ones, so they show from above
    for (const s of [-1, 1]) {
      bar(.6, 3, .6, yellow, f.at(s * (end + 2), 0, 1.5), f.yaw); bar(.5, .5, 2.2, yellow, f.at(s * (end + 1), 0, 3), f.yaw); bar(5.8, .5, .5, yellow, f.at(s * end, 0, 3), f.yaw);
      for (const b of [-2.8, 2.8]) bar(.45, 8, .45, yellow, f.at(s * end, b, 7), f.yaw);
    }
  }
  const white = solid(0xe6e2d8), net = solid(0x3c4248);
  for (const a of data.areas) {
    if (a.k !== 'pitch' || !a.sport) continue;
    const f = frame(a.p), sport = a.sport;
    if (sport === 'american_football') {
      if (inside(21, 468, a.p)) { goalPosts(f, 55); continue; } // Ford Stadium already has its own field
      const L = Math.min(f.L - 2, 109.7); paint(f, L, Math.min(f.W - 2, 48.8), footballT); goalPosts(f, L / 2);
    } else if (sport === 'soccer') {
      const L = f.L * .96, W = f.W * .94; paint(f, L, W, soccerT);
      for (const s of [-1, 1]) { bar(7.6, .4, .4, white, f.at(s * L / 2, 0, 2.4), f.yaw); bar(7.6, .3, .3, white, f.at(s * (L / 2 + 2), 0, .4), f.yaw); for (const b of [-3.7, 3.7]) { bar(.4, 2.4, .4, white, f.at(s * L / 2, b, 1.2), f.yaw); bar(.3, .3, 2.2, white, f.at(s * (L / 2 + 1), b, 1.4), f.yaw); } }
    } else if (sport === 'tennis') {
      const n = f.L > 60 ? Math.round(f.L / 18.5) : 1; // one long shape can hold a whole row of courts
      if (n === 1) { paint(f, f.L * 34 / 23.8, f.W * 17 / 11, tennisT); bar(11, 1.1, .25, net, f.at(0, 0, .6), f.yaw); continue; }
      const turned = { ...f, at: (p, q, y) => f.at(q, p, y) };
      for (let i = 0; i < n; i++) { const b = (i + .5 - n / 2) * f.L / n; paint(turned, 36, 18, tennisT, -13, 0, b); bar(.25, 1.1, 11, net, f.at(b, 0, .6), f.yaw); }
    } else if (sport === 'basketball') { paint(f, f.L, f.W, basketT);
    } else if (sport === 'beachvolleyball') { sheet(shape(a.p), -13, 0xd8c08c); bar(f.W * .7, 1.6, .2, net, f.at(0, 0, 1.6), f.yaw); }
  }

  // ---------- running tracks ----------
  const oval = (cx, cz, r, half, tall) => { // an oval is two half circles joined by straights
    const pts = []; for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2, s = Math.sin(a) >= 0 ? half : -half; const x = r * Math.cos(a), z = r * Math.sin(a) + s; pts.push(tall ? [cx + x, cz + z] : [cx + z, cz + x]); } return pts;
  };
  const ringOf = (o, r0, r1) => { const s = shape(oval(o.x, o.z, r1, o.half, o.tall)); s.holes.push(shape(oval(o.x, o.z, r0, o.half, o.tall))); return s; };
  for (const a of data.areas) {
    if (a.k !== 'track') continue;
    const hole = a.holes?.[0], [x0, x1, z0, z1] = box(hole || a.p), tall = z1 - z0 > x1 - x0;
    const r = hole ? Math.min(x1 - x0, z1 - z0) / 2 : 37, length = Math.max(x1 - x0, z1 - z0) - (hole ? 0 : 18), o = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, half: length / 2 - r, tall }, LANES = 8, w = 1.08;
    sheet(shape(oval(o.x, o.z, r, o.half, o.tall)), -14.6, 0x6f8f4a); sheet(ringOf(o, r, r + LANES * w), -14.5, 0xb5553a);
    if (hole) sheet(shape([[11.8, 192.2], [20.4, 192.2], [20.4, 319.9], [11.8, 319.9]]), -14.5, 0xb5553a); // the extra straight for sprints
    for (let i = 0; i <= LANES; i++) sheet(ringOf(o, r + i * w - .12, r + i * w + .12), -13.8, 0xe9e0d0);
    const finish = tall ? [[x0 - LANES * w, o.z + o.half - .4], [x0, o.z + o.half - .4], [x0, o.z + o.half + .4], [x0 - LANES * w, o.z + o.half + .4]] : null;
    if (finish) sheet(shape(finish), -13.7, 0xffffff);
  }

  // Washburne's stands, along the west side of the track.
  const stand = data.buildings.find(b => b.k === 'stadium' && !b.n && inside(4, 260, b.p));
  if (stand) {
    const [x0, x1, z0, z1] = box(stand.p), red = [], blue = [], ends = [], parts = 9, back = x0 + 4, front = x1 - .5, top = 8;
    for (let i = 0; i < parts; i++) {
      const a = z0 + (z1 - z0) * i / parts + .7, b = z0 + (z1 - z0) * (i + 1) / parts - .7, uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
      (i % 2 ? red : blue).push([[front, 1.2, a], [front, 1.2, b], [back, top, b], [back, top, a], uv]);
    }
    const seats = color => { const map = tex(256, (g, s) => { g.fillStyle = color; g.fillRect(0, 0, s, s); g.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 0; y < s; y += 6) g.fillRect(0, y, s, 2); }); return new THREE.MeshStandardMaterial({ map, roughness: .95, side: THREE.DoubleSide }); };
    const floor = [[front, 1, z0], [front, 1, z1], [back, top - .3, z1], [back, top - .3, z0], [[0, 0], [1, 0], [1, 1], [0, 1]]];
    for (const z of [z0, z1]) ends.push([[front, 0, z], [back, 0, z], [back, top, z], [front, 1.2, z], [[0, 0], [1, 0], [1, 1], [0, 1]]]);
    const concrete = solid(0xa8a295, { side: THREE.DoubleSide });
    add(quads(red), seats('#8a413b')); add(quads(blue), seats('#3f4d78')); add(quads([floor, ...ends]), concrete);
    bar(3.6, top, z1 - z0, concrete, [x0 + 2, top / 2, (z0 + z1) / 2], 0); bar(5, 3.5, 34, stone, [x0 + 2, top + 1.7, (z0 + z1) / 2], 0); bar(5.2, 1.4, 32, solid(0x2e3a44), [x0 + 2.2, top + 1.9, (z0 + z1) / 2], 0);
  }

  // ---------- Doak Walker Plaza ----------
  {
    const { x, z, r } = PLAZA, spin = (color, r0, r1, order) => { const s = new THREE.Shape(); s.absarc(x, -z, r1, 0, Math.PI * 2); if (r0) { const h = new THREE.Path(); h.absarc(x, -z, r0, 0, Math.PI * 2); s.holes.push(h); } return sheet(s, order, color); };
    spin(0xcabfa8, 0, r, -11.5); spin(0x9a5d48, r * .74, r * .92, -11.4); spin(0x9a5d48, 5.6, r * .5, -11.4); spin(0x44547f, r * .5, r * .54, -11.3);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), w = .35, p = (d, k) => [x + c * d - s * k, z + s * d + c * k]; sheet(shape([p(5.6, -w), p(r * .92, -w), p(r * .92, w), p(5.6, w)]), -11.2, 0xcabfa8); }
    for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * Math.PI * 2; bar(1.3, .9, 4.2, stone, [x + Math.cos(a) * r * .83, .45, z + Math.sin(a) * r * .83], -a); }
    add(new THREE.CylinderGeometry(4.6, 4.9, .8, 8), stone, x, .4, z); add(new THREE.CylinderGeometry(3.1, 3.3, 2.4, 8), solid(0x5d5a58), x, 1.6, z);
    // Doak on the run with the ball. He's bigger than the real nine-foot statue and leans back, so you can make him out from above.
    const man = new THREE.Group(); man.position.set(x, 3, z); man.rotation.order = 'YXZ'; man.rotation.set(-.95, .5, 0); man.scale.setScalar(1.25); scene.add(man);
    const limb = (a, b, thick) => { const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), m = new THREE.Mesh(new THREE.CylinderGeometry(thick * .8, thick, p.distanceTo(q), 7), bronze); m.position.copy(p).add(q).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize()); m.castShadow = true; man.add(m); };
    const ball = (r2, p, s = [1, 1, 1]) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r2, 10, 8), bronze); m.position.set(...p); m.scale.set(...s); m.castShadow = true; man.add(m); };
    limb([-.3, 3, 0], [-1.1, 1.6, .5], .42); limb([-1.1, 1.6, .5], [-.5, .1, .1], .32); limb([.3, 3, 0], [1.4, 2.1, .4], .42); limb([1.4, 2.1, .4], [1.7, .6, -.2], .32); // legs
    limb([0, 2.8, 0], [.15, 4.9, .1], .72); ball(.62, [.15, 4.8, .1], [1.55, .7, 1]); ball(.55, [.3, 5.95, .15]); // body, shoulder pads and helmet
    limb([.9, 4.9, .1], [2.3, 4.5, .3], .28); limb([2.3, 4.5, .3], [3.1, 5.1, .4], .24); limb([-.7, 4.8, .1], [-1.4, 3.9, .3], .28); limb([-1.4, 3.9, .3], [-.6, 3.6, .8], .24); ball(.42, [-.75, 3.8, .85], [1.5, .9, .9]); // stiff arm and football
  }

  // ---------- Highland Park United Methodist Church ----------
  if (data.buildings.some(b => b.n === CHURCH)) {
    const slate = solid(0x5c6068, { side: THREE.DoubleSide }), wall = solid(0x94503f, { side: THREE.DoubleSide }), uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const gable = (x0, x1, z0, z1, y, rise, along) => { // a steep roof with its ridge running along x or z
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, t = y + rise;
      const slopes = along === 'z' ? [[[x0, y, z0], [x0, y, z1], [mx, t, z1], [mx, t, z0], uv], [[x1, y, z1], [x1, y, z0], [mx, t, z0], [mx, t, z1], uv]] : [[[x0, y, z1], [x1, y, z1], [x1, t, mz], [x0, t, mz], uv], [[x1, y, z0], [x0, y, z0], [x0, t, mz], [x1, t, mz], uv]];
      const faces = along === 'z' ? [z0, z1].map(z => [[x0, y, z], [x1, y, z], [mx, t, z], [mx, t, z], uv]) : [x0, x1].map(x => [[x, y, z0], [x, y, z1], [x, t, mz], [x, t, mz], uv]);
      add(quads(slopes), slate); add(quads(faces), wall);
    };
    gable(-309, -294.5, 505, 568, 12.5, 9, 'z'); gable(-363, -326, 507, 521, 12.5, 6, 'x'); gable(-266, -237, 514, 535, 12.5, 7, 'x'); gable(-254.5, -242, 535, 561, 12.5, 6, 'z');
    for (const x of [-309.6, -294]) for (let z = 538; z < 566; z += 5.5) bar(1.3, 13, 1.3, stone, [x, 6.5, z], 0); // buttresses
    const tx = -289.5, tz = 557; bar(9, 30, 9, wall, [tx, 15, tz], 0); bar(9.8, 1.2, 9.8, stone, [tx, 30, tz], 0); bar(9.5, 1, 9.5, stone, [tx, 21, tz], 0);
    for (const a of [-1, 1]) for (const b of [-1, 1]) add(new THREE.ConeGeometry(1, 5, 4), stone, tx + a * 4, 33, tz + b * 4);
    const roof = add(new THREE.ConeGeometry(5.2, 9, 4), slate, tx, 34.5, tz); roof.rotation.y = Math.PI / 4;
  }

  // ---------- fountains and flagpole ----------
  const spray = [], foam = new THREE.MeshStandardMaterial({ color: 0xeef4f5, transparent: true, opacity: .75, roughness: .5 });
  for (const a of data.areas) {
    if (a.k !== 'fountain') continue;
    const [x0, x1, z0, z1] = box(a.p), x = (x0 + x1) / 2, z = (z0 + z1) / 2, grow = 1 + 2.4 / Math.min(x1 - x0, z1 - z0);
    sheet(shape(a.p.map(([px, pz]) => [x + (px - x) * grow, z + (pz - z) * grow])), -11.1, 0xd2c8b2); sheet(shape(a.p), -11, 0xffffff, poolT);
    const long = Math.max(x1 - x0, z1 - z0), n = Math.max(1, Math.round(long / 7));
    for (let i = 0; i < n; i++) { const d = (i + .5) / n - .5, down = z1 - z0 > x1 - x0; const m = add(new THREE.ConeGeometry(.9, 1, 7), foam, x + (down ? 0 : d * long), 0, z + (down ? d * long : 0)); spray.push(m); }
  }
  const pole = data.pois.find(p => p.name === 'Flagpole');
  let cloth;
  if (pole) {
    const [x, z] = pole.p; add(new THREE.CylinderGeometry(3, 3.2, .6, 16), stone, x, .3, z); add(new THREE.CylinderGeometry(.22, .35, 26, 8), white, x, 13, z);
    const map = tex(256, (g, s) => { g.canvas.height = s / 2; for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? '#e8e2d4' : '#a8433c'; g.fillRect(0, i * s / 26, s, s / 26 + 1); } g.fillStyle = '#3a4a78'; g.fillRect(0, 0, s * .42, s * .27); }); map.repeat.set(1, 1);
    const g = new THREE.PlaneGeometry(9, 5, 10, 1); g.translate(4.5, 0, 0); cloth = add(g, new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: .9 }), x, 22.5, z); cloth.rotation.x = -1; // tipped up so it shows from above
  }
  tickers.push(() => {
    const t = performance.now() / 1000;
    spray.forEach((m, i) => { const h = 2.6 + Math.sin(t * 5 + i) * .4; m.scale.y = h; m.position.y = h / 2; });
    if (cloth) { const p = cloth.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * .9 - t * 4) * p.getX(i) * .08); p.needsUpdate = true; }
  });
}
