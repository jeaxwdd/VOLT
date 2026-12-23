// Online scene. Built for frame rate: a whole map is one mesh (one draw call) with
// shading baked into vertex colours, players are unlit meshes with
// their shading baked in too.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mapImage, loadPictures } from './mapPictures.js';
import { MODES, MAPS, SIZES, BOTS, SKILLS, LEVELS, mapsFor } from '../../shared/maps.mjs';
import { LOBBY, HALL, SIDES, BOOTHS, DRILLS, COURSES, ACCENT, DOOR_Z, PLANTS, TREES, TANKS, LAMPS, WOODS, laneMap, targetX } from '../../shared/freeroom.mjs';
import { rampLine, rampSpot } from '../../shared/physics.mjs';
import { Board, Pointer } from './boards.js';
import { t } from '../core/i18n.js';
import { ITEMS, PAY } from '../../shared/casino.mjs';
import { HATS } from './hats.js';
import { details, litGeometry, litSteps, concrete, planks, hallLight, paintSky } from './mapLook.js';
import { OUTFITS, FACES as MASKS, BACKS } from './clothes.js';
import { CHARS } from './chars.js';
import { DANCES } from './dances.js';
import { valueAt } from '../weapons/knives.js';

const FONT = "Bahnschrift, 'Segoe UI', sans-serif";
// Face light: +x, -x, +y, -y, +z, -z
const SHADE = [0.72, 0.72, 1, 0.45, 0.86, 0.86];
const FACES = [ // normal axis, the four corners (x,y,z picks low/high), uv axes
  [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1], 'z', 'y'],
  [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0], 'z', 'y'],
  [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0], 'x', 'z'],
  [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], 'x', 'z'],
  [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1], 'x', 'y'],
  [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0], 'x', 'y']
];

