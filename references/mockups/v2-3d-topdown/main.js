import * as THREE from './vendor/three.module.min.js';
import { getSpots } from './api.js';
import { openCard } from './card.js';
import { setupSound } from './sound.js';
import { PLAZA, buildCampus, fixData } from './campus.js';

const data = await (await fetch('data.json')).json();
fixData(data);

const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(0.6);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x4a4f36);
const camera = new THREE.PerspectiveCamera(66, 1, 5, 8000);
camera.up.set(0, 0, -1);

let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function tex(size, draw, rx = 1, ry = rx) {
  size = Math.max(32, size >> 2);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter;
  t.repeat.set(rx, ry); return t;
}
function noise(g, s, base, cols, n, r = 2) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) { g.fillStyle = cols[(rnd() * cols.length) | 0]; g.globalAlpha = .25 + rnd() * .5; g.fillRect(rnd() * s, rnd() * s, 1 + rnd() * r * .5, 1 + rnd() * r * .5); }
  g.globalAlpha = 1;
}
const grassT = tex(256, (g, s) => noise(g, s, '#6f8a48', ['#647e40', '#7a9452', '#6a8444', '#829a58', '#5e773c'], 900), 1 / 22);
const lawnT = tex(256, (g, s) => { noise(g, s, '#7a9650', ['#708c4a', '#84a05a', '#76924c'], 700); g.fillStyle = 'rgba(255,255,255,.05)'; for (let y = 0; y < s; y += s / 4) g.fillRect(0, y, s, s / 8); }, 1 / 18);
const asphaltT = tex(256, (g, s) => noise(g, s, '#6c6966', ['#63605d', '#76736f', '#69665f', '#7c7973'], 1200, 1.5), 1 / 9);
const concreteT = tex(128, (g, s) => { noise(g, s, '#b3a994', ['#a69c87', '#bdb39e', '#aaa08b'], 300); g.strokeStyle = 'rgba(70,60,45,.3)'; g.strokeRect(0, 0, s, s); }, 1 / 4);
const parkingT = tex(128, (g, s) => { noise(g, s, '#5e5b57', ['#55524e', '#67645f'], 400, 1.5); g.fillStyle = '#cfc9bb'; g.fillRect(0, 0, 1, s * .45); g.fillRect(s / 2, 0, 1, s * .45); g.fillRect(0, s * .55, 1, s * .45); g.fillRect(s / 2, s * .55, 1, s * .45); }, 1 / 5.4);
const pitchT = tex(256, (g, s) => { g.fillStyle = '#5f7a3c'; g.fillRect(0, 0, s, s); g.fillStyle = '#688442'; for (let x = 0; x < s; x += s / 8) g.fillRect(x, 0, s / 16, s); }, 1 / 20);
const poolT = tex(64, (g, s) => noise(g, s, '#5a94a8', ['#6aa4b6', '#4c8496', '#7ab0c0'], 80, 3), 1 / 4);
const dirtT = tex(128, (g, s) => noise(g, s, '#94805f', ['#867354', '#a08b69'], 300), 1 / 6);

function wallTex(brick, mortar, trim, glass, varied) {
  return tex(256, (g, s) => {
    g.fillStyle = brick; g.fillRect(0, 0, s, s);
    const bh = 3, bw = 8;
    for (let y = 0; y < s; y += bh) for (let x = -((y / bh) % 2) * bw / 2; x < s; x += bw) {
      const v = varied ? (rnd() - .5) * 26 : (rnd() - .5) * 8;
      g.fillStyle = shade(brick, v); g.fillRect(x, y, bw, bh);
    }
    g.globalAlpha = .35; g.fillStyle = mortar;
    for (let y = 0; y < s; y += bh) g.fillRect(0, y, s, 1);
    g.globalAlpha = 1;
    g.fillStyle = trim; g.fillRect(0, s - s / 16, s, s / 16);
    g.fillStyle = trim; g.fillRect(s * .3 - s / 32, s * .2 - s / 32, s * .4 + s / 16, s * .55 + s / 16);
    g.fillStyle = glass; g.fillRect(s * .3, s * .2, s * .4, s * .55);
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(s * .3, s * .2, s * .12, s * .55);
    g.fillStyle = trim; g.fillRect(s * .5 - 1, s * .2, 2, s * .55); g.fillRect(s * .3, s * .47 - 1, s * .4, 2);
  }, 1 / 6, 1 / 3.6);
}
function shade(hex, v) { const n = parseInt(hex.slice(1), 16); const c = k => Math.max(0, Math.min(255, ((n >> k) & 255) + v)) | 0; return `rgb(${c(16)},${c(8)},${c(0)})`; }
const roofT = (base, cols, lines) => tex(256, (g, s) => { noise(g, s, base, cols, 900, 2); if (lines) { g.strokeStyle = 'rgba(0,0,0,.2)'; for (let y = 0; y < s; y += 3) { g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke(); } } }, 1 / 10);

const M = (map, extra = {}) => new THREE.MeshStandardMaterial({ map, roughness: .95, metalness: 0, ...extra });
const STYLES = {
  campus: { wall: M(wallTex('#8c4636', '#b9ab96', '#d8ccb2', '#3a4650', true)), roof: M(roofT('#8a8781', ['#817e78', '#94918a', '#86837c'], true)) },
  houseA: { wall: M(wallTex('#94503d', '#b8ab96', '#d6cbb5', '#3a4650', true)), roof: M(roofT('#5a4c40', ['#4f4238', '#64554a', '#54473c'], true)) },
  houseB: { wall: M(wallTex('#bfb398', '#ada288', '#ddd3bd', '#3a4650', false)), roof: M(roofT('#595855', ['#504f4c', '#62615d'], true)) },
  houseC: { wall: M(wallTex('#d6cdb9', '#c6bda9', '#e6dece', '#3a4650', false)), roof: M(roofT('#6e4636', ['#623d2f', '#7a4f3d'], true)) },
  commercial: { wall: M(wallTex('#b09c7c', '#a08c6e', '#d2c6ae', '#3a4650', false)), roof: M(roofT('#8d8a83', ['#827f78', '#98958d', '#7a776f'], false)) },
  garage: { wall: M(tex(128, (g, s) => { noise(g, s, '#a39d90', ['#958f82', '#aea89b'], 200); g.fillStyle = '#34332f'; g.fillRect(0, s * .35, s, s * .3); }, 1 / 6, 1 / 3.2)), roof: M(parkingT.clone()) },
};
STYLES.garage.roof.map.repeat.set(1 / 5.4, 1 / 5.4);

function styleFor(b, cx, cz) {
  const k = b.k; let area = 0;
  for (let i = 0, p = b.p; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length]; area += a[0] * c[1] - c[0] * a[1]; }
  area = Math.abs(area / 2);
  const onCampus = cx > -620 && cx < 470 && cz > -660 && cz < 620;
  if (k === 'parking') return 'garage';
  if (['university', 'school', 'dormitory', 'college', 'chapel', 'church', 'grandstand'].includes(k) || (onCampus && b.n)) return 'campus';
  if (['commercial', 'retail', 'office', 'apartments', 'hotel', 'industrial', 'supermarket', 'stadium'].includes(k) || area > 900) return onCampus ? 'campus' : 'commercial';
  const h = Math.abs(Math.sin(cx * 12.9898 + cz * 78.233)) * 3;
  return h < 1 ? 'houseA' : h < 2 ? 'houseB' : 'houseC';
}

function mergeGeos(list) {
  list = list.map(g => g.index ? g.toNonIndexed() : g);
  let n = 0; list.forEach(g => n += g.attributes.position.count);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let o = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, o * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    o += g.attributes.position.count;
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  m.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return m;
}
function sliceGeo(g, start, count) {
  const s = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) { const a = g.attributes[k]; s.setAttribute(k, new THREE.BufferAttribute(a.array.slice(start * a.itemSize, (start + count) * a.itemSize), a.itemSize)); }
  return s;
}
const flat = (geo, map, order, color) => {
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, color: color || 0xffffff, roughness: 1, depthWrite: false, depthTest: false }));
  m.renderOrder = order; m.receiveShadow = true; scene.add(m); return m;
};
const points = pts => pts.map(([x, z]) => new THREE.Vector2(x, -z));
const shapeOf = (pts, holes = []) => { const s = new THREE.Shape(points(pts)); s.holes = holes.map(h => new THREE.Path(points(h))); return s; };

const ground = new THREE.PlaneGeometry(6000, 6000); ground.rotateX(-Math.PI / 2);
const gu = ground.attributes.uv; for (let i = 0; i < gu.count; i++) gu.setXY(i, gu.getX(i) * 6000, gu.getY(i) * 6000);
flat(ground, grassT, -20);

const AREA = { grass: [lawnT, -18], park: [lawnT, -18], garden: [lawnT, -18], recreation_ground: [lawnT, -18], religious: [lawnT, -18], village_green: [lawnT, -18],
  stadium: [concreteT, -17], parking: [parkingT, -16], pitch: [pitchT, -15], swimming_pool: [poolT, -14], construction: [dirtT, -17], railway: [dirtT, -17],
  retail: [concreteT, -19], commercial: [concreteT, -19], playground: [dirtT, -15], sports_centre: [concreteT, -17] };
const areaGeos = {};
for (const a of data.areas) {
  if (!AREA[a.k]) continue;
  try { const g = new THREE.ShapeGeometry(shapeOf(a.p, a.holes)); g.rotateX(-Math.PI / 2); (areaGeos[a.k] ||= []).push(g); } catch (e) {}
}
for (const k in areaGeos) flat(mergeGeos(areaGeos[k]), AREA[k][0], AREA[k][1]);

function ribbon(lines, widthFn, offset = 0) {
  const P = [], U = [];
  const push = (x, z) => { P.push(x, 0, z); U.push(x, -z); };
  for (const l of lines) {
    const w = widthFn(l) / 2, p = l.p;
    for (let i = 0; i < p.length - 1; i++) {
      const [x1, z1] = p[i], [x2, z2] = p[i + 1]; const dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz) || 1;
      const nx = -dz / L, nz = dx / L, ox = nx * offset, oz = nz * offset;
      const a = [x1 + ox + nx * w, z1 + oz + nz * w], b = [x1 + ox - nx * w, z1 + oz - nz * w], c = [x2 + ox + nx * w, z2 + oz + nz * w], d = [x2 + ox - nx * w, z2 + oz - nz * w];
      push(...a); push(...c); push(...b); push(...b); push(...c); push(...d);
    }
    if (offset === 0) for (const [x, z] of p) for (let s = 0; s < 10; s++) {
      const t1 = s / 10 * Math.PI * 2, t2 = (s + 1) / 10 * Math.PI * 2;
      push(x, z); push(x + Math.cos(t2) * w, z + Math.sin(t2) * w); push(x + Math.cos(t1) * w, z + Math.sin(t1) * w);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  const N = new Float32Array(P.length); for (let i = 1; i < N.length; i += 3) N[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  return g;
}
const MAJOR = ['motorway', 'motorway_link', 'trunk', 'primary', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link'];
const FOOT = ['footway', 'path', 'cycleway', 'pedestrian'];
const roadsFoot = data.roads.filter(r => FOOT.includes(r.k));
const roadsMinor = data.roads.filter(r => !FOOT.includes(r.k) && !MAJOR.includes(r.k));
const roadsMajor = data.roads.filter(r => MAJOR.includes(r.k));
flat(ribbon(roadsFoot, r => r.w), concreteT, -12);
flat(ribbon(roadsMinor, r => r.w + 1.2), concreteT, -11, 0xd0c8b8);
flat(ribbon(roadsMinor, r => r.w), asphaltT, -10);
flat(ribbon(roadsMajor, r => r.w + 2), concreteT, -9, 0xd0c8b8);
flat(ribbon(roadsMajor, r => r.w), asphaltT, -8);
const center = roadsMajor.filter(r => !r.k.includes('link'));
flat(ribbon(center, () => .35, .35), null, -7, 0xc9a43a);
flat(ribbon(center, () => .35, -.35), null, -7, 0xc9a43a);
const edge = roadsMajor.filter(r => r.k === 'motorway');
flat(ribbon(edge, () => .3, 3.5), null, -7, 0xffffff);
flat(ribbon(edge, () => .3, -3.5), null, -7, 0xffffff);

const groups = {}; const centroids = [];
for (const b of data.buildings) {
  if (b.k === 'stadium' && !b.n) continue;
  let cx = 0, cz = 0; b.p.forEach(([x, z]) => { cx += x; cz += z; }); cx /= b.p.length; cz /= b.p.length;
  const st = styleFor(b, cx, cz);
  try {
    let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; b.p.forEach(([x, z]) => { mnx = Math.min(mnx, x); mxx = Math.max(mxx, x); mnz = Math.min(mnz, z); mxz = Math.max(mxz, z); });
    const dim = Math.min(mxx - mnx, mxz - mnz);
    const R = { campus: [3.2, Math.min(4.5, dim * .3)], commercial: [.5, .7], garage: [.4, .5] }[st] || [2.8, Math.min(4, dim * .38)];
    const thick = R[0], size = Math.max(.3, R[1]);
    const g = new THREE.ExtrudeGeometry(shapeOf(b.p, b.holes), { depth: Math.max(1, b.h - thick), bevelEnabled: true, bevelThickness: thick, bevelSize: size, bevelOffset: -size, bevelSegments: 1 });
    g.rotateX(-Math.PI / 2);
    const gr = (groups[st] ||= { caps: [], sides: [] });
    const pos = g.attributes.position.array, uv = g.attributes.uv.array;
    const roofP = [], wallP = [], wallU = [];
    for (let i = 0; i < pos.length; i += 9) {
      const ax = pos[i], ay = pos[i + 1], az = pos[i + 2], bx = pos[i + 3], by = pos[i + 4], bz = pos[i + 5], qx = pos[i + 6], qy = pos[i + 7], qz = pos[i + 8];
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = qx - ax, vy = qy - ay, vz = qz - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, L = Math.hypot(nx, ny, nz) || 1;
      if (ny / L > .25) roofP.push(ax, ay, az, bx, by, bz, qx, qy, qz);
      else if (ny / L > -.25) { wallP.push(ax, ay, az, bx, by, bz, qx, qy, qz); wallU.push(...uv.slice(i / 9 * 6, i / 9 * 6 + 6)); }
    }
    const mk = (P, U) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); q.computeVertexNormals(); return q; };
    const roofU = []; for (let i = 0; i < roofP.length; i += 3) roofU.push(roofP[i], roofP[i + 2]);
    gr.caps.push(mk(roofP, roofU)); gr.sides.push(mk(wallP, wallU));
    centroids.push({ x: cx, z: cz, h: b.h, n: b.n });
  } catch (e) {}
}
for (const k in groups) {
  for (const [part, mat] of [['caps', STYLES[k].roof], ['sides', STYLES[k].wall]]) {
    if (!groups[k][part].length) continue;
    const m = new THREE.Mesh(mergeGeos(groups[k][part]), mat); m.castShadow = m.receiveShadow = true; scene.add(m);
  }
}

const dh = centroids.find(c => c.n === 'Dallas Hall') || { x: -178, z: -361, h: 12 };
{
  const white = new THREE.MeshStandardMaterial({ color: 0xd9cfba, roughness: .8 });
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(10, 10.5, 4, 32), white); drum.position.set(dh.x, dh.h + 2, dh.z);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), white); dome.position.set(dh.x, dh.h + 4, dh.z);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2, 4, 12), white); cup.position.set(dh.x, dh.h + 15, dh.z);
  const port = new THREE.Mesh(new THREE.BoxGeometry(22, dh.h - 1, 6), white); port.position.set(dh.x, (dh.h - 1) / 2, dh.z + 9);
  for (const m of [drum, dome, cup, port]) { m.castShadow = m.receiveShadow = true; scene.add(m); }
}