function boxesGeometry(boxes) {
  const n = boxes.length * 24;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const index = [];
  const c = new THREE.Color();
  let v = 0;
  for (const b of boxes) {
    c.setHex(b.c ?? 0xffffff);
    FACES.forEach((f, side) => {
      for (let k = 0; k < 4; k++) {
        const p = { x: f[k][0] ? b.x1 : b.x0, y: f[k][1] ? b.y1 : b.y0, z: f[k][2] ? b.z1 : b.z0 };
        pos.set([p.x, p.y, p.z], (v + k) * 3);
        // darker towards the ground: soft contact shadows for free
        const l = b.glow ? 1 : SHADE[side] * (side !== 2 && side !== 3 && !f[k][1] && b.y1 - b.y0 > 0.3 ? 0.74 : 1);
        col.set([c.r * l, c.g * l, c.b * l], (v + k) * 3);
        uv.set([p[f[4]], p[f[5]]], (v + k) * 2);
      }
      index.push(v, v + 1, v + 2, v, v + 2, v + 3);
      v += 4;
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

// Surf ramps: two steep sides, the ends, and bright lines along the ridge and the lower edges. Bends are drawn in pieces
function rampsGeometry(list) {
  const pos = [], col = [], uv = [], index = [], c = new THREE.Color();
  const quad = (pts, hex, l, tex) => { const v = pos.length / 3; c.setHex(hex); pts.forEach((p, i) => { pos.push(...p); const s = l * (tex && i > 1 ? 0.72 : 1); col.push(c.r * s, c.g * s, c.b * s); uv.push(...(tex ? tex[i] : [0.5, 0.5])); }); index.push(v, v + 1, v + 2, v, v + 2, v + 3); };
  for (const { ramp, c: hex } of list) {
    const { w, h } = ramp, { long } = rampLine(ramp), slope = Math.hypot(w / 2, h), n = ramp.c ? 24 : 1;
    // a point on the side s (1 = right), k = 0 at the ridge, 1 at the lower edge, a little above the surface
    const at = (d, s, k, lift = 0) => { const q = rampSpot(ramp, d), o = s * (w / 2 * k + lift * h / slope); return [q.x - q.uz * o, q.y - h * k + lift * w / 2 / slope, q.z + q.ux * o]; };
    for (let i = 0; i < n; i++) {
      const d0 = long * i / n, d1 = long * (i + 1) / n;
      for (const s of [1, -1]) {
        quad([at(d0, s, 0), at(d1, s, 0), at(d1, s, 1), at(d0, s, 1)], hex, s > 0 ? 1 : 0.86, [[d0, 0], [d1, 0], [d1, slope], [d0, slope]]);
        for (const [k0, k1] of [[0, 0.018], [0.98, 1]]) quad([at(d0, s, k0, 0.03), at(d1, s, k0, 0.03), at(d1, s, k1, 0.03), at(d0, s, k1, 0.03)], 0xffffff, 1);
      }
      quad([at(d0, -1, 1), at(d1, -1, 1), at(d1, 1, 1), at(d0, 1, 1)], hex, 0.4);
    }
    for (const s of [1, -1]) for (let d = 5; d < long - 2; d += 9) for (const e of [-1, 1]) // arrows show the way, at the height where one surfs
      quad([at(d, s, 0.5, 0.03), at(d + 0.7, s, 0.5, 0.03), at(d - 1.1, s, 0.5 + e * 0.12, 0.03), at(d - 1.8, s, 0.5 + e * 0.12, 0.03)], 0xffffff, 0.92);
    for (const d of [0, long]) quad([at(d, 1, 0), at(d, 1, 1), at(d, -1, 1), at(d, 1, 0)], hex, 0.6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

export function canvasTexture(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// 1 m grid: gives a sense of speed and distance
const gridTexture = () => {
  const t = canvasTexture(128, 128, (g) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 3; g.strokeRect(0, 0, 128, 128);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

// ---------- players ----------
// Every body part is one mesh made of round shapes. Light is baked into the vertex colours,
// so all players share one unlit material. `true` = takes the colour of the player or team.
const at = (g, x, y, z) => g.translate(x, y, z);
const barrel = (top, bottom, h, flat) => new THREE.CylinderGeometry(top, bottom, h, 14).scale(1, 1, flat);
const cube = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const limb = (a, b, radius, end = radius) => {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), d = q.clone().sub(p), l = d.length();
  const g = mergeGeometries([new THREE.CylinderGeometry(end, radius, l, 9), at(new THREE.SphereGeometry(radius, 9, 6), 0, -l / 2, 0), at(new THREE.SphereGeometry(end, 9, 6), 0, l / 2, 0)]);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return g.translate(...p.add(q).multiplyScalar(0.5).toArray());
};
const VEST = 0x33373e, PANTS = 0x4b4f55, BOOT = 0x1d1e21, SKIN = 0xc99a78, GLOVE = 0x24262a, STEEL = 0x2b2d32;
const SHAPES = {
  body: () => [
    [at(barrel(0.16, 0.15, 0.2, 0.74), 0, 0.93, 0), PANTS], [at(barrel(0.168, 0.168, 0.05, 0.78), 0, 1.03, 0), BOOT],
    [at(barrel(0.215, 0.16, 0.42, 0.62), 0, 1.24, 0), 0xffffff, true], [at(barrel(0.2, 0.182, 0.33, 0.82), 0, 1.22, 0), VEST],
    ...[-0.105, 0, 0.105].map(x => [at(cube(0.085, 0.12, 0.05), x, 1.13, -0.165 + Math.abs(x) * 0.25), 0x282b31]),
    [at(cube(0.13, 0.06, 0.02), 0, 1.31, -0.168), 0xffffff, true],
    ...[-1, 1].flatMap(k => [[at(new THREE.SphereGeometry(0.085, 10, 8), 0.22 * k, 1.39, 0), 0xffffff, true], [at(cube(0.055, 0.03, 0.3), 0.1 * k, 1.44, 0), VEST]]),
    [at(cube(0.27, 0.32, 0.12), 0, 1.25, 0.19), 0xb4b4b4, true], [at(cube(0.2, 0.12, 0.05), 0, 1.18, 0.265), 0x8c8c8c, true],
    [at(new THREE.CylinderGeometry(0.058, 0.07, 0.12, 10), 0, 1.48, 0), GLOVE]
  ],
  head: () => [
    [at(new THREE.SphereGeometry(0.112, 14, 10).scale(0.92, 1.12, 1), 0, 0.1, -0.005), SKIN], [at(new THREE.SphereGeometry(0.108, 12, 6, 0, Math.PI * 2, Math.PI * 0.56).scale(1, 1.2, 1.08), 0, 0.095, -0.006), GLOVE],
    [at(new THREE.SphereGeometry(0.148, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.53).scale(0.95, 1, 1.08), 0, 0.135, 0.008), 0xffffff, true], [at(barrel(0.146, 0.142, 0.022, 1.12), 0, 0.125, 0.008), 0x8c8c8c, true],
    [at(cube(0.19, 0.065, 0.05), 0, 0.105, -0.103), 0x14181f], [at(cube(0.16, 0.022, 0.012), 0, 0.116, -0.131), 0x6f93ad],
    ...[-1, 1].map(k => [at(cube(0.035, 0.09, 0.08), 0.128 * k, 0.085, 0.01), VEST])
  ],
  thigh: () => [[limb([0, -0.01, 0], [0, -0.41, 0], 0.088, 0.068), PANTS], [at(cube(0.05, 0.13, 0.1), 0.085, -0.17, 0), VEST]],
  shin: () => [[limb([0, 0, 0], [0, -0.36, 0.01], 0.068, 0.054), PANTS], [at(cube(0.1, 0.12, 0.05), 0, -0.01, -0.06), VEST],
    [at(new THREE.CylinderGeometry(0.062, 0.068, 0.16, 10), 0, -0.36, 0.01), BOOT]],
  foot: () => [[at(cube(0.108, 0.075, 0.17), 0, -0.04, -0.005), BOOT], [at(cube(0.1, 0.058, 0.1), 0, -0.049, -0.12), BOOT], [at(cube(0.116, 0.018, 0.275), 0, -0.071, -0.036), 0x0f1012]],
  hands: () => [-1, 1].flatMap(k => [ // without a gun, in the casino
    [limb([0.225 * k, 0.02, 0], [0.285 * k, -0.26, 0.02], 0.068, 0.055), 0xffffff, true], [limb([0.285 * k, -0.26, 0.02], [0.27 * k, -0.5, -0.07], 0.053, 0.043), 0xd0d0d0, true], [new THREE.SphereGeometry(0.052, 9, 7).scale(0.8, 1.3, 1).translate(0.268 * k, -0.56, -0.09), GLOVE]
  ]),
  blade: () => [ // right hand forward with the knife, left hand up as a guard
    [limb([0.225, 0.02, 0], [0.3, -0.22, -0.1], 0.068, 0.055), 0xffffff, true], [limb([0.3, -0.22, -0.1], [0.17, -0.1, -0.36], 0.053, 0.043), 0xd0d0d0, true], [new THREE.SphereGeometry(0.054, 9, 7).translate(0.16, -0.09, -0.39), GLOVE],
    [limb([-0.225, 0.02, 0], [-0.29, -0.2, -0.08], 0.068, 0.055), 0xffffff, true], [limb([-0.29, -0.2, -0.08], [-0.12, -0.08, -0.3], 0.053, 0.043), 0xd0d0d0, true], [new THREE.SphereGeometry(0.052, 9, 7).translate(-0.1, -0.07, -0.32), GLOVE],
    [cube(0.026, 0.13, 0.034).rotateX(-0.7).translate(0.155, -0.08, -0.4), 0x17181b], [cube(0.034, 0.018, 0.075).rotateX(-0.7).translate(0.152, -0.025, -0.45), 0x17181b],
    [new THREE.ConeGeometry(0.024, 0.27, 4).scale(0.35, 1, 1.15).rotateX(-0.7).translate(0.15, 0.08, -0.535), 0xaeb4bd]
  ],
  // a zombie reaches for you
  claws: () => [-1, 1].flatMap(k => [[limb([0.225 * k, 0.02, 0], [0.235 * k, -0.02, -0.29], 0.068, 0.055), 0xffffff, true], [limb([0.235 * k, -0.02, -0.29], [0.17 * k, 0.03 + 0.03 * k, -0.56], 0.053, 0.043), 0xd0d0d0, true], [new THREE.SphereGeometry(0.054, 9, 7).scale(1, 0.7, 1.2).translate(0.165 * k, 0.03 + 0.03 * k, -0.62), GLOVE]]),
  // one arm in two pieces, for dancing: they hang straight down from the shoulder and from the elbow
  upper: () => [[limb([0, 0, 0], [0, -0.27, 0], 0.068, 0.055), 0xffffff, true]],
  lower: () => [[limb([0, 0, 0], [0, -0.25, 0], 0.053, 0.043), 0xd0d0d0, true], [new THREE.SphereGeometry(0.052, 9, 7).scale(0.85, 1.25, 1).translate(0, -0.31, 0), GLOVE]],
  // both arms and the gun they hold, see GUNS
  arms: (id) => {
    const g = GUNS[id] || GUNS.ak47, sphere = (x, y, z) => [new THREE.SphereGeometry(0.052, 9, 7).translate(x, y, z), GLOVE];
    if (g.side) return [ // a pistol: both hands in front of the chest
      [limb([0.225, 0.02, 0], [0.27, -0.13, -0.24], 0.068, 0.055), 0xffffff, true], [limb([0.27, -0.13, -0.24], [0.06, 0, -0.5], 0.053, 0.043), 0xd0d0d0, true], sphere(0.045, 0.005, -0.53),
      [limb([-0.225, 0.02, 0], [-0.22, -0.16, -0.24], 0.068, 0.055), 0xffffff, true], [limb([-0.22, -0.16, -0.24], [0, -0.015, -0.49], 0.053, 0.043), 0xd0d0d0, true], sphere(0.012, -0.015, -0.525),
      ...gunShape(g)
    ];
    return [
      [limb([0.225, 0.02, 0], [0.3, -0.21, -0.08], 0.068, 0.055), 0xffffff, true], [limb([0.3, -0.21, -0.08], [0.12, -0.14, -0.2], 0.053, 0.043), 0xd0d0d0, true], sphere(0.1, -0.13, -0.22),
      [limb([-0.225, 0.02, 0], [-0.2, -0.2, -0.24], 0.068, 0.055), 0xffffff, true], [limb([-0.2, -0.2, -0.24], [0.02, -0.11, -0.53], 0.053, 0.043), 0xd0d0d0, true], sphere(0.05, -0.105, -0.55),
      ...gunShape(g)
    ];
  }
};
// The guns as others see them, all distances forward in metres: end of the barrel, body and handguard colour, magazine
// [where, how long, how tilted], silencer [length, radius], and what makes each one easy to recognise
const DARK = 0x17181b, WOOD = 0x8a5630, GREY = 0x3a3d43;
const GUNS = {
  ak47: { end: 0.93, body: STEEL, guard: WOOD, stock: WOOD, mag: [0.38, 0.2, 0.42] },
  m4a1: { end: 0.84, body: GREY, guard: STEEL, stock: STEEL, mag: [0.36, 0.17, 0.12], mute: [0.24, 0.021], handle: true },
  vandal: { end: 0.9, body: 0x2f3038, guard: 0x2f3038, stock: STEEL, mag: [0.37, 0.18, 0.28], mark: 0xd8443c },
  phantom: { end: 0.78, body: 0x3c4450, guard: 0x3c4450, stock: STEEL, mag: [0.36, 0.16, 0.1], mute: [0.24, 0.027], mark: 0x4fd6b0 },
  awp: { end: 1.18, body: 0x55603f, guard: 0x55603f, stock: 0x55603f, mag: [0.38, 0.08, 0], scope: 0.3, thick: 0.017 },
  mp9: { end: 0.72, body: STEEL, guard: STEEL, stock: GREY, mag: [0.36, 0.22, 0.05], thin: true },
  spectre: { end: 0.66, body: 0x2c2a38, guard: 0x2c2a38, stock: STEEL, mag: [0.37, 0.2, 0.16], mute: [0.17, 0.027], mark: 0x9b7bff, thin: true },
  deagle: { side: true, end: 0.82, body: 0xaeb4bd, high: 0.052 },
  usps: { side: true, end: 0.72, body: STEEL, high: 0.04, mute: [0.17, 0.018] },
  glock: { side: true, end: 0.72, body: DARK, high: 0.042 },
  sheriff: { side: true, end: 0.84, body: 0x7d838f, high: 0.044, mark: 0xc98545, drum: true }
};
function gunShape(g) {
  const X = g.side ? 0.028 : 0.09, out = [];
  const box = (f0, f1, y0, y1, w, hex, tilt = 0) => out.push([cube(w, y1 - y0, f1 - f0).rotateX(tilt).translate(X, (y0 + y1) / 2, -(f0 + f1) / 2), hex]);
  const tube = (f0, f1, y, r, hex) => out.push([new THREE.CylinderGeometry(r, r, f1 - f0, 9).rotateX(Math.PI / 2).translate(X, y, -(f0 + f1) / 2), hex]);
  if (g.side) {
    const y = 0.06 + g.high / 2;
    if (g.drum) { box(0.5, 0.6, 0.06, 0.115, 0.03, g.body); tube(0.555, 0.61, y, 0.027, STEEL); box(0.6, g.end, y - 0.012, y + 0.024, 0.026, g.body); box(0.62, g.end - 0.01, y - 0.004, y + 0.002, 0.028, g.mark); }
    else { box(0.48, g.end, 0.06, 0.06 + g.high, 0.032, g.body); box(0.49, g.end - 0.03, 0.045, 0.062, 0.028, DARK); }
    box(0.485, 0.53, -0.045, 0.06, 0.03, g.drum ? g.mark : DARK, 0.22);
    box(0.5, 0.515, 0.06 + g.high, 0.072 + g.high, 0.02, DARK);
    if (g.mute) tube(g.end, g.end + g.mute[0], y, g.mute[1], DARK);
    return out;
  }
  const w = g.thin ? 0.046 : 0.052, [mf, ml, mt] = g.mag;
  box(-0.04, 0.16, -0.105, -0.015, 0.042, g.stock); box(0.12, 0.2, -0.05, -0.02, 0.03, DARK);
  box(0.16, 0.44, -0.075, 0.008, w, g.body); box(0.44, g.scope ? 0.72 : 0.66, -0.062, -0.002, w - 0.004, g.guard);
  box(0.2, 0.245, -0.18, -0.07, 0.034, DARK, -0.3);
  box(mf - 0.032, mf + 0.032, -0.07 - ml, -0.065, 0.032, g.stock === WOOD ? 0x5a3420 : DARK, mt);
  tube(0.6, g.end, -0.025, g.thick || 0.012, DARK); if (!g.mute) tube(g.end - 0.07, g.end, -0.025, (g.thick || 0.012) + 0.007, DARK);
  if (g.mute) tube(g.end - g.mute[0] + 0.1, g.end + 0.1, -0.025, g.mute[1], DARK);
  if (g.scope) { tube(0.2, 0.2 + g.scope, 0.058, 0.02, DARK); tube(0.44, 0.53, 0.058, 0.029, DARK); tube(0.17, 0.23, 0.058, 0.026, DARK); box(0.28, 0.31, 0.005, 0.045, 0.02, DARK); box(0.38, 0.41, 0.005, 0.045, 0.02, DARK); }
  else if (g.handle) { box(0.2, 0.36, 0.045, 0.056, 0.022, DARK); box(0.2, 0.22, 0.005, 0.05, 0.018, DARK); box(0.34, 0.36, 0.005, 0.05, 0.018, DARK); }
  else box(0.27, 0.34, 0.006, 0.05, 0.03, DARK);
  if (g.mark) box(0.22, 0.6, -0.034, -0.024, w + 0.003, g.mark);
  return out;
}
// How somebody goes down, [seconds, value]; angles in radians. tilt = the whole body backwards (+) or forwards, sink = how far
// the hips drop while the knees give in, a b = left and right leg [thigh, shin], arms, head, high = how thick the body lies there
const FALLS = {
  back: { high: 0.14, tilt: [[0, 0], [0.12, 0.1], [0.5, 1.52], [0.6, 1.43], [0.72, 1.5]], roll: [[0, 0], [0.5, 0.14]], sink: [[0, 0], [0.24, 0.24], [0.56, 0.08], [0.8, 0.04]],
    a: [[0, 0.1], [0.24, 0.95], [0.56, 0.7], [0.8, 0.5]], a2: [[0, -0.2], [0.24, -1.5], [0.56, -1.25], [0.8, -1]], b: [[0, 0], [0.24, 0.6], [0.56, 0.3], [0.7, 0.05]], b2: [[0, -0.2], [0.24, -1.2], [0.6, -0.3], [0.75, -0.08]],
    arms: [[0, 0], [0.2, 0.75], [0.55, 1.15], [0.75, 1.5]], open: [[0, 0], [0.5, 0.35]], head: [[0, 0], [0.09, 0.35], [0.45, 0.3], [0.6, -0.2], [0.75, 0.05]] },
  front: { high: 0.16, tilt: [[0, 0], [0.18, -0.12], [0.32, -0.35], [0.62, -1.5], [0.7, -1.42], [0.8, -1.49]], roll: [[0, 0], [0.6, -0.12]], sink: [[0, 0], [0.26, 0.42], [0.42, 0.38], [0.7, 0.04]],
    a: [[0, 0], [0.26, 0.5], [0.45, 0.3], [0.75, 0.12]], a2: [[0, -0.2], [0.26, -1.9], [0.45, -1.7], [0.8, -0.5]], b: [[0, 0], [0.26, 0.35], [0.45, 0.2], [0.75, -0.02]], b2: [[0, -0.2], [0.26, -1.7], [0.45, -1.4], [0.8, -0.12]],
    arms: [[0, 0], [0.12, 0.5], [0.35, 0.1], [0.7, 1.35]], open: [[0, 0], [0.6, -0.25]], head: [[0, 0], [0.1, 0.4], [0.4, 0.2], [0.65, 0.45]] },
  drop: { high: 0.23, tilt: [[0, 0], [0.3, 0.22], [0.7, 0.3]], roll: [[0, 0], [0.24, 0.12], [0.62, 1.5], [0.71, 1.4], [0.8, 1.46]], sink: [[0, 0], [0.3, 0.55], [0.45, 0.45], [0.75, 0.08]],
    a: [[0, 0], [0.3, 1.1], [0.7, 0.75]], a2: [[0, -0.2], [0.3, -2.1], [0.75, -1.35]], b: [[0, 0], [0.3, 0.9], [0.7, 0.4]], b2: [[0, -0.2], [0.3, -1.9], [0.75, -0.8]],
    arms: [[0, 0], [0.16, -0.5], [0.45, -0.95], [0.75, -0.75]], open: [[0, 0], [0.5, 0.3]], head: [[0, 0], [0.06, 0.75], [0.25, 0.1], [0.5, -0.35], [0.7, -0.1]] }
};
const _d = new THREE.Vector3(), _f = new THREE.Vector3();
const LIGHT = new THREE.Vector3(0.35, 0.85, -0.4).normalize();
const shaped = {}; // part + colour -> finished geometry, shared by everyone who wears it
const GUN_PARTS = new Set([STEEL, 0xaeb4bd, ...Object.values(GUNS).flatMap(g => [g.body, g.guard])]); // what a skin paints
// Parts with the light painted on: [geometry, colour, takes the player's colour?, glows?]
export function bake(parts, color = '#ffffff', swap) {
  const c = new THREE.Color(), tint = new THREE.Color(color), n = new THREE.Vector3();
  return mergeGeometries(parts.map(([geo, hex, tinted, glows]) => {
      if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()]);
      c.setHex(hex);
      if (!swap?.(c, hex) && tinted) c.multiply(tint);
      const normal = geo.attributes.normal, out = new Float32Array(normal.count * 3);
      for (let i = 0; i < normal.count; i++) {
        const l = glows ? 1 : 0.42 + 0.29 * (1 + n.fromBufferAttribute(normal, i).dot(LIGHT));
        out.set([c.r * l, c.g * l, c.b * l], i * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(out, 3));
      geo.deleteAttribute('uv');
      geo.deleteAttribute('normal');
      return geo;
  }));
}
const EXTRA = { hat: HATS, face: MASKS, back: BACKS }, HANDS = new Set(['arms', 'hands', 'blade', 'claws', 'lower']), POUCH = 0x282b31, PACK = 0xb4b4b4, PACK2 = 0x8c8c8c;
function shape(what, color, wear = {}) {
  const [part, id] = what.split(':'); // 'arms:awp': with that gun
  const skin = part === 'arms' ? wear.skin || '' : part === 'blade' ? wear.knife || '' : '', glove = HANDS.has(part) ? wear.glove || '' : '';
  if (EXTRA[part]) return shaped[part + wear[part]] ??= bake(EXTRA[part][wear[part]]());
  const who = CHARS[wear.char];
  if (part === 'head' && who) return shaped['head' + wear.char] ??= bake(who.head());
  // in a team the body keeps the colour of the team, whoever is in it
  const dressed = OUTFITS[wear.outfit], o = part === 'head' ? null : dressed || (wear.team ? null : who), back = part === 'body' && wear.back;
  return shaped[what + color + skin + glove + (o ? wear.outfit : '') + (who ? wear.char + (o === who) : '') + (back ? '+' : '')] ??= bake([
    ...SHAPES[part](id).filter(([, hex]) => !(o && hex === POUCH) && !(back && (hex === PACK || hex === PACK2))), // something else hangs on the back
    ...(dressed && part === 'body' ? dressed.more() : []), ...(who && part === 'body' ? [...(o === who && who.extra ? who.extra() : []), ...(who.tail && !back ? who.tail() : [])] : [])
  ], color, (c, hex) => {
    const cloth = o && (hex === 0xffffff ? (part === 'body' ? o.top : o.sleeve) : hex === 0xd0d0d0 ? o.sleeve : hex === VEST ? (part === 'body' ? o.vest : o.pants) : hex === PANTS ? o.pants : hex === BOOT ? o.boot : undefined);
    if (cloth !== undefined && cloth !== null) { c.setHex(who && cloth === SKIN ? who.sleeve : cloth); return true; } // bare arms are those of the character
    if (who && hex === GLOVE && !glove) { c.setHex(who.hand); return true; }
    if (skin && GUN_PARTS.has(hex)) c.set(ITEMS[skin].c).multiplyScalar(hex === STEEL ? 0.8 : 1.05);
    if (glove && hex === GLOVE) c.set(ITEMS[glove].c);
    return false;
  });
}
export const BODY_MAT = new THREE.MeshBasicMaterial({ vertexColors: true });

export class Rig {
  constructor(scene, name, color) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.rotation.order = 'YXZ'; // falls over the way the body faces, not the way the map does
    this.parts = [];
    const mesh = (part, parent, x, y) => {
      const m = new THREE.Mesh(undefined, BODY_MAT);
      m.position.set(x, y, 0);
      parent.add(m);
      this.parts.push([part, m]);
      return m;
    };
    this.body = mesh('body', this.root, 0, 0);
    this.head = mesh('head', this.body, 0, 1.5);
    this.extra = { hat: mesh('hat', this.head, 0, 0), face: mesh('face', this.head, 0, 0), back: mesh('back', this.body, 0, 0) };
    this.gun = mesh('arms', this.body, 0, 1.37);
    this.hips = new THREE.Group(); // legs turn towards where the player runs
    this.root.add(this.hips);
    this.legs = [-0.095, 0.095].map(x => { const thigh = mesh('thigh', this.hips, x, 0.9); const shin = mesh('shin', thigh, 0, -0.42), foot = mesh('foot', shin, 0, -0.4); foot.position.z = 0.01; return [thigh, shin, foot]; });
    this.mesh = mesh;
    this.kick = 0;
    this.holds = 'arms';
    this.label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
    this.label.position.y = 2.15;
    this.label.scale.set(1.6, 0.4, 1);
    this.root.add(this.label);
    this.root.visible = false;
    this.setLook(name, color);
    this.stride = 0;
    this.swing = 0;
    this.last = new THREE.Vector3();
    scene.add(this.root);
  }

  setLook(name, color, wear = {}) {
    const look = color + JSON.stringify(wear);
    if (this.look !== look) {
      this.look = look;
      this.wear = wear;
      for (const k in this.extra) this.extra[k].visible = !!wear[k];
      this.label.position.y = wear.hat ? 2.35 : 2.15;
      for (const [part, m] of this.parts) if (!EXTRA[part] || wear[part]) m.geometry = shape(part === 'arms' ? this.holds : part, color, wear);
    }
    const key = name + color;
    if (this.key === key) return;
    this.key = key;
    this.color = color;
    this.label.material.map?.dispose();
    this.label.material.map = canvasTexture(256, 64, (g) => {
      g.font = `600 34px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(name, 128, 32, 240);
      g.fillStyle = color; g.fillText(name, 128, 32, 240);
    });
    this.label.material.needsUpdate = true;
  }

  // 'arms' with a gun, 'blade' with a knife, 'hands' with nothing
  hold(what, gun = '') {
    if (what === 'arms' && gun) what = `arms:${gun}`;
    if (this.holds === what) return;
    this.holds = what;
    this.gun.geometry = shape(what, this.color, this.wear);
  }

  // Dancing: the arms become two pieces each, made when somebody dances for the first time
  dance(id) {
    if (this.dead) return;
    this.sleeves ??= [-1, 1].map(k => {
      const arm = this.mesh('upper', this.body, 0.225 * k, 1.39), fore = this.mesh('lower', arm, 0, -0.27);
      for (const [part, m] of this.parts.slice(-2)) m.geometry = shape(part, this.color, this.wear);
      return [arm, fore];
    });
    this.dancing = { f: DANCES[id] || DANCES.wave, t: 0 };
    this.gun.visible = false;
    for (const [arm] of this.sleeves) arm.visible = true;
  }
  stopDance() {
    if (!this.dancing) return;
    this.dancing = null;
    this.gun.visible = true;
    for (const [arm] of this.sleeves) arm.visible = false;
    this.root.rotation.x = 0;
    for (const [, , foot] of this.legs) foot.rotation.x = 0;
  }
  moveDance(x, y, z, yaw, delta) {
    const d = this.dancing, p = d.f(d.t += delta), k = Math.min(1, d.t / 0.25), e = Math.min(1, delta * 16 + (d.t > 0.4 ? 0.4 : 0)), tilt = p.tilt || 0;
    const to = (o, ax, v) => { o.rotation[ax] += (v - o.rotation[ax]) * e; }, pose = (o, v = [0, 0, 0]) => { to(o, 'x', v[0]); to(o, 'y', v[1]); to(o, 'z', v[2]); };
    // The lowest foot decides how high the hips are: whatever the knees do, nobody floats or sinks in
    const reach = (l) => 0.42 * Math.cos(l[0]) * Math.cos(l[2] || 0) + 0.4 * Math.cos(l[0] - l[1]) * Math.cos(l[2] || 0), a = p.a || [0, 0, 0.05], b = p.b || [0, 0, 0.05], sink = 0.82 - Math.max(reach(a), reach(b));
    this.root.rotation.set(tilt, yaw + (p.turn || 0), 0);
    const up = (p.y || 0) * k, back = -Math.sin(tilt), side = p.x || 0, r = this.root.rotation.y; // turns over round the middle, not round the feet
    this.root.position.set(x + Math.cos(r) * side + Math.sin(r) * back, y + up + 1 - Math.cos(tilt), z - Math.sin(r) * side + Math.cos(r) * back);
    this.body.position.y = this.hips.position.y = -sink * k;
    this.hips.rotation.set(0, 0, 0);
    pose(this.body, p.body); pose(this.head, p.head);
    this.sleeves.forEach(([arm, fore], i) => { const s = i ? 1 : -1, v = i ? p.R : p.L; pose(arm, [v[0], 0, v[1] * s]); pose(fore, [v[2], 0, v[3] * s]); });
    this.legs.forEach(([thigh, shin, foot], i) => { const l = i ? b : a, s = i ? 1 : -1; pose(thigh, [l[0], 0, (l[2] || 0) * s]); to(shin, 'x', -l[1]); to(foot, 'x', up > 0.2 || sink > 0.5 ? -0.5 : l[1] - l[0]); foot.rotation.z = -(l[2] || 0) * s; });
  }

  // A hit: the upper body jerks. by = where the shot came from
  flinch(part) { this.hurt = part === 'leg' || part === 'foot' ? 0.45 : 1; this.nod = part === 'head' ? 1 : 0; if (part === 'leg' || part === 'foot') this.land = 0.8; }

  // Changing the magazine: the gun comes down and turns, the eyes go to it
  reload(seconds) { this.busy = this.busyFor = seconds; }

  // Shot down: falls away from whoever did it, slides on a little and stays there for a moment.
  // ground = height of the floor below, reach(x, z) = how far it is to the next wall that way
  die(from, head = false, ground = this.last.y, reach = () => 9) {
    this.stopDance();
    this.label.visible = false;
    this.dead = 0.001;
    const p = this.last, ax = from ? p.x - from.x : 0, az = from ? p.z - from.z : 0, far = Math.hypot(ax, az) || 1;
    const away = Math.atan2(ax, az) - this.root.rotation.y, back = Math.cos(away) >= 0; // hit from the front: onto the back
    this.clip = FALLS[head && Math.random() < 0.7 ? 'drop' : back ? 'back' : 'front'];
    this.mirror = (Math.sin(away) || Math.random() - 0.5) > 0 ? -1 : 1;
    this.turned = (Math.random() - 0.5) * 0.7;
    const x = (this.vx || 0) * 0.16 + ax / far * 0.4, z = (this.vz || 0) * 0.16 + az / far * 0.4, long = Math.hypot(x, z) || 1, room = Math.min(1, Math.max(0, reach(x / long, z / long) - 0.6) / long);
    this.drift = [x * room, z * room];
    this.ground = ground; this.drop = Math.min(3, this.vy || 0);
    this.arms = this.gun.rotation.x;
  }

  // The fall itself; false once the body is gone
  fall(delta) {
    const t = this.dead += delta, c = this.clip, v = (k) => valueAt(c[k], t), p = this.last, m = this.mirror, k = 1 - Math.exp(-t * 4.5), soft = Math.min(1, delta * 14), sink = v('sink');
    const y = Math.max(this.ground, p.y + this.drop * t - 11 * t * t); // shot in the air: comes down first
    this.root.rotation.x = v('tilt');
    this.root.rotation.z = v('roll') * m;
    this.root.rotation.y += this.turned * delta * Math.exp(-t * 5) * 5;
    this.root.position.set(p.x + this.drift[0] * k, y + c.high * Math.min(1, t / 0.55) - Math.max(0, t - 1.7) * 0.8, p.z + this.drift[1] * k);
    this.body.position.y = this.hips.position.y = -sink;
    for (const o of [this.body, this.hips]) { o.rotation.x += -o.rotation.x * soft; o.rotation.y += -o.rotation.y * soft; o.rotation.z += -o.rotation.z * soft; }
    this.legs.forEach(([thigh, shin, foot], i) => { const l = (i ? 1 : -1) * m < 0 ? 'a' : 'b'; thigh.rotation.x += (v(l) - thigh.rotation.x) * soft * 2; shin.rotation.x += (v(l + '2') - shin.rotation.x) * soft * 2; thigh.rotation.z = (i ? 1 : -1) * (0.05 + 0.12 * k); foot.rotation.x += (-0.55 - foot.rotation.x) * soft; });
    this.gun.rotation.x = this.arms * (1 - k) + v('arms'); this.gun.rotation.z = v('open') * m; this.gun.rotation.y *= 1 - soft;
    this.head.rotation.set(v('head'), 0, 0.25 * k * m);
    if (t < 2.3) return true;
    this.revive();
    return false;
  }
  revive() { this.dead = this.busy = 0; this.moved = this.calm = 0; this.air = false; this.root.rotation.x = this.root.rotation.z = this.gun.rotation.z = 0; }

  pose(x, y, z, yaw, pitch, delta) {
    if (this.dead) this.revive();
    const dx = x - this.last.x, dz = z - this.last.z, dy = y - this.last.y, wasAir = this.air;
    this.last.set(x, y, z);
    this.root.position.set(x, y, z);
    this.root.rotation.y = yaw;
    this.time = (this.time || 0) + delta;
    this.kick *= Math.exp(-delta * 16);
    this.hurt = (this.hurt || 0) * Math.exp(-delta * 11);
    // Legs follow the distance covered, so steps match the speed; in the air they tuck
    const dist = Math.hypot(dx, dz), speed = delta > 0 ? dist / delta : 0;
    if (this.dancing) { if (this.dancing.t < 0.3 || speed < 1.5) return this.moveDance(x, y, z, yaw, delta); this.stopDance(); }
    const vy = delta > 0 ? dy / delta : 0, soft = Math.min(1, delta * 12);
    if (delta > 0 && dist < 2) { const k = Math.min(1, delta * 30); this.vx = (this.vx || 0) + (dx / delta - (this.vx || 0)) * k; this.vz = (this.vz || 0) + (dz / delta - (this.vz || 0)) * k; this.vy = (this.vy || 0) + (vy - (this.vy || 0)) * k; }
    // In the air: moving up or down for longer than a stair takes. Back on the ground: a fall that stops at once, or
    // no movement for a while - at the highest point of a jump it is only still for a moment
    this.moved = Math.abs(vy) > 2.5 ? Math.min(0.1, (this.moved || 0) + delta) : Math.max(0, (this.moved || 0) - delta * 2);
    this.calm = Math.abs(vy) < 0.4 ? (this.calm || 0) + delta : 0;
    const air = this.air = wasAir ? !(this.calm > 0.07 || (this.vy < -2.5 && vy > -0.6)) : this.moved > 0.045;
    if (wasAir && !air) this.land = 1;
    this.land = (this.land || 0) * Math.exp(-delta * 9);
    this.up = (this.up || 0) + ((air ? 1 : 0) - (this.up || 0)) * Math.min(1, delta * 14);
    this.swing += ((air ? 0.35 : Math.min(1, speed / 6)) - this.swing) * soft;
    const run = this.swing, still = Math.max(0, 1 - run * 2.2) * (1 - this.up);

    // Direction of travel seen from the player; running backwards plays the steps backwards.
    // Standing: the feet stay where they are until the body has turned too far, then they step round
    let turn = 0, way = 1;
    if (speed > 0.6) {
      turn = Math.atan2(-dx, -dz) - yaw;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      this.side = Math.sin(turn); this.ahead = Math.cos(turn);
      if (Math.abs(turn) > 1.7) { turn -= Math.sign(turn) * Math.PI; way = -1; }
      this.feet = yaw; this.stepping = false;
    } else {
      this.side = this.ahead = 0;
      const off = Math.atan2(Math.sin((this.feet ?? yaw) - yaw), Math.cos((this.feet ?? yaw) - yaw));
      if (Math.abs(off) > 0.75) this.stepping = true;
      if (Math.abs(off) < 0.04) this.stepping = false;
      const left = Math.abs(off) > 1.2 ? Math.sign(off) * 1.2 : this.stepping ? off * Math.exp(-delta * 9) : off;
      this.feet = yaw + left;
      turn = left / 0.85;
      if (this.stepping) { this.stride += delta * 11; this.swing = Math.max(this.swing, 0.2); }
    }
    this.lean = (this.lean || 0) + ((this.side || 0) * run - (this.lean || 0)) * Math.min(1, delta * 8);
    this.pitchLean = (this.pitchLean || 0) + ((this.ahead || 0) * run - (this.pitchLean || 0)) * Math.min(1, delta * 8);
    this.stride += Math.min(dist, 0.5) * (2.9 - 0.65 * run) * way; // longer steps the faster you go

    const s = this.stride, sin = Math.sin(s), breath = Math.sin(this.time * 1.9);
    // How far the hips are down: a bit of a fighting stance, every step, and the landing. The knees take up what the spread of the legs does not
    const squat = 0.012 * still + this.land * 0.17 * (1 - this.up), down = squat + (0.025 + (1 - Math.abs(Math.cos(s + 0.35))) * 0.06) * run;
    const bend = Math.acos(1 - Math.min(0.5, squat) / 0.83) + 0.07 * run;
    this.hips.rotation.y += (turn * 0.85 + sin * 0.14 * run * way - this.hips.rotation.y) * Math.min(1, delta * 18);
    this.hips.rotation.z = Math.cos(s) * 0.05 * run;
    this.legs.forEach(([thigh, shin, foot], i) => {
      const p = s + i * Math.PI, fwd = Math.sin(p), lift = Math.max(0, Math.cos(p + 0.4));
      const stance = (i ? -0.2 : 0.2) * still; // one foot in front of the other
      const hip = (fwd > 0 ? 0.74 : 0.6) * fwd * run + 0.1 * run + lift * run * 0.16 + bend + stance;
      const knee = -(lift * lift * 1.4 * run + Math.max(0, fwd) * 0.12 * run + bend * 2) - (i ? 0.08 : 0) * still;
      const tuck = i ? 0.35 : 0.95, fold = i ? -1.15 : -1.35; // jumping: one knee up, the other leg behind
      thigh.rotation.x = hip + (tuck - hip) * this.up;
      shin.rotation.x = knee + (fold - knee) * this.up;
      thigh.rotation.z = (i ? 1 : -1) * (0.05 + 0.05 * still);
      // The sole stays flat on the ground and points down behind the body
      foot.rotation.x = Math.max(-0.75, Math.min(0.45, -(thigh.rotation.x + shin.rotation.x) * (1 - lift * run * 0.7) - lift * run * 0.35)) * (1 - this.up) - 0.55 * this.up;
    });
    this.body.position.y = this.hips.position.y = -down * (1 - this.up);
    // Upper body: leans into the run, turns against the hips, breathes while standing
    const forward = -0.13 * this.pitchLean - 0.05 * still - this.land * 0.18 + this.hurt * 0.16;
    this.body.rotation.x += (forward - this.body.rotation.x) * Math.min(1, delta * 22);
    this.body.rotation.y = -sin * 0.1 * run * way + this.hurt * 0.22;
    this.body.rotation.z = -this.lean * 0.1 - Math.cos(s) * 0.025 * run;
    this.nod = (this.nod || 0) * Math.exp(-delta * 9);
    this.head.rotation.set(pitch * 0.7 - this.body.rotation.x * 0.8 + this.nod * 0.55, -this.body.rotation.y * 0.8, -this.body.rotation.z * 0.7);
    // The gun keeps pointing where the player looks, whatever the body does
    const free = this.holds === 'hands';
    this.gun.rotation.x = free ? sin * 0.12 * run : pitch * 0.9 - this.body.rotation.x * 0.9 + this.kick + Math.cos(s * 2) * 0.018 * run + breath * 0.008 * still;
    this.gun.rotation.y = free ? 0 : -this.body.rotation.y * 0.85 + sin * 0.025 * run;
    this.gun.position.z = this.kick * 0.8;
    this.gun.position.y = 1.37 + Math.abs(sin) * 0.014 * run + breath * 0.005 * still;
    this.gun.rotation.z = free ? 0 : -this.lean * 0.05;
    if (this.up > 0.01) { this.gun.rotation.x += 0.1 * this.up * (1 - this.up) + (free ? 0.5 * this.up : 0); this.gun.position.y += 0.02 * this.up; } // the arms go along with a jump
    if (this.busy > 0) {
      this.busy -= delta;
      const at = 1 - Math.max(0, this.busy) / this.busyFor, k = Math.min(1, at / 0.12, (1 - at) / 0.14), push = Math.max(0, 1 - Math.abs(at - 0.62) / 0.06); // the magazine goes in
      this.gun.rotation.x -= (0.42 - 0.12 * push) * k; this.gun.rotation.z += 0.5 * k; this.gun.position.y += (0.05 * push - 0.03) * k;
      this.head.rotation.x -= 0.32 * k * (at < 0.7 ? 1 : 0.4); this.head.rotation.y -= 0.12 * k;
    }
  }

  // Shapes and material are shared and stay
  remove() {
    this.scene.remove(this.root);
    this.label.material.map?.dispose(); // materials stay: disposing the last one drops the shader
  }
}

// ---------- Free Room: sky and light ----------
// Dusk above a sea of clouds, painted once onto a big sphere
const skyTexture = () => canvasTexture(2048, 1024, (g, W, H) => {
  const sky = g.createLinearGradient(0, 0, 0, H);
  for (const [at, c] of [[0, '#0b1026'], [0.22, '#1a2148'], [0.38, '#48407a'], [0.455, '#a8618a'], [0.49, '#f0a07c'], [0.503, '#ffd2a0'], [0.52, '#8d7296'], [0.6, '#3d3c66'], [1, '#151831']]) sky.addColorStop(at, c);
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  let seed = 11;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) { const y = Math.pow(rnd(), 1.5) * H * 0.42; g.fillStyle = `rgba(255,255,255,${(0.25 + rnd() * 0.7) * (1 - y / (H * 0.45))})`; g.fillRect(rnd() * W, y, rnd() < 0.12 ? 2.4 : 1.4, rnd() < 0.12 ? 2.4 : 1.4); }
  const glow = (x, y, r, c) => { const l = g.createRadialGradient(x, y, 0, x, y, r); l.addColorStop(0, c); l.addColorStop(1, c.replace(/[\d.]+\)$/, '0)')); g.fillStyle = l; g.fillRect(x - r, y - r, r * 2, r * 2); };
  glow(W * 0.62, H * 0.485, 330, 'rgba(255,190,130,.55)'); glow(W * 0.62, H * 0.485, 60, 'rgba(255,240,210,1)');
  // two rows of mountains; they end where they began, so there is no seam
  for (const [base, high, c] of [[0.512, 0.05, 'rgba(92,66,112,.75)'], [0.522, 0.032, 'rgba(48,42,80,.95)']]) {
    g.fillStyle = c; g.beginPath(); g.moveTo(0, H * 0.56);
    for (let x = 0; x <= W; x += 8) { const a = x / W * Math.PI * 2; g.lineTo(x, H * (base - high * Math.abs(Math.sin(a * 5 + base * 90) * 0.5 + Math.sin(a * 13) * 0.3 + Math.sin(a * 29) * 0.14))); }
    g.lineTo(W, H * 0.56); g.fill();
  }
  for (let i = 0; i < 90; i++) { const x = rnd() * W, y = H * (0.535 + rnd() * 0.2), r = 40 + rnd() * 130; g.save(); g.translate(x, y); g.scale(1, 0.13); glow(0, 0, r, `rgba(214,176,206,${0.1 + rnd() * 0.16})`); g.restore(); }
});

// Soft light on floor and walls: one mesh of glowing patches. [x, y, z, width, depth, colour, strength, wall?]
const lightPools = () => pools([
    [0, 0.02, 0, 30, 36, 0xffe6c4, 0.2], [0, 0.021, 21, 44, 12, ACCENT.south, 0.22],
    ...SIDES.flatMap(side => { const s = side === 'west' ? -1 : 1, c = ACCENT[side]; return [[s * 19, 0.022, DOOR_Z, 11, 8, c, 0.26], [s * 21, 0.021, -8.5, 7, 38, c, 0.16], [s * 24, 0.03, DOOR_Z, 5, 4, c, 0.12], [s * 20, 0.023, 17.2, 7, 13, 0xffe6c4, 0.16]]; }),
    ...BOOTHS.flatMap(x => [[x, 0.022, -22, 8, 7, ACCENT.north, 0.24], [x, 0.022, -28, 11, 9, 0xffe6c4, 0.3], [x, 0.022, -42, 11, 16, 0xffd9b0, 0.22], [x, 3.1, -49.45, 11, 6, 0xffc79a, 0.32, true]])
]);
export function pools(list) {
  const g = mergeGeometries(list.map(([x, y, z, w, d, c, k, wall]) => {
    const q = new THREE.PlaneGeometry(w, d), col = new THREE.Color(c).multiplyScalar(k);
    if (!wall) q.rotateX(-Math.PI / 2);
    q.translate(x, y, z);
    q.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).map((_, i) => [col.r, col.g, col.b][i % 3]), 3));
    return q;
  }));
  const map = canvasTexture(128, 128, (c) => { const l = c.createRadialGradient(64, 64, 0, 64, 64, 64); l.addColorStop(0, '#fff'); l.addColorStop(0.45, '#777'); l.addColorStop(1, '#000'); c.fillStyle = l; c.fillRect(0, 0, 128, 128); });
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
}

// Bushy plants: bent leaves around each pot, all in one mesh
function plants() {
  const parts = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  PLANTS.forEach(([x, z, y = 0], p) => {
    for (let i = 0; i < 26; i++) {
      const ring = i / 26, long = 0.75 + ((i * 7 + p * 3) % 5) * 0.11, lean = 0.12 + ring * 1.05, turn = i * 2.4 + p;
      const g = new THREE.PlaneGeometry(0.24, long, 2, 4).translate(0, long / 2, 0), a = g.attributes.position, col = [];
      for (let k = 0; k < a.count; k++) {
        const h = a.getY(k) / long, side = a.getX(k);
        a.setXYZ(k, side * Math.sin(Math.PI * (0.12 + h * 0.88)) * 1.25, a.getY(k) - h * h * lean * 0.22, h * h * lean * 0.45 + Math.abs(side) * 0.35); // pointed, bent and folded
        c.setHSL(0.36 - ring * 0.05, 0.38, (0.13 + h * 0.24 + (1 - ring) * 0.05) * (side < 0 ? 0.85 : 1));
        col.push(c.r, c.g, c.b);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.deleteAttribute('normal'); g.deleteAttribute('uv');
      q.setFromEuler(new THREE.Euler(lean * 0.75, turn, 0, 'YXZ'));
      parts.push(g.applyMatrix4(m.compose(new THREE.Vector3(x + Math.sin(turn) * 0.12, y + 0.6, z + Math.cos(turn) * 0.12), q, new THREE.Vector3(1.15, 1.15, 1.15))));
    }
  });
  // Crowns of the trees: round clumps of leaves, lighter towards the skylight
  for (const [x, z] of TREES) for (const [dx, y, dz, r] of [[0, 3.5, 0, 0.95], [0.75, 3.05, 0.2, 0.72], [-0.7, 3.1, 0.35, 0.75], [0.1, 3, -0.75, 0.74], [-0.15, 2.95, 0.85, 0.62], [0.45, 3.95, -0.3, 0.6], [-0.45, 4, 0.2, 0.55]]) {
    const g = new THREE.IcosahedronGeometry(r, 1), n = g.attributes.normal, col = [];
    for (let k = 0; k < n.count; k++) { const a = k - k % 3, up = (n.getY(a) + n.getY(a + 1) + n.getY(a + 2)) / 3, side = n.getX(a); c.setHSL(0.31 + (a * 7 % 11) * 0.004, 0.42, 0.2 + up * 0.11 + side * 0.025); col.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.deleteAttribute('normal'); g.deleteAttribute('uv');
    g.setIndex([...Array(n.count).keys()]);
    parts.push(g.translate(x + dx, y, z + dz));
  }
  return new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}

// What lives in the hall: fish and bubbles, a small robot that sweeps the floor, an airship outside
const tinted = (g, hex) => { const c = new THREE.Color(hex); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3)); g.deleteAttribute('uv'); g.deleteAttribute('normal'); return g; };
const plain = () => new THREE.MeshBasicMaterial({ vertexColors: true });
function fish() {
  const g = mergeGeometries([new THREE.OctahedronGeometry(1).scale(0.13, 0.065, 0.028), new THREE.ConeGeometry(0.06, 0.08, 4).rotateZ(-Math.PI / 2).scale(1, 1, 0.3).translate(-0.15, 0, 0)].map(q => { q = q.index ? q.toNonIndexed() : q; q.deleteAttribute('uv'); q.deleteAttribute('normal'); return q; }));
  const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 40), o = new THREE.Object3D(), c = new THREE.Color();
  m.frustumCulled = false;
  const water = new THREE.Mesh(mergeGeometries(TANKS.map(k => new THREE.BoxGeometry(k.w - 0.06, k.y1 - k.y0 - 0.12, k.d - 0.06).translate(k.x, (k.y0 + k.y1) / 2 - 0.03, k.z))), new THREE.MeshBasicMaterial({ color: 0x1f9fe0, transparent: true, opacity: 0.34, depthWrite: false }));
  m.add(water);
  for (let i = 0; i < 40; i++) m.setColorAt(i, c.setHex(i % 20 > 13 ? 0xe6fbff : [0xff8a3d, 0xffd24a, 0xff5c8a, 0x7fe0ff, 0xffffff][i % 5]));
  m.move = (s) => {
    for (let i = 0; i < 40; i++) {
      const k = TANKS[i % 2], n = i % 20, w = k.w / 2 - 0.35;
      if (n > 13) { const up = (s * 0.35 + n * 0.37) % 1; o.position.set(k.x - 1.2 + n % 3 * 1.3 + Math.sin(s * 3 + n) * 0.03, k.y0 + 0.15 + up * (k.y1 - k.y0 - 0.25), k.z + 0.1); o.rotation.set(0, 0, 0); o.scale.set(0.12, 0.25, 0.6); } // bubbles
      else {
        const v = 0.22 + n % 5 * 0.06, a = s * v + n * 1.7, big = 1.2 + n % 4 * 0.3;
        o.position.set(k.x + Math.sin(a) * w, k.y0 + 0.42 + (n * 0.37 % 1) * 0.85 + Math.sin(s * 0.8 + n) * 0.05, k.z + Math.cos(a) * (k.d / 2 - 0.15) * (n % 2 ? 1 : -1));
        o.rotation.set(0, Math.atan2(Math.sin(a) * 0.3 * (n % 2 ? 1 : -1), Math.cos(a)) + Math.sin(s * 9 + n) * 0.16, 0); o.scale.setScalar(big);
      }
      o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  };
  return m;
}
function sweeper() {
  const m = new THREE.Mesh(mergeGeometries([tinted(new THREE.CylinderGeometry(0.33, 0.35, 0.12, 24).translate(0, 0.1, 0), 0xe9e4da), tinted(new THREE.CylinderGeometry(0.2, 0.22, 0.05, 20).translate(0, 0.18, 0), 0x2a2f39), tinted(new THREE.TorusGeometry(0.25, 0.015, 5, 28).rotateX(Math.PI / 2).translate(0, 0.17, 0), ACCENT.west), tinted(new THREE.BoxGeometry(0.2, 0.05, 0.04).translate(0, 0.12, -0.33), ACCENT.north)]), plain());
  const X = 15.4, F = -15.4, B = 14.9, R = 2, W = 2 * X - 2 * R, L = B - F - 2 * R, Q = Math.PI * R / 2, all = 2 * (W + L) + 4 * Q;
  m.move = (s) => { // round and round between the wood and the stone
    let d = s * 0.9 % all, i = 0;
    for (; ; i++) { const n = i % 2 ? L : W; if (d < n + Q) break; d -= n + Q; }
    const n = i % 2 ? L : W, a = Math.max(0, d - n) / R, straight = Math.min(d, n), [cx, cz] = [[X - R, F + R], [X - R, B - R], [-X + R, B - R], [-X + R, F + R]][i], t = -i * Math.PI / 2;
    // written for the first side (to the right along the front), then turned by a quarter each time
    const lx = straight - n + Math.sin(a) * R, lz = -R + (1 - Math.cos(a)) * R, c = Math.cos(t), q = Math.sin(t);
    m.position.set(cx + lx * c + lz * q, 0.01, cz - lx * q + lz * c); m.rotation.y = t - a - Math.PI / 2;
  };
  return m;
}
function airship() {
  const map = canvasTexture(1024, 256, (g, W, H) => {
    g.fillStyle = '#e9e2d6'; g.fillRect(0, 0, W, H); g.fillStyle = '#c4b8ae'; g.fillRect(0, H * 0.66, W, H); g.fillStyle = '#ff6a3d'; g.fillRect(0, H * 0.6, W, 12);
    g.fillStyle = '#23262f'; g.font = `700 92px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const x of [0.25, 0.75]) g.fillText('VOLT', W * x, H * 0.45);
  });
  const body = new THREE.SphereGeometry(1, 40, 20).scale(16, 4.6, 4.6), m = new THREE.Mesh(body, new THREE.MeshBasicMaterial({ map, fog: false }));
  m.add(new THREE.Mesh(mergeGeometries([tinted(new THREE.BoxGeometry(6, 1.3, 1.7).translate(1, -5, 0), 0x2a2f39), tinted(new THREE.BoxGeometry(5.4, 0.5, 1.76).translate(1, -4.8, 0), 0xffd9a0), ...[0, 1, 2, 3].map(k => tinted(new THREE.BoxGeometry(4.4, 4.2, 0.25).translate(-13.4, 3.2, 0).rotateX(k * Math.PI / 2 + Math.PI / 4), 0xff6a3d))]), plain()));
  m.children[0].material.fog = false;
  m.move = (s) => { const a = s * 0.012 + 0.6; m.position.set(Math.cos(a) * 150, 34 + Math.sin(s * 0.2) * 1.5, Math.sin(a) * 150); m.rotation.y = -a - Math.PI / 2; };
  return m;
}

// Rings of light above the middle, hanging on thin wires
function chandelier() {
  const parts = [], paint = (g, hex) => { const c = new THREE.Color(hex); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3)); g.deleteAttribute('uv'); g.deleteAttribute('normal'); parts.push(g); };
  for (const [r, y, hex] of [[4.2, 7.6, 0xfff1dc], [2.7, 8.3, ACCENT.north], [1.4, 9, 0xfff1dc]]) {
    paint(new THREE.TorusGeometry(r, 0.07, 6, 72).rotateX(Math.PI / 2).translate(0, y, 0), hex);
    paint(new THREE.TorusGeometry(r, 0.1, 6, 72).rotateX(Math.PI / 2).translate(0, y + 0.13, 0), 0x20242c);
    for (let k = 0; k < 3; k++) paint(new THREE.CylinderGeometry(0.012, 0.012, HALL.h - y, 4).translate(Math.cos(k * 2.094 + r) * r, (HALL.h + y) / 2, Math.sin(k * 2.094 + r) * r), 0x20242c);
  }
  return new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ vertexColors: true }));
}

// The mark in the middle of the floor. The ring around it shows where everything is
const WAYS = [['AIM RANGES', 0, 46, ACCENT.north], ['PARKOUR', 88, 35, ACCENT.east], ['CASINO', 143, 17, 0xe0455a], ['MATCHES', 180, 17, ACCENT.south], ['GAME ROOM', 217, 17, 0xff4fa3], ['PARKOUR', 272, 35, ACCENT.west]];
function emblem() {
  const S = 1536, R = 7.3, map = canvasTexture(S, S, () => {});
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 2 * R).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  m.position.y = 0.012; m.renderOrder = 1; // over the light on the floor, or it looks grey
  m.draw = () => { // again when the language changes
    const names = WAYS.map(w => w[0] === 'CASINO' ? w[0] : t(w[0])), key = names.join();
    if (m.key === key) return;
    m.key = key;
    const g = map.image.getContext('2d'), rad = Math.PI / 180, k = S / 2 / R;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S);
    const ring = (r, w, c, from = 0, to = 7) => { g.beginPath(); g.arc(0, 0, r, from, to); g.lineWidth = w; g.strokeStyle = c; g.stroke(); };
    // letters along a circle, tops pointing outwards
    const around = (text, r, size, c) => {
      g.font = `600 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c;
      const wide = [...text].map(ch => g.measureText(ch).width + size * 0.12), all = wide.reduce((p, q) => p + q, 0);
      let at = -all / 2;
      [...text].forEach((ch, i) => { g.save(); g.rotate((at + wide[i] / 2) / r); g.fillText(ch, 0, -r); g.restore(); at += wide[i]; });
    };
    g.setTransform(k, 0, 0, k, S / 2, S / 2);
    WAYS.forEach(([, mid, half, hex], i) => {
      const c = '#' + hex.toString(16).padStart(6, '0'), a0 = (mid - half - 90) * rad, a1 = (mid + half - 90) * rad;
      ring(5.95, 1.7, 'rgba(22,26,34,.9)', a0, a1); ring(6.93, 0.16, c, a0, a1); ring(5.95, 1.7, c + '1c', a0, a1);
      g.save(); g.rotate(mid * rad);
      const size = Math.min(0.66, 0.66 * (half * 2 * rad * 5.8 - 0.5) / (names[i].length * 0.5));
      around(names[i], 5.78, size, '#ffffff');
      g.strokeStyle = c; g.lineWidth = 0.09; // arrow
      g.beginPath(); g.moveTo(-0.28, -6.38); g.lineTo(0, -6.6); g.lineTo(0.28, -6.38); g.stroke();
      g.restore();
    });
    const f = k * 4.5 / 512; // the middle, drawn on 1024 dots
    g.setTransform(f, 0, 0, f, S / 2, S / 2);
    g.beginPath(); g.arc(0, 0, 500, 0, 7); g.fillStyle = 'rgba(22,26,34,.92)'; g.fill();
    ring(492, 10, '#ff6a3d'); ring(440, 3, 'rgba(255,255,255,.25)'); ring(250, 26, '#ff6a3d'); ring(140, 3, 'rgba(255,255,255,.35)');
    for (let n = 0; n < 4; n++) { g.rotate(Math.PI / 2); g.fillStyle = '#ff6a3d'; g.fillRect(-13, 190, 26, 130); }
    g.beginPath(); g.arc(0, 0, 44, 0, 7); g.fillStyle = '#ff6a3d'; g.fill();
    for (const text of ['FREE ROOM', 'VOLT']) { around(text, 372, 46, '#e9ecf2'); g.rotate(Math.PI); }
    map.needsUpdate = true;
  };
  m.draw();
  return m;
}

// The lightning bolt of VOLT, turning slowly inside the rings of light
function bolt() {
  const s = new THREE.Shape([[0.32, 1.3], [-0.62, -0.18], [-0.06, -0.18], [-0.34, -1.3], [0.62, 0.3], [0.05, 0.3]].map(p => new THREE.Vector2(...p)));
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2 }).translate(0, 0, -0.1);
  const p = g.attributes.position, n = g.attributes.normal, a = new THREE.Color(0xff5a2a), b = new THREE.Color(0xffc24a), c = new THREE.Color(), col = [];
  for (let i = 0; i < p.count; i++) { c.copy(a).lerp(b, (p.getY(i) + 1.3) / 2.6).multiplyScalar(0.72 + 0.28 * Math.abs(n.getZ(i))); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.deleteAttribute('uv'); g.deleteAttribute('normal');
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true }));
  m.position.y = 6.6;
  return m;
}

export class World {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.matrixAutoUpdate = false; // never moves: whatever stands still in it is not worked out again every frame
    this.scene.background = new THREE.Color(0x22252b);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.5)); // only the gun and the targets are lit
    this.mat = new THREE.MeshBasicMaterial({ vertexColors: true, map: gridTexture() });
    this.glassMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.13, depthWrite: false });
    this.meshes = [];
    this.map = null;
    this.solid = [];  // what stops players
    this.walls = [];  // what stops bullets and eyes
    this.hall = new THREE.Group(); // boards and screens of the hall
    this.scene.add(this.hall);
    this.lanes = {};  // side -> { map, meshes }
    this.scene.fog = new THREE.Fog(0x6b557c, 1e8, 1e9); // only the Free Room uses it
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(460, 48, 24), new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false, depthWrite: false }));
    this.sky.renderOrder = -1;
    this.lobbyOnly = [this.sky, this.emblem = emblem(), lightPools(), plants(), chandelier(), this.bolt = bolt(), ...(this.alive = [fish(), sweeper(), airship()])];
    this.scene.add(...this.lobbyOnly);
    this.pointer = new Pointer(this.scene);

    // Glowing column: next checkpoint, or the zone
    this.marker = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 1, 32, 1, true).translate(0, 0.5, 0),
      new THREE.MeshBasicMaterial({ color: 0x4fb286, transparent: true, opacity: 0.25, depthWrite: false }) // front side only: no tint while standing in it
    );
    this.marker.visible = false;
    this.scene.add(this.marker);

    this.sphere = new THREE.SphereGeometry(1, 20, 14);
    this.targetMat = new THREE.MeshLambertMaterial({ color: 0xff6a3d, emissive: 0x401505 });
    this.targets = new Map();
    this.more = []; // boards of the casino
    this.buildBoards();

    // a live picture of whoever runs, on the sign of that course
    this.lens = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 1000);
    this.screens = SIDES.map(side => {
      const shot = new THREE.WebGLRenderTarget(640, 360, { samples: 4 }), b = this.laneSigns[side];
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 4.05), new THREE.MeshBasicMaterial({ map: shot.texture, fog: false }));
      mesh.position.set(b.x + (side === 'west' ? 0.03 : -0.03), b.y, b.z);
      mesh.rotation.y = b.rot;
      mesh.visible = false;
      this.hall.add(mesh);
      return { side, shot, mesh, at: 0 };
    });
  }

  // `runner(side)` gives the figure to film. 30 pictures a second, and only of what you could see
  film(now, renderer, camera, runner) {
    for (const s of this.screens) {
      const rig = runner(s.side);
      s.mesh.visible = !!rig;
      if (!rig || now - s.at < 33) continue;
      _d.copy(s.mesh.position).sub(camera.position);
      if (Math.abs(camera.position.x) > HALL.x || camera.getWorldDirection(_f).dot(_d) < 0) continue;
      s.at = now;
      const p = rig.last, yaw = rig.root.rotation.y, side = s.side === 'west' ? 1 : -1; // a little from the side, following smoothly
      s.yaw = s.yaw === undefined ? yaw : s.yaw + Math.atan2(Math.sin(yaw - s.yaw), Math.cos(yaw - s.yaw)) * 0.12;
      this.lens.position.set(p.x + Math.sin(s.yaw + side * 0.5) * 4.2, p.y + 2.9, p.z + Math.cos(s.yaw + side * 0.5) * 4.2);
      this.lens.lookAt(p.x - Math.sin(s.yaw) * 2, p.y + 1, p.z - Math.cos(s.yaw) * 2);
      this.sky.position.copy(this.lens.position);
      for (const o of this.screens) o.mesh.visible = false; // a screen cannot show itself
      renderer.setRenderTarget(s.shot);
      renderer.render(this.scene, this.lens);
      renderer.setRenderTarget(null);
      this.sky.position.copy(camera.position);
      s.mesh.visible = true;
    }
  }

  // Pink edges around the platforms of a course where friends can push each other. Only looks
  edges(map) {
    return (map.path || []).filter(p => p.push).flatMap(({ box: b }) => {
      const e = { y0: b.y1, y1: b.y1 + 0.05, c: 0xff4fa3, glow: true }, w = 0.14;
      return [{ ...e, x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z0 + w }, { ...e, x0: b.x0, x1: b.x1, z0: b.z1 - w, z1: b.z1 }, { ...e, x0: b.x0, x1: b.x0 + w, z0: b.z0 + w, z1: b.z1 - w }, { ...e, x0: b.x1 - w, x1: b.x1, z0: b.z0 + w, z1: b.z1 - w }];
    });
  }

  add(boxes) {
    this.rampMat ??= Object.assign(this.mat.clone(), { side: THREE.DoubleSide });
    return [[boxes.filter(b => !b.glass && !b.ramp), this.mat, boxesGeometry], [boxes.filter(b => b.glass), this.glassMat, boxesGeometry], [boxes.filter(b => b.ramp), this.rampMat, rampsGeometry]].filter(([list]) => list.length).map(([list, mat, shape]) => {
      const m = new THREE.Mesh(shape(list), mat);
      m.matrixAutoUpdate = false;
      this.scene.add(m);
      return m;
    });
  }

  tiled(size, draw) { return new THREE.MeshBasicMaterial({ vertexColors: true, map: Object.assign(canvasTexture(size, size, draw), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }) }); }

  // The hall: light of the lamps and soft shadows are in the mesh, wood has its own picture
  addHall(boxes) {
    this.arenaMat ??= this.tiled(512, concrete);
    this.woodMat ??= this.tiled(1024, planks);
    const light = hallLight(LAMPS), wood = (b) => WOODS.includes(b.c) && !b.glow;
    LOBBY.lit ??= [boxes.filter(b => !wood(b)), boxes.filter(wood)].map(list => litGeometry(list, [], light, boxes)); // worked out once
    return [...LOBBY.lit.map((g, i) => {
      const m = new THREE.Mesh(g, i ? this.woodMat : this.arenaMat);
      m.matrixAutoUpdate = false;
      this.scene.add(m);
      return m;
    }), ...this.add(boxes.filter(b => b.glass))];
  }

  // Fighting maps: details, sun and shadows are in the mesh
  // The light of an arena takes about 200 ms to work out, once per map: a few ms per frame while the countdown runs
  prepare(map) { if (map.arena && !map.lit && this.ahead?.map !== map) this.ahead = { map, steps: litSteps(map.boxes, details(map)) }; }
  workAhead(ms) {
    if (!this.ahead) return;
    const until = performance.now() + ms; let r;
    do r = this.ahead.steps.next(); while (!r.done && performance.now() < until);
    if (r.done) { this.ahead.map.lit = r.value; this.ahead = null; }
  }

  addArena(map) {
    this.arenaMat ??= this.tiled(512, concrete);
    this.prepare(map); this.workAhead(Infinity); // most of it was done during the countdown
    const m = new THREE.Mesh(map.lit, this.arenaMat);
    m.matrixAutoUpdate = false;
    this.scene.add(m);
    const glass = map.boxes.filter(b => b.glass);
    return [m, ...(glass.length ? this.add(glass) : [])];
  }

  setSky(map) {
    if (map && !this.open) {
      this.open = new THREE.Mesh(this.sky.geometry, new THREE.MeshBasicMaterial({ map: canvasTexture(2048, 1024, () => {}), side: THREE.BackSide, fog: false, depthWrite: false }));
      this.open.renderOrder = -1;
      this.scene.add(this.open);
    }
    if (this.open) this.open.visible = !!map;
    if (!map || this.open.of === map.id) return;
    this.open.of = map.id;
    const tex = this.open.material.map;
    paintSky(tex.image.getContext('2d'), 2048, 1024, map.sky, !!map.arena);
    tex.needsUpdate = true;
  }

  drop(meshes) { for (const m of meshes || []) { this.scene.remove(m); m.geometry.dispose(); } }

  load(map) {
    if (this.map === map) return;
    this.map = map;
    const free = map === LOBBY;
    this.drop(this.meshes);
    this.drop(this.casinoMeshes);
    this.drop(this.arcadeMeshes);
    this.meshes = free ? this.addHall(map.draw) : map.arena ? this.addArena(map) : this.add([...map.boxes, ...this.edges(map)]);
    this.casinoMeshes = free ? this.add(map.casino) : [];
    this.arcadeMeshes = free ? this.add(map.arcade) : [];
    this.seen = '';
    for (const side of SIDES) if (!free) { this.drop(this.lanes[side]?.meshes); delete this.lanes[side]; }
    this.scene.background.setHex(map.sky);
    Object.assign(this.scene.fog, free ? { near: 70, far: 480 } : { near: 1e8, far: 1e9 });
    for (const o of this.lobbyOnly) o.visible = free;
    this.setSky(free ? null : map);
    for (const s of this.screens) s.mesh.visible = false;
    this.solid = this.walls = map.boxes;
    this.clearTargets();
    this.marker.visible = false;
    this.pointer.at(null);
    if (!free) for (const b of this.boards) b.show(null);
  }

  // Only the rooms you can see into are drawn, see gates.js
  see({ hall, casino, arcade }) {
    const key = `${hall}${casino}${arcade}`;
    if (this.seen === key) return;
    this.seen = key;
    this.hallOn = hall;
    for (const m of this.casinoMeshes) m.visible = casino || hall;
    for (const m of this.arcadeMeshes) m.visible = arcade || hall; // the runners on the left see it from outside
    for (const o of [...this.meshes, ...this.lobbyOnly, ...SIDES.flatMap(s => this.lanes[s]?.meshes || []), this.hall]) o.visible = hall;
  }

  // The courses behind the two windows. True when one was rebuilt
  setLanes(lanes) {
    const changed = SIDES.filter(side => {
      const map = laneMap(side, lanes[side].map, lanes[side].level);
      if (this.lanes[side]?.map === map) return false;
      this.drop(this.lanes[side]?.meshes);
      this.lanes[side] = { map, meshes: this.add([...map.boxes, ...this.edges(map)]) };
      for (const m of this.lanes[side].meshes) m.visible = this.hallOn !== false;
      return true;
    });
    if (changed.length) {
      this.solid = [...LOBBY.boxes, ...SIDES.flatMap(s => this.lanes[s].map.boxes.filter(b => !b.deco))];
      this.walls = this.solid.filter(b => !b.barrier);
    }
    return changed;
  }

  setMarker(x, y, z, r, h, color) {
    this.marker.visible = true;
    this.marker.position.set(x, y + 0.02, z);
    this.marker.scale.set(r, h, r);
    this.marker.material.color.set(color);
  }

  addTarget(t) {
    if (this.targets.has(t.i)) return;
    const mesh = new THREE.Mesh(this.sphere, this.targetMat);
    mesh.position.set(t.x, t.y, t.z);
    mesh.scale.setScalar(t.r);
    this.scene.add(mesh);
    this.targets.set(t.i, { ...t, mesh, born: performance.now() });
  }

  removeTarget(i) {
    const t = this.targets.get(i);
    if (!t) return null;
    this.scene.remove(t.mesh);
    this.targets.delete(i);
    return t;
  }

  clearTargets() { for (const i of [...this.targets.keys()]) this.removeTarget(i); }

  // Draws everything once, also what is behind you. Pictures and figures go to the graphics card
  // when they are first drawn: turning around in the hall for the first time froze for 60 ms
  preload(renderer, camera) {
    const culled = [];
    this.scene.traverse(o => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
    renderer.render(this.scene, camera);
    for (const o of culled) o.frustumCulled = true;
  }

  // Moving targets, and the sky stays where the player is
  update(now, camera) {
    this.workAhead(2);
    for (const t of this.targets.values()) if (t.move) t.mesh.position.x = targetX(t, (now - t.born) / 1000);
    if (this.bolt.visible) { this.bolt.rotation.y = now / 1500; for (const o of this.alive) o.move(now / 1000); }
    for (const s of [this.sky, this.open]) if (s?.visible) s.position.copy(camera.position);
  }

  dispose() {
    this.mat.map.dispose(); this.arenaMat?.map.dispose(); this.woodMat?.map.dispose(); this.open?.material.map.dispose(); this.marker.geometry.dispose(); this.sphere.dispose();
    this.pointer.root.traverse(o => o.geometry?.dispose());
    this.drop([...this.meshes, ...this.casinoMeshes, ...this.arcadeMeshes]);
    for (const side of SIDES) this.drop(this.lanes[side]?.meshes);
    for (const s of this.screens) { s.shot.dispose(); s.mesh.geometry.dispose(); }
    for (const b of this.boards) { b.tex.dispose(); b.mesh.geometry.dispose(); }
    for (const o of this.lobbyOnly) { o.geometry.dispose(); o.material.map?.dispose(); o.children[0]?.geometry.dispose(); }
  }

  // ---------- boards ----------
  buildBoards() {
    loadPictures();
    const s = this.hall, board = (...a) => new Board(s, ...a), { x: X, z: Z } = HALL;
    this.stage = board(0, 4.85, Z - 0.1, 37.8, 8.6, 'n', 80, 0.76);
    // big signs above the windows, and where you choose: next to the door, in front of you
    this.laneSigns = { west: board(-X + 0.06, 8.05, -7.6, 31, 4.5, 'e', 60), east: board(X - 0.06, 8.05, -7.6, 31, 4.5, 'w', 60) };
    this.laneBoards = { west: board(-X + 0.06, 3, 17.2, 11.6, 5, 'e', 110), east: board(X - 0.06, 3, 17.2, 11.6, 5, 'w', 110) };
    this.boothBoards = BOOTHS.map(x => board(x * 0.967, 8.05, -Z + 0.06, 10.5, 4.5, 's', 80, 0.96));
    this.desks = BOOTHS.map(x => board(x, 2.55, -31.1, 10, 3, 's', 100));
    this.scores = BOOTHS.map(x => board(x, 6.55, -49.42, 9, 1.4, 's', 60));
    this.runs = board(-X + 0.06, 8.05, 15.8, 14.6, 4.5, 'e');
    this.aims = board(X - 0.06, 8.05, 15.8, 14.6, 4.5, 'w');
    this.boards = [this.stage, ...Object.values(this.laneSigns), ...Object.values(this.laneBoards), ...this.boothBoards, ...this.desks, ...this.scores, this.runs, this.aims];
  }

  // Nearest board in this direction
  pick(o, d, max) {
    let best = null;
    for (const b of [...this.boards, ...this.more]) { const h = b.pick(o, d); if (h && h.t < max) { max = h.t; best = h; } }
    return best;
  }

  updateBoards(room, myId, whoIsIn, since = 0) {
    const people = room.players.filter(p => !p.bot), me = people.find(p => p.id === myId), css = (c) => '#' + c.toString(16).padStart(6, '0');
    const LEVEL_INK = { easy: '#4fb286', normal: '#f0c24a', hard: '#ef6a5c' };
    const name = (id) => room.players.find(p => p.id === id)?.name || '';
    const cells = (list, x, y, w, h, cols, make, gap = 0.12) => list.map((v, i) => ({ x: x + (i % cols) * (w + gap), y: y + Math.floor(i / cols) * (h + gap), w, h, ...make(v, i) }));

    this.emblem.draw();
    // parkour, both sides
    for (const side of SIDES) {
      const l = room.lanes[side], there = whoIsIn(side), accent = css(ACCENT[side]), jumps = (id) => MAPS[id].path.filter(p => !MAPS[id].surf || p.surf).length - !MAPS[id].surf, best = room.records[`${l.map}/${l.level}`];
      this.laneSigns[side].show({ accent, items: [
        { text: t('PARKOUR'), x: 0.8, y: 0.75, w: 12, size: 0.62, color: accent },
        { text: t(MAPS[l.map].name), x: 0.75, y: 2.05, w: 10.6, size: 1.7, weight: 700 },
        { text: t(LEVELS[l.level].name), x: 0.8, y: 3.6, w: 4, size: 0.72, color: LEVEL_INK[l.level] },
        { text: t(MAPS[l.map].surf ? '{0} ramps' : '{0} jumps', jumps(l.map)), x: 5, y: 3.6, w: 6, size: 0.72, color: '#aab1bf', weight: 500 },
        { text: there.length ? t('RUNNING NOW') : '', x: 19.4, y: 0.75, w: 10.8, size: 0.62, align: 'right', color: accent },
        { text: there.length ? there.join(', ') : t('Free'), x: 19.4, y: 2.05, w: 10.8, size: 1.25, align: 'right', color: there.length ? '#ffffff' : '#4fb286' },
        { text: best ? t('Record {0} s, {1}', (best.ms / 1000).toFixed(2), best.name) + `  ·  ${t('beat it: +{0}', Math.round(PAY.record * PAY.jump[l.level]))}` : t('No record yet'), x: 17.4, y: 3.6, w: 12.8, size: 0.62, align: 'right', color: '#aab1bf', weight: 500 }
      ] });
      this.laneBoards[side].show({ accent, items: [
        { text: t('CHOOSE A COURSE'), x: 0.35, y: 0.45, w: 6, size: 0.42 },
        { text: t('then go through the door'), x: 5.4, y: 0.47, w: 2.9, size: 0.25, align: 'right', color: '#98a0af', weight: 500 },
        ...cells(COURSES, 0.3, 0.82, 2.6, 0.49, 3, (id) => ({ title: t(MAPS[id].name), note: String(jumps(id)), on: l.map === id, action: { t: 'lane', side, map: id } }), 0.08),
        { text: t('DIFFICULTY'), x: 8.75, y: 0.45, w: 2.5, size: 0.3, color: '#98a0af' },
        ...cells(Object.keys(LEVELS), 8.7, 0.82, 2.6, 1.25, 1, (id) => {
          const r = room.records[`${l.map}/${id}`];
          return { title: t(LEVELS[id].name), sub: r ? t('Record {0} s, {1}', (r.ms / 1000).toFixed(2), r.name) : t('No record yet'), accent: LEVEL_INK[id], on: l.level === id, action: { t: 'lane', side, level: id } };
        }, 0.09)
      ] });
    }

    // aim ranges
    BOOTHS.forEach((_, i) => {
      const b = room.booths[i], there = whoIsIn('aim' + i), best = room.aimBest[`${b.drill}/${b.level}`], accent = css(ACCENT.north);
      const record = best ? t('Record {0}, {1}', best.score, best.name) : t('No record yet');
      this.boothBoards[i].show({ accent, items: [
        { text: t('AIM {0}', i + 1), x: 0.5, y: 0.75, w: 3.4, size: 0.62, color: accent },
        { text: there.length ? there.join(', ') : t('Free'), x: 4, y: 0.75, w: 6, size: 0.55, align: 'right', color: there.length ? '#ffffff' : '#4fb286' },
        { text: t(DRILLS[b.drill].name), x: 0.45, y: 2.05, w: 9.6, size: 1.3, weight: 700 },
        { text: t(LEVELS[b.level].name), x: 0.5, y: 3.6, w: 2.6, size: 0.6, color: LEVEL_INK[b.level] },
        { text: record, x: 3.2, y: 3.6, w: 6.8, size: 0.5, align: 'right', color: '#aab1bf', weight: 500 }
      ] });
      this.desks[i].show(b.by ? null : { accent, items: [
        { title: b.last ? t('AGAIN') : t('START'), sub: b.last ? t('{0} hits, {1}% accuracy', b.last.score, b.last.hit) : record, x: 0.2, y: 0.2, w: 3.7, h: 2.6, center: true, fill: '#ff6a3d', ink: '#1c0c06', action: { t: 'aim', i } },
        ...cells(Object.keys(DRILLS), 4.05, 0.2, 1.85, 0.84, 3, (id) => ({ title: t(DRILLS[id].name), center: true, on: b.drill === id, action: { t: 'booth', i, drill: id } }), 0.09),
        { text: t(DRILLS[b.drill].desc), x: 4.05, y: 2.12, w: 5.7, size: 0.22, color: '#aab1bf', weight: 500 },
        ...cells(Object.keys(LEVELS), 4.05, 2.28, 1.85, 0.52, 3, (id) => ({ title: t(LEVELS[id].name), center: true, accent: LEVEL_INK[id], on: b.level === id, action: { t: 'booth', i, level: id } }), 0.09)
      ] });
      this.scores[i].show(b.by ? { accent, items: [
        { text: name(b.by), x: 0.3, y: 0.7, w: 4, size: 0.5 }, { text: String(b.score), x: 4.2, y: 0.72, w: 2, size: 0.9, align: 'center', color: '#ff9a76' },
        { text: t('{0} s', Math.max(0, Math.ceil((b.left - since) / 1000))), x: 6.4, y: 0.7, w: 2.3, size: 0.5, align: 'right', color: '#aab1bf' }
      ] } : null);
    });

    // results
    const lines = (title, list) => [{ text: title, x: 0.5, y: 0.7, w: 9.8, size: 0.6 }, ...(list.length ? list : [[t('Nobody yet. Be the first.'), '']]).slice(-5).flatMap(([a, b], i) => [
      { text: a, x: 0.5, y: 1.55 + i * 0.6, w: 10.4, size: 0.42, weight: 500, color: '#dfe3ea' }, { text: b, x: 11, y: 1.55 + i * 0.6, w: 3.1, size: 0.42, align: 'right', color: '#aab1bf' }])];
    const split = (key) => key.split('/');
    this.runs.show({ accent: css(ACCENT.west), items: lines(t('Parkour records'), Object.entries(room.records).map(([k, r]) => { const [m, l] = split(k); return [`${t(MAPS[m].name)}, ${t(LEVELS[l].name)}: ${r.name}`, t('{0} s', (r.ms / 1000).toFixed(2))]; })) });
    this.aims.show({ accent: css(ACCENT.east), items: lines(t('Aim records'), Object.entries(room.aimBest).map(([k, r]) => { const [d, l] = split(k); return [`${t(DRILLS[d].name)}, ${t(LEVELS[l].name)}: ${r.name}`, String(r.score)]; })) });

    this.stage.show({ accent: css(ACCENT.south), items: this.stageItems(room, myId, me, people, cells) });
  }

  // Everything about matches. Only the host can press these, unless the host lets everybody vote
  stageItems(room, myId, me, people, cells) {
    const isHost = room.host === myId, vote = room.pick === 'vote', can = vote || isHost, count = people.length, mode = MODES[room.mode], map = MAPS[room.map];
    const voters = (key, id) => people.filter(p => p[key] === id).map(p => p.color);
    const choice = (kind, key, id, title, cur) => ({ title, on: cur === id, votes: voters(key, id), action: can ? { t: 'vote', kind, id } : null });
    const host = people.find(p => p.id === room.host)?.name || '', starting = room.phase === 'starting';
    const ready = people.filter(p => p.ready), mine = ready.some(p => p.id === myId);
    const label = (text, x, y, w = 9) => ({ text, x, y, w, size: 0.32, color: '#98a0af' });
    const go = starting ? { title: t('STARTING'), sub: can ? t('shoot again to cancel') : '', fill: '#1f6b46', action: can ? { t: 'ready' } : null }
      : vote ? { title: t(mine ? 'YOU ARE READY' : 'SHOOT TO BE READY'), sub: t('{0} of {1} ready', ready.length, Math.floor(count / 2) + 1), fill: mine ? '#1f6b46' : '#f0c24a', ink: mine ? '#ffffff' : '#1d1604', action: { t: 'ready' } }
        : isHost ? { title: t('START THE MATCH'), sub: t('takes everybody along'), fill: '#f0c24a', ink: '#1d1604', action: { t: 'ready' } }
          : { title: t('{0} starts the matches', host), off: true };
    const maps = mapsFor(room.mode), many = maps.length > 12, pic = (id) => (mapImage(id) ? id : undefined);
    const items = [
      { text: t('MATCHES'), x: 0.5, y: 0.55, w: 9, size: 0.66 },
      { text: vote ? t('Everybody votes') : isHost ? t('Only you can change this board') : t('Only {0} can change this board', host), x: 10, y: 0.6, w: 17.8, size: 0.38, align: 'center', color: '#f0c24a' },
      ...(isHost ? [{ title: t(vote ? 'Only I decide' : 'Let everyone vote'), x: 30.6, y: 0.2, w: 6.8, h: 0.76, center: true, action: { t: 'pick', id: vote ? 'host' : 'vote' } }] : []),
      label(t('MODE'), 0.5, 1.4), label(t('MAP'), 24.4, 1.4),
      ...cells(Object.keys(MODES), 0.45, 1.72, 4.2, 1.24, 3, (id) => {
        const m = MODES[id], few = count + (m.pvp ? +room.bots : 0) < m.min;
        return { ...choice('mode', 'vm', id, t(m.name), room.mode), off: few, sub: few ? t('Needs {0} players or bots', m.min) : '' };
      }),
      ...cells(maps, 24.35, 1.72, many ? 2.52 : 3.18, maps.length > 20 ? 0.99 : many ? 1.22 : 1.66, many ? 5 : 4, (m) => ({ ...choice('map', 'vp', m.id, t(m.name), room.map), pic: pic(m.id) })),
      // in the middle: what will be played
      ...(pic(map.id) ? [{ x: 14.3, y: 1.15, w: 9.1, h: 3.1, pic: map.id, bar: 1.5 }] : []),
      { text: t(mode.name) + (mode.versus ? ` ${room.size}` : ''), x: 14.6, y: 3.42, w: 8.5, size: 0.62 },
      { text: t(mode.desc), x: 14.3, y: 4.5, w: 9.1, size: 0.29, align: 'center', color: '#aab1bf' },
      { text: t(map.name) + (mode.course ? `, ${t(LEVELS[room.level].name)}` : ''), x: 14.6, y: 3.95, w: 8.5, size: 0.44, color: '#f0c24a' },
      { x: 14.3, y: 4.78, w: 9.1, h: 1.25, center: true, ...go }
    ];
    // everybody chooses the own team, or only to watch
    if (mode.pvp) [['RED', '#8f3a34'], ['BLUE', '#2f5796'], ['WATCH', '#444b58']].forEach(([title, fill], i) => {
      const id = i + 1;
      if (id === 3 || (mode.teams && !mode.coop)) items.push({ x: 14.3 + i * 3.07, y: 6.18, w: 2.96, h: 0.8, title: t(title), center: true, on: me?.side === id, accent: '#ffffff', fill: me?.side === id ? '' : fill, votes: voters('side', id), action: { t: 'side', id } });
    });
    const row = (title, list, x, w, make) => [label(title, x, 7.28, 12), ...cells(list, x, 7.52, w, 0.82, 20, make)];
    if (mode.versus) items.push(...row(t('HOW MANY AGAINST HOW MANY'), SIZES, 0.45, 1.55, (id) => ({ ...choice('size', 'vs', id, id, room.size), center: true })));
    else if ((mode.pvp && !mode.waves) || room.mode === 'training') items.push(...row(t('BOTS'), BOTS.map(String), 0.45, 1.55, (id) => ({ ...choice('bots', 'vb', id, id, room.bots), center: true })));
    if (mode.pvp || room.mode === 'training') items.push(...row(t('BOT LEVEL'), Object.keys(SKILLS), 24.35, 4.28, (id) => ({ ...choice('skill', 'vk', id, t(SKILLS[id]), room.skill), center: true })));
    if (mode.course) items.push(...row(t('DIFFICULTY'), Object.keys(LEVELS), 0.45, 4.2, (id) => ({ ...choice('level', 'vd', id, t(LEVELS[id].name), room.level), center: true })));
    return items;
  }
}