const OCC = 2, X0 = -1400, Z0 = -1300, OW = 1400, OH = 1250;
const oc = document.createElement('canvas'); oc.width = OW; oc.height = OH;
const og = oc.getContext('2d', { willReadFrequently: true });
const toO = ([x, z]) => [(x - X0) / OCC, (z - Z0) / OCC];
og.fillStyle = '#000'; og.fillRect(0, 0, OW, OH); og.fillStyle = og.strokeStyle = '#fff'; og.lineJoin = og.lineCap = 'round';
const polyPath = p => { og.beginPath(); p.forEach((pt, i) => { const [a, b] = toO(pt); i ? og.lineTo(a, b) : og.moveTo(a, b); }); og.closePath(); };
for (const b of data.buildings) { polyPath(b.p); og.fill(); og.lineWidth = 2; og.stroke(); }
for (const a of data.areas) if (['parking', 'pitch', 'swimming_pool', 'stadium', 'track', 'railway', 'construction', 'playground', 'fountain'].includes(a.k)) { polyPath(a.p); og.fill(); if (a.sport === 'american_football') { og.lineWidth = 16 / OCC; og.stroke(); } } // keep trees away from the goal posts
for (const r of data.roads) { og.lineWidth = (r.w + (FOOT.includes(r.k) ? 1.5 : 4)) / OCC; og.beginPath(); r.p.forEach((pt, i) => { const [a, b] = toO(pt); i ? og.lineTo(a, b) : og.moveTo(a, b); }); og.stroke(); }
og.beginPath(); og.arc(...toO([PLAZA.x, PLAZA.z]), (PLAZA.r + 5) / OCC, 0, 7); og.fill();
const occ = og.getImageData(0, 0, OW, OH).data;
const free = (x, z) => { const [a, b] = toO([x, z]); const i = ((b | 0) * OW + (a | 0)) * 4; return a >= 0 && b >= 0 && a < OW && b < OH && occ[i] < 40; };

const trees = data.trees.map(([x, z]) => [x, z, 5 + rnd() * 2]);
const STEP = 10;
for (let z = -1250; z < 1100; z += STEP) for (let x = -1350; x < 1350; x += STEP) {
  const tx = x + (rnd() - .5) * STEP, tz = z + (rnd() - .5) * STEP;
  if (rnd() < .5 && free(tx, tz)) trees.push([tx, tz, 3.2 + rnd() * 3.8]);
}
const canopy = new THREE.IcosahedronGeometry(1, 1);
{ const p = canopy.attributes.position; const map = new Map();
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; if (!map.has(k)) map.set(k, .82 + rnd() * .3); const s = map.get(k); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * .8, p.getZ(i) * s); }
  canopy.computeVertexNormals(); }
const treeMesh = new THREE.InstancedMesh(canopy, new THREE.MeshStandardMaterial({ roughness: .9, flatShading: true }), trees.length);
const mtx = new THREE.Matrix4(), col = new THREE.Color(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
trees.forEach(([x, z, s], i) => {
  q.setFromAxisAngle(up, rnd() * 6.28);
  mtx.compose(new THREE.Vector3(x, s * .8 + 3, z), q, new THREE.Vector3(s, s, s));
  treeMesh.setMatrixAt(i, mtx);
  col.setHSL(.21 + rnd() * .07, .32 + rnd() * .14, .14 + rnd() * .08); treeMesh.setColorAt(i, col);
});
treeMesh.castShadow = true; treeMesh.receiveShadow = true; scene.add(treeMesh);

{
  const raw = document.createElement('canvas'); raw.width = OW; raw.height = OH;
  const ag = raw.getContext('2d');
  ag.fillStyle = 'rgba(0,0,0,1)';
  for (const b of data.buildings) {
    if (b.k === 'stadium' && !b.n) continue;
    ag.beginPath(); b.p.forEach((pt, i) => { const [a, c] = toO(pt); i ? ag.lineTo(a, c) : ag.moveTo(a, c); }); ag.closePath(); ag.fill();
    ag.lineWidth = 3; ag.strokeStyle = 'rgba(0,0,0,.8)'; ag.stroke();
  }
  ag.fillStyle = 'rgba(0,0,0,.55)';
  for (const [x, z, sc] of trees) { const [a, c] = toO([x, z]); ag.beginPath(); ag.arc(a, c, sc * .55, 0, 7); ag.fill(); }
  const ac = document.createElement('canvas'); ac.width = OW; ac.height = OH;
  const bg = ac.getContext('2d'); bg.filter = 'blur(3px)'; bg.drawImage(raw, 0, 0);
  const at = new THREE.CanvasTexture(ac); at.colorSpace = THREE.SRGBColorSpace;
  const pg = new THREE.PlaneGeometry(OW * OCC, OH * OCC); pg.rotateX(-Math.PI / 2); pg.translate(X0 + OW * OCC / 2, 0, Z0 + OH * OCC / 2);
  const am = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: at, transparent: true, opacity: .3, depthWrite: false, depthTest: false }));
  am.renderOrder = -6; scene.add(am);
}


const tickers = [];
const inPoly = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i], [xj, zj] = p[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
const solid = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: .9, ...extra });
const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
function quads(list) {
  const P = [], U = [];
  for (const [a, b, c, d, uv] of list) {
    let tri = [[a, b, c], [a, c, d]], uvs = [[uv[0], uv[1], uv[2]], [uv[0], uv[2], uv[3]]];
    const n = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    const up = (c[1] - a[1]) === 0 && (b[1] - a[1]) === 0;
    tri.forEach((t, k) => { const T = up && n < 0 ? [t[0], t[2], t[1]] : t, V = up && n < 0 ? [uvs[k][0], uvs[k][2], uvs[k][1]] : uvs[k]; T.forEach(v => P.push(...v)); V.forEach(v => U.push(...v)); });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.computeVertexNormals(); return g;
}

// ---------- Ford Stadium ----------
{
  const pitch = data.areas.find(a => a.k === 'pitch' && a.p.length === 4 && inPoly(21, 468, a.p));
  if (pitch) {
    const p = pitch.p; const cx = p.reduce((s, q) => s + q[0], 0) / 4, cz = p.reduce((s, q) => s + q[1], 0) / 4;
    const e0 = [p[1][0] - p[0][0], p[1][1] - p[0][1]], e1 = [p[2][0] - p[1][0], p[2][1] - p[1][1]];
    const l0 = Math.hypot(...e0), l1 = Math.hypot(...e1);
    let [ux, uz] = l0 > l1 ? [e0[0] / l0, e0[1] / l0] : [e1[0] / l1, e1[1] / l1];
    if (uz > 0) { ux = -ux; uz = -uz; }
    const vx = -uz, vz = ux, L = Math.max(l0, l1), W = Math.min(l0, l1);
    const at = (a, r, y = 0) => [cx + ux * a + vx * r, y, cz + uz * a + vz * r];

    const fieldT = tex(1024, (g, s) => {
      const w = s, h = s / 2; g.canvas.height = h;
      const yd = w / 120;
      for (let i = 0; i < 20; i++) { g.fillStyle = i % 2 ? '#5d7c3c' : '#668643'; g.fillRect(yd * 10 + i * yd * 5, 0, yd * 5, h); }
      g.fillStyle = '#7e3a36'; g.fillRect(0, 0, yd * 10, h); g.fillStyle = '#34446e'; g.fillRect(w - yd * 10, 0, yd * 10, h);
      g.fillStyle = '#e6e0d0'; for (let i = 0; i <= 20; i++) g.fillRect(yd * 10 + i * yd * 5 - .5, 2, 1, h - 4);
      g.fillRect(0, 1, w, 1); g.fillRect(0, h - 2, w, 1);
      g.fillStyle = '#7e3a36'; g.beginPath(); g.arc(w / 2, h / 2, h * .1, 0, 7); g.fill();
      g.fillStyle = '#e6e0d0'; g.font = `bold ${Math.round(h * .32)}px Arial Black, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const [x, rot] of [[yd * 5, -Math.PI / 2], [w - yd * 5, Math.PI / 2]]) { g.save(); g.translate(x, h / 2); g.rotate(rot); g.fillText('SMU', 0, 0); g.restore(); }
    });
    fieldT.repeat.set(1, 1);
    const FL = 110, FW = 49;
    const field = quads([[at(-FL / 2, -FW / 2), at(FL / 2, -FW / 2), at(FL / 2, FW / 2), at(-FL / 2, FW / 2), [[0, 1], [1, 1], [1, 0], [0, 0]]]]);
    const fm = flat(field, fieldT, -13); fm.material.color.set(0xffffff);
    const apron = quads([[at(-L / 2 - 2, -W / 2 - 3), at(L / 2 + 2, -W / 2 - 3), at(L / 2 + 2, W / 2 + 3), at(-L / 2 - 2, W / 2 + 3), [[0, 0], [1, 0], [1, 1], [0, 1]]]]);
    flat(apron, null, -14, 0x5a7538);

    const seatT = col => tex(256, (g, s) => {
      g.fillStyle = col; g.fillRect(0, 0, s, s);
      g.fillStyle = 'rgba(0,0,0,.28)'; for (let y = 0; y < s; y += 4) g.fillRect(0, y, s, 1);
      g.fillStyle = '#9d978b'; g.fillRect(0, 0, 3, s);
    }, 1, 1);
    const red = M(seatT('#7c3d39'), { side: THREE.DoubleSide }), blue = M(seatT('#3d4869'), { side: THREE.DoubleSide }), conc = solid(0x9d978b, { side: THREE.DoubleSide }), cream = solid(0xcfc4ab), glass = solid(0x2e3a44, { roughness: .4 });
    function stand(a0, a1, r0, r1, h0, h1, side) {
      const SEC = 12, n = Math.max(1, Math.round((a1 - a0) / SEC)), redQ = [], blueQ = [], wallQ = [];
      const s = side;
      for (let i = 0; i < n; i++) {
        const b0 = a0 + (a1 - a0) * i / n, b1 = a0 + (a1 - a0) * (i + 1) / n;
        const rows = (r1 - r0) / 14;
        const q = [at(b0, s * r0, h0), at(b1, s * r0, h0), at(b1, s * r1, h1), at(b0, s * r1, h1), [[0, 0], [1, 0], [1, rows], [0, rows]]];
        (i % 2 ? redQ : blueQ).push(q);
      }
      wallQ.push([at(a0, s * r1, 0), at(a1, s * r1, 0), at(a1, s * r1, h1), at(a0, s * r1, h1), [[0, 0], [1, 0], [1, 1], [0, 1]]]);
      wallQ.push([at(a0, s * r0, 0), at(a0, s * r1, 0), at(a0, s * r1, h1), at(a0, s * r0, h0), [[0, 0], [1, 0], [1, 1], [0, 1]]]);
      wallQ.push([at(a1, s * r0, 0), at(a1, s * r1, 0), at(a1, s * r1, h1), at(a1, s * r0, h0), [[0, 0], [1, 0], [1, 1], [0, 1]]]);
      wallQ.push([at(a0, s * r0, 0), at(a1, s * r0, 0), at(a1, s * r0, h0), at(a0, s * r0, h0), [[0, 0], [1, 0], [1, 1], [0, 1]]]);
      if (redQ.length) add(quads(redQ), red); if (blueQ.length) add(quads(blueQ), blue); add(quads(wallQ), conc);
    }
    const sideA0 = -L / 2 - 4, sideA1 = L / 2 + 26;
    stand(sideA0, sideA1, W / 2 + 6, W / 2 + 40, 2, 21, 1);
    stand(sideA0, sideA1, W / 2 + 6, W / 2 + 44, 2, 24, -1);
    {
      const q = [];
      const r0 = L / 2 + 8, r1 = L / 2 + 40;
      const atE = (r, across, y) => at(r, across, y);
      const n = 6;
      for (let i = 0; i < n; i++) {
        const c0 = -W / 2 - 6 + (W + 12) * i / n, c1 = -W / 2 - 6 + (W + 12) * (i + 1) / n;
        q.push([atE(r0, c0, 2), atE(r0, c1, 2), atE(r1, c1, 18), atE(r1, c0, 18), [[0, 0], [1, 0], [1, 2.3], [0, 2.3]], i % 2]);
      }
      add(quads(q.filter(x => x[5]).map(x => x.slice(0, 5))), red); add(quads(q.filter(x => !x[5]).map(x => x.slice(0, 5))), blue);
      add(quads([[atE(r1, -W / 2 - 6, 0), atE(r1, W / 2 + 6, 0), atE(r1, W / 2 + 6, 18), atE(r1, -W / 2 - 6, 18), [[0, 0], [1, 0], [1, 1], [0, 1]]]]), conc);
    }
    const pb = new THREE.Group(); scene.add(pb);
    const pbm = add(new THREE.BoxGeometry(9, 9, 72), cream); const pbg = add(new THREE.BoxGeometry(9.4, 3, 70), glass);
    const [px, , pz] = at(10, -(W / 2 + 40)); const yaw = Math.atan2(ux, uz);
    pbm.position.set(px, 28.5, pz); pbm.rotation.y = yaw; pbg.position.set(px, 29, pz); pbg.rotation.y = yaw;
    for (const r of [-1, 1]) for (const a of [-L / 2 - 2, L / 2 + 20]) {
      const [lx, , lz] = at(a, r * (W / 2 + 46)); add(new THREE.CylinderGeometry(.5, .7, 36, 6), conc, lx, 18, lz);
      const head = add(new THREE.BoxGeometry(5, 3, 2), cream, lx, 36, lz); head.rotation.y = yaw;
    }
  }
}

buildCampus({ scene, data, flat, quads, add, solid, tex, poolT, tickers });

// ---------- landmark touches ----------
const findB = n => data.buildings.find(b => b.n === n);
const centerOf = b => { let x = 0, z = 0; b.p.forEach(q => { x += q[0]; z += q[1]; }); return [x / b.p.length, z / b.p.length]; };
{
  const roofCream = solid(0xc9c0aa), white = solid(0xd9cfba);
  const moody = findB('Moody Coliseum');
  if (moody) {
    const [x, z] = centerOf(moody);
    const ribT = tex(256, (g, s) => { g.fillStyle = '#bdb4a0'; g.fillRect(0, 0, s, s); g.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < s; i += 8) g.fillRect(i, 0, 2, s); }, 6, 1);
    const d = add(new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), M(ribT), x, 14, z); d.scale.set(44, 10, 36);
  }
  const perk = findB('Perkins Chapel');
  if (perk) {
    const [x, z] = centerOf(perk);
    add(new THREE.BoxGeometry(6, 26, 6), white, x, 13, z + 9);
    add(new THREE.CylinderGeometry(2.6, 2.6, 6, 8), white, x, 29, z + 9);
    add(new THREE.ConeGeometry(2.6, 12, 8), white, x, 38, z + 9);
  }
  const fon = findB('Fondren Library SMU');
  if (fon) {
    const [x, z] = centerOf(fon);
    add(new THREE.BoxGeometry(9, 22, 9), white, x, 11, z);
    add(new THREE.CylinderGeometry(3.6, 4, 5, 10), white, x, 24.5, z);
    const dm = add(new THREE.SphereGeometry(3.6, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), roofCream, x, 27, z);
  }
}

// ---------- building trim, rooftop units, chimneys ----------
{
  const trimGeos = [], acPts = [], chimPts = [];
  for (const b of data.buildings) {
    if (b.k === 'stadium' && !b.n) continue;
    const [cx, cz] = centerOf(b); const st = styleFor(b, cx, cz);
    let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; b.p.forEach(([x, z]) => { mnx = Math.min(mnx, x); mxx = Math.max(mxx, x); mnz = Math.min(mnz, z); mxz = Math.max(mxz, z); });
    const dim = Math.min(mxx - mnx, mxz - mnz), area = (mxx - mnx) * (mxz - mnz);
    if (st === 'campus' && dim > 6) {
      const thick = 3.2, top = Math.max(1, b.h - thick), k = 1 + .9 / (dim / 2);
      try {
        const g = new THREE.ExtrudeGeometry(shapeOf(b.p.map(([x, z]) => [cx + (x - cx) * k, cz + (z - cz) * k]), b.holes), { depth: .9, bevelEnabled: false });
        g.rotateX(-Math.PI / 2); g.translate(0, top - .5, 0); trimGeos.push(g);
      } catch (e) {}
    }
    if ((st === 'commercial' || st === 'garage') && area > 250) {
      const n = Math.min(7, Math.ceil(area / 500));
      for (let i = 0, tries = 0; i < n && tries < 40; tries++) {
        const x = mnx + rnd() * (mxx - mnx), z = mnz + rnd() * (mxz - mnz);
        if (inPoly(x, z, b.p)) { acPts.push([x, b.h + .7, z, rnd() * 6.28]); i++; }
      }
    }
    if (st.startsWith('house') && dim > 6 && rnd() < .6) {
      const x = cx + (rnd() - .5) * (mxx - mnx) * .5, z = cz + (rnd() - .5) * (mxz - mnz) * .5;
      if (inPoly(x, z, b.p)) chimPts.push([x, b.h - .6, z, 0]);
    }
  }
  if (trimGeos.length) add(mergeGeos(trimGeos.map(g => { const n = g.toNonIndexed ? g : g; return n; })), solid(0xd4c8b0));
  const inst = (geo, mat, pts) => {
    const m = new THREE.InstancedMesh(geo, mat, pts.length); const o = new THREE.Object3D();
    pts.forEach(([x, y, z, r], i) => { o.position.set(x, y, z); o.rotation.set(0, r, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.castShadow = m.receiveShadow = true; scene.add(m); return m;
  };
  inst(new THREE.BoxGeometry(3, 1.4, 2.2), solid(0xa19d94), acPts);
  inst(new THREE.BoxGeometry(1.1, 3.2, 1.1), solid(0x7c4436), chimPts);
}

// ---------- cars ----------
const sound = setupSound(document.getElementById('sound'));
const SOUND_HEIGHT = 150; // honks and stereos can only be heard when zoomed in closer than this
const ENGINE_HEIGHT = 220; // sports cars start to be heard here, and get steadily louder all the way in
{
  const CAR_COLS = [0x4a4a4c, 0x5a5856, 0xa8a49a, 0x8f8c86, 0x7d8084, 0x4a5468, 0x6e4038, 0x8f8270, 0x515c4c, 0x9b968c];
  const body = new THREE.BoxGeometry(1.9, .9, 4.4); body.translate(0, .65, 0);
  const cab = new THREE.BoxGeometry(1.62, .62, 2.2); cab.translate(0, 1.38, -.25);
  const mk = n => {
    const b = new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({ roughness: .5, metalness: .1 }), n);
    const c = new THREE.InstancedMesh(cab, solid(0x3a3f44, { roughness: .4 }), n);
    b.castShadow = c.castShadow = true; scene.add(b, c); return [b, c];
  };
  const o = new THREE.Object3D(), cc = new THREE.Color();
  const parked = [];
  for (const a of data.areas) {
    if (a.k !== 'parking') continue;
    let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; a.p.forEach(([x, z]) => { mnx = Math.min(mnx, x); mxx = Math.max(mxx, x); mnz = Math.min(mnz, z); mxz = Math.max(mxz, z); });
    for (let z = Math.ceil(mnz / 5.4) * 5.4; z < mxz; z += 5.4) for (let x = Math.ceil(mnx / 2.7) * 2.7 + 1.35; x < mxx; x += 2.7) {
      const zz = z + 1.25 + (rnd() < .5 ? 0 : 2.9);
      if (rnd() < .55 && inPoly(x, zz, a.p) && inPoly(x, zz - 2, a.p) && inPoly(x, zz + 2, a.p)) parked.push([x, zz, rnd() < .5 ? 0 : Math.PI]);
    }
  }
  const [pb, pc] = mk(parked.length);
  parked.forEach(([x, z, r], i) => { o.position.set(x, 0, z); o.rotation.set(0, r, 0); o.updateMatrix(); pb.setMatrixAt(i, o.matrix); pc.setMatrixAt(i, o.matrix); pb.setColorAt(i, cc.setHex(CAR_COLS[(rnd() * CAR_COLS.length) | 0])); });

  const lanes = data.roads.filter(r => ['motorway', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified'].includes(r.k) && r.p.length > 1).map(r => {
    const cum = [0]; for (let i = 1; i < r.p.length; i++) cum.push(cum[i - 1] + Math.hypot(r.p[i][0] - r.p[i - 1][0], r.p[i][1] - r.p[i - 1][1]));
    return { p: r.p, cum, len: cum[cum.length - 1], w: r.w, fast: r.k === 'motorway' };
  }).filter(l => l.len > 30);
  const total = lanes.reduce((s, l) => s + l.len * (l.fast ? 3 : 1), 0);
  const pick = () => { let t = rnd() * total; for (const l of lanes) { t -= l.len * (l.fast ? 3 : 1); if (t <= 0) return l; } return lanes[0]; };
  const N = 420, movers = [];
  for (let i = 0; i < N; i++) { const l = pick(); movers.push({ l, s: rnd() * l.len, dir: rnd() < .5 ? 1 : -1, v: (l.fast ? 22 : 9) * (.75 + rnd() * .5), lane: l.fast ? (rnd() < .5 ? 2 : 5.5) : l.w * .25 }); }
  const [mb, mc] = mk(N);
  movers.forEach((m, i) => mb.setColorAt(i, cc.setHex(CAR_COLS[(rnd() * CAR_COLS.length) | 0])));
  const NOISES = ['honk', 'stereo', 'beep beep', 'stereo', 'squeak'];
  // Music notes that hop around a car while its stereo is thumping.
  const NOTE_TIME = 4.2, HOP = .34; // seconds: how long the stereo plays, and one beat of it
  const notes = ['#f0d27a', '#e8a59a', '#a9c0e6', '#f3ead6', '#b9d49a', '#d9b3dd'].map((color, k) => {
    const map = tex(128, g => {
      const draw = (c, d) => { g.fillStyle = c; for (const [x, y, w, h] of k % 2 ? [[6, 20, 8, 6], [18, 17, 8, 6], [12, 6, 3, 16], [23, 4, 3, 15], [12, 4, 14, 5]] : [[8, 20, 9, 7], [14, 4, 3, 18], [17, 5, 5, 4], [20, 8, 4, 5]]) g.fillRect(x - d, y - d, w + d * 2, h + d * 2); };
      draw('#2b2d35', 2); draw(color, 0);
    });
    map.repeat.set(1, 1);
    const note = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, toneMapped: false })); note.visible = false; note.renderOrder = 5; scene.add(note); return note;
  });
  let thumper = null; // the car with the loud stereo: { i, start }
  function bounceNotes(x, z, now) {
    const t = (now - thumper.start) / 1000, size = view.h * .03;
    if (t > NOTE_TIME) { notes.forEach(n => { n.visible = false; }); thumper = null; return; }
    notes.forEach((n, k) => {
      const angle = k / notes.length * Math.PI * 2 + t * .5, hop = Math.abs(Math.sin((t / HOP + k % 2) * Math.PI / 2)), out = 3 + size * .5 + hop * size * .6;
      n.position.set(x + Math.cos(angle) * out, 6, z + Math.sin(angle) * out - hop * size * .4);
      n.scale.setScalar(size * (.85 + hop * .3)); n.material.rotation = Math.sin(t * 6 + k) * .25;
      n.material.opacity = Math.min(1, t / .4, (NOTE_TIME - t) / .8); n.visible = true;
    });
  }
  let upNext = []; // like a shuffled deck, so every noise gets its turn
  let last = performance.now(), quiet = 5;
  tickers.push(() => {
    const now = performance.now(), dt = Math.min(.1, (now - last) / 1000); last = now;
    const half = view.h * fovT, listening = view.h < SOUND_HEIGHT && (quiet -= dt) < 0, close = [];
    movers.forEach((m, i) => {
      m.s += m.v * dt * m.dir;
      if (m.s > m.l.len || m.s < 0) { m.dir *= -1; m.s = Math.max(0, Math.min(m.l.len, m.s)); }
      const { p, cum } = m.l; let k = 1; while (k < cum.length - 1 && cum[k] < m.s) k++;
      const t = (m.s - cum[k - 1]) / ((cum[k] - cum[k - 1]) || 1);
      const dx = p[k][0] - p[k - 1][0], dz = p[k][1] - p[k - 1][1], L = Math.hypot(dx, dz) || 1;
      const fx = dx / L * m.dir, fz = dz / L * m.dir;
      const x = p[k - 1][0] + dx * t - fz * m.lane, z = p[k - 1][1] + dz * t + fx * m.lane;
      o.position.set(x, 0, z); o.rotation.set(0, Math.atan2(fx, fz), 0); o.updateMatrix();
      mb.setMatrixAt(i, o.matrix); mc.setMatrixAt(i, o.matrix);
      if (listening && Math.abs(x - view.x) < half * camera.aspect && Math.abs(z - view.z) < half) close.push({ i, pan: (x - view.x) / (half * camera.aspect) * .8 });
      if (thumper?.i === i) bounceNotes(x, z, now);
    });
    if (close.length) { // one of the cars on screen makes a noise now and then
      const { i, pan } = close[(Math.random() * close.length) | 0];
      if (!upNext.length) upNext = [...NOISES];
      const noise = upNext.splice((Math.random() * upNext.length) | 0, 1)[0], played = sound.traffic(noise, { pan, vol: 1 - .4 * view.h / SOUND_HEIGHT });
      if (played && noise === 'stereo') thumper = { i, start: now };
      quiet = 7 + Math.random() * 11;
    }
    mb.instanceMatrix.needsUpdate = mc.instanceMatrix.needsUpdate = true;
  });
  addSportsCar(lanes);
}

// ---------- the sports car ----------
// Every so often a red or yellow car races through whatever part of the map is on screen.
function addSportsCar(lanes) {
  const SHOW_HEIGHT = 400, COLORS = [0xe0241b, 0xffc414];
  const paint = new THREE.MeshStandardMaterial({ roughness: .25, metalness: .2 }), glass = solid(0x14181d, { roughness: .2 });
  const car = new THREE.Group(); car.visible = false; scene.add(car);
  const part = (w, h, l, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat); m.position.set(0, y, z); m.castShadow = true; car.add(m); };
  part(2.1, .6, 4.7, .55, 0, paint); part(1.6, .45, 1.9, 1.05, -.3, glass); part(1.5, .06, 1, 1.3, -.4, paint); part(2.1, .08, .5, 1.25, -2.2, paint);
  const fade = document.createElement('canvas'); fade.width = 1; fade.height = 32;
  const g = fade.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 32); grad.addColorStop(0, 'rgba(255,255,255,.75)'); grad.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = grad; g.fillRect(0, 0, 1, 32);
  const streak = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(fade), transparent: true, depthWrite: false });
  for (const x of [-.8, .8]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.35, 15), streak); m.rotation.x = -Math.PI / 2; m.rotation.z = Math.PI; m.position.set(x, .5, -9.8); m.scale.y = -1; car.add(m); }

  // The map stores a street as many short pieces. Find where they meet, so the car can carry on from one to the next.
  const key = p => `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`, junctions = new Map();
  for (const l of lanes) l.p.forEach((p, i) => { const k = key(p); if (!junctions.has(k)) junctions.set(k, []); junctions.get(k).push([l, i]); });
  const heading = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
  function extend(path, used, distance) {
    while (distance > 0) {
      const end = path.at(-1), h = heading(path.at(-2), end); let best, straightest = -.2; // go as straight as possible, and turn if we must
      for (const [l, i] of junctions.get(key(end))) {
        if (used.has(l)) continue;
        for (const p of [l.p.slice(i), l.p.slice(0, i + 1).reverse()]) {
          if (p.length < 2) continue;
          const n = heading(p[0], p[1]), straight = h[0] * n[0] + h[1] * n[1];
          if (straight > straightest) { straightest = straight; best = { l, p }; }
        }
      }
      if (!best) return;
      used.add(best.l); path.push(...best.p.slice(1));
      for (let i = 1; i < best.p.length; i++) distance -= Math.hypot(best.p[i][0] - best.p[i - 1][0], best.p[i][1] - best.p[i - 1][1]);
    }
  }
  // Swap each sharp corner for a short curve, so the car steers around it.
  function roundCorners(path) {
    const out = [path[0]], corners = [];
    for (let i = 1; i < path.length - 1; i++) {
      const [a, b, c] = [path[i - 1], path[i], path[i + 1]], h = heading(a, b), n = heading(b, c);
      if (h[0] * n[0] + h[1] * n[1] > .9) { out.push(b); continue; }
      const cut = Math.min(9, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, Math.hypot(c[0] - b[0], c[1] - b[1]) / 2);
      for (let k = 0; k <= 8; k++) { const t = k / 8, u = -cut * (1 - t) ** 2, w = cut * t ** 2; out.push([b[0] + h[0] * u + n[0] * w, b[1] + h[1] * u + n[1] * w]); }
      corners.push(out.length - 5);
    }
    return { path: [...out, path.at(-1)], corners };
  }
  const onScreen = (p, extra) => { const half = view.h * fovT; return Math.abs(p[0] - view.x) < half * camera.aspect + extra && Math.abs(p[1] - view.z) < half + extra; };
  function findRoute() {
    const near = lanes.filter(l => l.p.some((b, i) => { // any street with a point well inside the screen
      if (!i) return onScreen(b, -10);
      const a = l.p[i - 1], n = Math.ceil((l.cum[i] - l.cum[i - 1]) / 15);
      for (let k = 1; k <= n; k++) if (onScreen([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], -10)) return true;
    }));
    for (let i = 0; i < 12 && near.length; i++) {
      const l = near[(Math.random() * near.length) | 0], used = new Set([l]), reach = view.h * fovT * camera.aspect * 2 + 120;
      const line = Math.random() < .5 ? [...l.p] : [...l.p].reverse();
      extend(line, used, reach); line.reverse(); extend(line, used, reach); // now runs both ways from where we started
      const { path, corners } = roundCorners(line);
      if (onScreen(path[0], 20) || onScreen(path.at(-1), 20)) continue; // don't let it pop in or vanish in plain sight
      const cum = [0]; for (let k = 1; k < path.length; k++) cum.push(cum[k - 1] + Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]));
      let start = 0; while (start < path.length - 2 && !onScreen(path[start + 1], 60)) start++; // skip the part nobody would see
      const top = l.fast ? 90 : 62;
      return { path, cum, corners: corners.map(k => cum[k]), s: cum[start], v: top, top, lane: l.fast ? 3.75 : .3, heard: false, seen: false };
    }
  }

  let run = null, wait = 4, last = performance.now();
  tickers.push(() => {
    const now = performance.now(), dt = Math.min(.1, (now - last) / 1000); last = now;
    sound.setEngineVolume((ENGINE_HEIGHT - view.h) / (ENGINE_HEIGHT - MIN_HEIGHT)); // a straight line from 0 to 1
    if (!run) {
      if (view.h > SHOW_HEIGHT || (wait -= dt) > 0) return;
      run = findRoute(); wait = run ? 10 + Math.random() * 12 : 2;
      if (run) paint.color.setHex(COLORS[(Math.random() * COLORS.length) | 0]);
      return;
    }
    const slow = run.corners.some(c => c - run.s < 34 && run.s - c < 6); // brake into corners, then speed off again
    run.v += THREE.MathUtils.clamp((slow ? 20 : run.top) - run.v, -120 * dt, 50 * dt);
    run.s += run.v * dt; const { path, cum, v } = run;
    if (run.s >= cum.at(-1)) { run = null; car.visible = false; return; }
    let k = 1; while (cum[k] < run.s) k++;
    const [fx, fz] = heading(path[k - 1], path[k]), t = run.s - cum[k - 1];
    const x = path[k - 1][0] + fx * t - fz * run.lane, z = path[k - 1][1] + fz * t + fx * run.lane;
    car.position.set(x, 0, z); car.rotation.y = Math.atan2(fx, fz); car.visible = true;
    const visible = onScreen([x, z], 30); run.seen ||= visible;
    if (run.seen && !visible) { run = null; car.visible = false; return; }
    if (run.heard) return;
    const rx = view.x - x, rz = view.z - z, peak = (rx * fx + rz * fz) / v, miss = Math.abs(rx * fz - rz * fx), half = view.h * fovT;
    if (peak < .15 || peak > 1) return;
    run.heard = sound.sportsCar({ peak, miss, speed: v, pan: s => (x + fx * v * s - view.x) / (half * camera.aspect) });
  });
}


scene.add(new THREE.HemisphereLight(0xeef0ff, 0x6a6a45, 1.3));
const sun = new THREE.DirectionalLight(0xffe6c4, 3.1);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0015; sun.shadow.normalBias = 2.2;
scene.add(sun, sun.target);
const SUN_DIR = new THREE.Vector3(-0.62, 0.95, 0.48).normalize();

// Badge colors for each category: main color, then the darker edge.
const CATEGORY_COLORS = {
  landmark: ['#94503f', '#5a2c23'], academics: ['#4f5c78', '#2c3448'], arts: ['#725f84', '#43364e'], athletics: ['#a0483f', '#5e241f'],
  housing: ['#6b7a4a', '#3c4529'], 'student-life': ['#4f7a78', '#294442'], food: ['#a98652', '#664b28'], shopping: ['#8a7a5c', '#4d4331'],
};
// Turns latitude and longitude into map meters, the same way fetch_map_data.py does.
const toMap = s => [(s.longitude + 96.7830) * Math.cos(THREE.MathUtils.degToRad(32.8420)) * 111320, -(s.latitude - 32.8420) * 110540];
const SPOTS = (await getSpots()).map(s => {
  const [c, d] = CATEGORY_COLORS[s.category.slug];
  return { name: s.name, no: s.number, icon: s.icon, p: toMap(s), y: 18, c, d };
});
document.getElementById('spot-count').textContent = SPOTS.length;
const ICONS = {
  hall: '<path d="M3 12L16 4l13 8z" fill="#fff"/><path d="M5 14h4v11H5zM11 14h4v11h-4zM17 14h4v11h-4zM23 14h4v11h-4zM3 26h26v3H3z" fill="#fff"/>',
  bed: '<path d="M3 8h3v11h23v8h-3v-4H6v4H3z" fill="#fff"/><path d="M8 12h7v5H8zM17 12h12v5H17z" fill="#fff"/>',
  fork: '<path d="M7 3h2v8h1V3h2v8h1V3h2v9a4 4 0 0 1-3 4v13H10V16a4 4 0 0 1-3-4zM20 3c4 1 5 6 5 13h-3v13h-3V3z" fill="#fff"/>',
  gear: '<circle cx="16" cy="16" r="9" fill="#fff"/><path d="M14 2h4v28h-4zM2 14h28v4H2zM5 8l3-3 19 19-3 3zM24 5l3 3L8 27l-3-3z" fill="#fff"/><circle cx="16" cy="16" r="4" fill="currentColor"/>',
  flask: '<path d="M12 3h8v3h-1v7l8 14a2 2 0 0 1-2 3H7a2 2 0 0 1-2-3l8-14V6h-1z" fill="#fff"/><path d="M11 20h10l4 7H7z" fill="currentColor"/>',
  scales: '<path d="M15 4h2v22h5v3H10v-3h5zM5 7h22v2H5z" fill="#fff"/><path d="M7 9l5 10H2zM25 9l5 10H20z" fill="#fff"/>',
  star: '<path d="M16 2l4 10h10l-8 6 3 11-9-7-9 7 3-11-8-6h10z" fill="#fff"/>',
  stage: '<path d="M3 4h26v4H3zM3 8h7c0 9-2 14-7 17zM29 8h-7c0 9 2 14 7 17zM3 26h26v3H3z" fill="#fff"/>',
  palette: '<path d="M16 4C8 4 3 9 3 16s6 12 12 12c3 0 2-3 1-5s1-4 4-4h5c3 0 4-2 4-5 0-6-6-10-13-10z" fill="#fff"/><g fill="currentColor"><circle cx="9" cy="14" r="2"/><circle cx="14" cy="9" r="2"/><circle cx="21" cy="10" r="2"/></g>',
  cap: '<path d="M1 12l15-7 15 7-15 7z" fill="#fff"/><path d="M8 17v6c4 4 12 4 16 0v-6l-8 4zM27 14h2v10h-2z" fill="#fff"/>',
  chip: '<path d="M8 8h16v16H8zM11 3h2v26h-2zM19 3h2v26h-2zM3 11h26v2H3zM3 19h26v2H3z" fill="#fff"/><path d="M12 12h8v8h-8z" fill="currentColor"/>',
  flag: '<path d="M6 3h3v26H6zM9 4h18l-5 6 5 6H9z" fill="#fff"/>',
  shield: '<path d="M16 3l11 4v9c0 7-5 11-11 13C10 27 5 23 5 16V7z" fill="#fff"/>',
  cross: '<path d="M12 4h8v8h8v8h-8v8h-8v-8H4v-8h8z" fill="#fff"/>',
  briefcase: '<path d="M11 5h10v5h7v17H4V10h7zm3 3v2h4V8z" fill="#fff"/><path d="M4 17h24v2H4z" fill="currentColor"/>',
  trophy: '<path d="M9 4h14v9a7 7 0 0 1-5 7v4h5v4H9v-4h5v-4a7 7 0 0 1-5-7zM3 6h5v3H6c0 3 1 4 3 5v3C5 16 3 12 3 6zM29 6h-5v3h2c0 3-1 4-3 5v3c4-1 6-5 6-11z" fill="#fff"/>',
  track: '<rect x="3" y="8" width="26" height="16" rx="8" stroke="#fff" stroke-width="3" fill="none"/><path d="M10 15h12v2H10z" fill="#fff"/>',
  dumbbell: '<path d="M3 11h3v10H3zM7 8h4v16H7zM11 14h10v4H11zM21 8h4v16h-4zM26 11h3v10h-3z" fill="#fff"/>',
  tennis: '<circle cx="16" cy="16" r="12" fill="#fff"/><path d="M7 8c6 5 6 11 0 16M25 8c-6 5-6 11 0 16" stroke="currentColor" stroke-width="2" fill="none"/>',
  wave: '<path d="M2 12c5-5 9 5 14 0s9 5 14 0M2 21c5-5 9 5 14 0s9 5 14 0" stroke="#fff" stroke-width="3" fill="none"/>',
  tree: '<path d="M14 20h4v9h-4z" fill="#fff"/><circle cx="16" cy="12" r="9" fill="#fff"/>',

  dome: '<path d="M4 26h24v3H4zM6 15h20v10H6z" fill="#fff"/><path d="M8 15a8 8 0 0 1 16 0z" fill="#fff"/><rect x="15" y="3" width="2" height="5" fill="#fff"/><path d="M9 17v7M13 17v7M19 17v7M23 17v7" stroke="currentColor" stroke-width="1.6"/>',
  book: '<path d="M5 6h9a3 3 0 0 1 2 1 3 3 0 0 1 2-1h9v20h-9a2 2 0 0 0-2 1 2 2 0 0 0-2-1H5z" fill="#fff"/><path d="M16 8v18" stroke="currentColor" stroke-width="1.6"/>',
  chapel: '<path d="M16 2l3 8h-6zM11 10h10v18H11z" fill="#fff"/><path d="M6 18h20v10H6z" fill="#fff"/><path d="M16 21v7" stroke="currentColor" stroke-width="2.5"/>',
  ball: '<circle cx="16" cy="16" r="12" fill="#fff"/><path d="M4 16h24M16 4v24M8 7c5 5 5 13 0 18M24 7c-5 5-5 13 0 18" stroke="currentColor" stroke-width="1.6" fill="none"/>',
  football: '<ellipse cx="16" cy="16" rx="13" ry="8" fill="#fff" transform="rotate(-30 16 16)"/><path d="M11 21l10-10M13 15l2 2M15 13l2 2M17 11l2 2" stroke="currentColor" stroke-width="1.6"/>',
  bagel: '<circle cx="16" cy="16" r="12" fill="#fff"/><circle cx="16" cy="16" r="4.5" fill="currentColor"/><g fill="currentColor"><circle cx="9" cy="11" r="1"/><circle cx="22" cy="9" r="1"/><circle cx="24" cy="19" r="1"/><circle cx="11" cy="23" r="1"/><circle cx="17" cy="25" r="1"/></g>',
  shop: '<path d="M4 12l3-7h18l3 7z" fill="#fff"/><path d="M6 13h20v14H6z" fill="#fff"/><path d="M13 27v-8h6v8" fill="currentColor"/>',
  train: '<rect x="7" y="4" width="18" height="20" rx="4" fill="#fff"/><rect x="10" y="8" width="12" height="7" fill="currentColor"/><circle cx="12" cy="19" r="1.6" fill="currentColor"/><circle cx="20" cy="19" r="1.6" fill="currentColor"/><path d="M10 24l-3 5M22 24l3 5" stroke="#fff" stroke-width="2"/>',
};
const layer = document.getElementById('markers');
SPOTS.forEach((s, i) => {
  const el = document.createElement('div'); el.className = 'mk'; el.dataset.no = s.no;
  el.innerHTML = `<div class="shadow" style="animation-delay:${-i * .23}s"></div><div class="bob" style="animation-delay:${-i * .23}s"><div class="coin" style="--c:${s.c};--d:${s.d};color:${s.d};animation-delay:${-i * .4}s"><svg viewBox="0 0 32 32">${ICONS[s.icon] || ICONS.hall}</svg></div></div><div class="tag"><i>#${s.no}</i>${s.name}</div>`;
  el.addEventListener('click', () => { flyTo(s.p[0], s.p[1], 170); openCard(s.no); });
  layer.appendChild(el); s.el = el; s.v = new THREE.Vector3(s.p[0], s.y, s.p[1]);
});

const view = { x: 120, z: -60, h: 1150 };
let target = { x: -120, z: -200, h: 420 }, flying = true;
const MIN_HEIGHT = 70, MAX_HEIGHT = 2200, ZOOM_SPEED = .01;
let zoom = null; // where the scroll wheel is heading: { h, mx, my }
const fovT = Math.tan(THREE.MathUtils.degToRad(33));
function flyTo(x, z, h) { zoom = null; target = { x, z, h }; flying = true; }
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

let drag = null;
canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; flying = false; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  if (!drag) return; const k = 2 * view.h * fovT / innerHeight;
  view.x -= (e.clientX - drag.x) * k; view.z -= (e.clientY - drag.y) * k; drag = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener('pointerup', () => drag = null);
canvas.addEventListener('wheel', e => {
  e.preventDefault(); flying = false;
  const h = (zoom ? zoom.h : view.h) * Math.exp(THREE.MathUtils.clamp(e.deltaY, -120, 120) * ZOOM_SPEED);
  zoom = { h: THREE.MathUtils.clamp(h, MIN_HEIGHT, MAX_HEIGHT), mx: e.clientX - innerWidth / 2, my: e.clientY - innerHeight / 2 };
}, { passive: false });

const tmp = new THREE.Vector3();
function frame() {
  if (flying) {
    view.x += (target.x - view.x) * .045; view.z += (target.z - view.z) * .045; view.h += (target.h - view.h) * .045;
    if (Math.abs(target.h - view.h) < 1 && Math.hypot(target.x - view.x, target.z - view.z) < 1) flying = false;
  }
  if (zoom) { // glide there, keeping the point under the mouse still
    const nh = view.h * (zoom.h / view.h) ** .28, k = 2 * (view.h - nh) * fovT / innerHeight;
    view.x += zoom.mx * k; view.z += zoom.my * k; view.h = nh;
    if (Math.abs(zoom.h / view.h - 1) < .002) zoom = null;
  }
  view.x = THREE.MathUtils.clamp(view.x, -1200, 1250); view.z = THREE.MathUtils.clamp(view.z, -1150, 1050);
  camera.position.set(view.x, view.h, view.z); camera.lookAt(view.x, 0, view.z);

  const half = view.h * fovT * Math.max(camera.aspect, 1) * 1.25 + 60;
  const sc = sun.shadow.camera; sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.near = 10; sc.far = 3000 + half * 2; sc.updateProjectionMatrix();
  sun.target.position.set(view.x, 0, view.z); sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 1200 + half);

  tickers.forEach(f => f());
  renderer.render(scene, camera);
  for (const s of SPOTS) {
    tmp.copy(s.v).project(camera);
    const x = (tmp.x + 1) / 2 * innerWidth, y = (1 - tmp.y) / 2 * innerHeight;
    s.el.style.transform = `translate(${x}px, ${y}px)`;
    s.el.style.display = tmp.z < 1 && x > -60 && x < innerWidth + 60 && y > -60 && y < innerHeight + 60 ? '' : 'none';
  }
  requestAnimationFrame(frame);
}
frame();
const ld = document.getElementById('loading'); ld.style.opacity = 0; setTimeout(() => ld.remove(), 700);

const start = SPOTS.find(s => s.no === new URLSearchParams(location.search).get('spot'));
if (start) start.el.click();
