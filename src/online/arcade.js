// The game room as you see it: what you hold, what flies, rolls and falls, and the screens.
// Your own throw starts at once; what it was worth is decided by the room.
import * as THREE from 'three';
import {
  AZ, HALLWAY, HOOPS, HOOP_Y, HOOP_R, RING_Z, BALL_R, COURT, THREE_M, ballStart, ballNeed, flyBall, DARTS, DART_X, DART_Y, DART_R, DART_ORDER, DART_RINGS, dartScore, dartName,
  LANES, FOUL_Z, PINS_Z, LANE_W, BOWL_R, APPROACH, MAX_ANGLE, PIN_SPOTS, rollBall, bowlCard, FOOS, FT, RODS, FOOS_WIN, KICK, newFoos, foosStep, CABINETS, ARC_PAY
} from '../../shared/arcade.mjs';
import { Board, FONT } from './boards.js';
import { bake, pools, canvasTexture } from './world.js';
import { ballPicture, pinParts } from './gates.js';
import { soundManager } from '../audio/SoundEngine.js';
import { t } from '../core/i18n.js';

const CYAN = '#2fe6ff', PINK = '#ff3da6', SUN = '#ffc23d', LIME = '#9dff4a', MUTE = '#8d93b8', GO = '#2f9e58', RED = '#ff5a5a', TAU = Math.PI * 2;
const SIDE = ['#ff5a5a', '#5a9bff'], ROD_Y = 1.055, FIELD_Y = 0.93;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (k) => 1 - (1 - clamp(k, 0, 1)) ** 3;
const wave = (s) => 1 - Math.abs(1 - (s % 2)); // 0 -> 1 -> 0 …
const basic = (o) => new THREE.MeshBasicMaterial(o);
const cyl = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n), cube = (w, h, d) => new THREE.BoxGeometry(w, h, d), sphere = (r) => new THREE.SphereGeometry(r, 18, 12);
const label = (g, text, x, y, size, color = '#fff', align = 'center', weight = 600, max = 0) => { g.font = `${weight} ${size}px ${FONT}`; if (max) { const w = g.measureText(text).width; if (w > max) g.font = `${weight} ${size * max / w}px ${FONT}`; } g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(text, x, y); };
const flat = (w, d, map, x, y, z, o = {}) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), basic({ map, ...o })); m.position.set(x, y, z); return m; };
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();

// ---------- pictures ----------
const carpet = () => {
  const m = canvasTexture(1024, 1024, (g) => {
    g.fillStyle = '#15132e'; g.fillRect(0, 0, 1024, 1024);
    let seed = 11; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647, C = ['#1f8fa8', '#a82c78', '#a8812f', '#5b3fb0', '#5d9434'];
    for (let i = 0; i < 90; i++) {
      const x = r() * 1024, y = r() * 1024, s = 16 + r() * 34, a = r() * TAU, k = i % 5; g.strokeStyle = g.fillStyle = C[Math.floor(r() * 5)]; g.lineWidth = 6; g.lineCap = 'round';
      for (const ox of [-1024, 0, 1024]) for (const oy of [-1024, 0, 1024]) { // meets itself at the edges
        g.save(); g.translate(x + ox, y + oy); g.rotate(a); g.beginPath();
        if (k === 0) { g.arc(0, 0, s * 0.6, 0, TAU); g.stroke(); } else if (k === 1) { g.moveTo(0, -s * 0.7); g.lineTo(s * 0.7, s * 0.5); g.lineTo(-s * 0.7, s * 0.5); g.closePath(); g.stroke(); }
        else if (k === 2) { for (let j = 0; j < 5; j++) g.lineTo(-s + j * s * 0.5, j % 2 ? -s * 0.25 : s * 0.25); g.stroke(); } else if (k === 3) { g.arc(0, 0, s * 0.8, 0, 2); g.stroke(); } else { g.arc(0, 0, 5, 0, TAU); g.arc(20, 8, 4, 0, TAU); g.fill(); }
        g.restore();
      }
    }
  });
  m.wrapS = m.wrapT = THREE.RepeatWrapping; return m;
};
const planks = (w, h, tone, more) => canvasTexture(w, h, (g, W, H) => {
  g.fillStyle = `hsl(${tone[0]},${tone[1]}%,${tone[2]}%)`; g.fillRect(0, 0, W, H);
  const n = tone[3]; for (let i = 0; i < n; i++) for (let j = 0; j < 9; j++) { const v = Math.abs(Math.sin(i * 12.9 + j * 78.2) * 43758) % 1; g.fillStyle = `hsla(${tone[0]},${tone[1]}%,${v > 0.5 ? 100 : 0}%,${v * 0.075})`; g.fillRect(i * W / n, (j + (i % 2) / 2) * H / 8 - H / 16, W / n, H / 8); }
  g.fillStyle = 'rgba(40,18,0,.28)'; for (let i = 1; i < n; i++) g.fillRect(i * W / n, 0, 1.5, H);
  more?.(g, W, H);
});
const court = () => { // lines in metres
  const w = COURT.x1 - COURT.x0, d = COURT.z1 - AZ.z0;
  return planks(1024, Math.round(1024 * d / w), [27, 52, 50, 26], (g) => {
    const k = 1024 / w; g.scale(k, k); g.translate(-COURT.x0, -AZ.z0); g.strokeStyle = 'rgba(255,255,255,.88)'; g.lineWidth = 0.07;
    const half = (HOOPS[0] + HOOPS[1]) / 2;
    HOOPS.forEach((x, i) => {
      g.save(); g.beginPath(); g.rect(i ? half : COURT.x0, AZ.z0, i ? COURT.x1 - half : half - COURT.x0, 12); g.clip();
      g.fillStyle = i ? 'rgba(255,61,166,.3)' : 'rgba(47,156,255,.34)'; g.fillRect(x - 1.2, AZ.z0, 2.4, 5.2); g.strokeRect(x - 1.2, AZ.z0, 2.4, 5.2);
      g.beginPath(); g.arc(x, AZ.z0 + 5.2, 1.2, 0, Math.PI); g.stroke(); g.beginPath(); g.arc(x, RING_Z, THREE_M, 0, Math.PI); g.stroke(); g.restore();
      label(g, '3', x, RING_Z + THREE_M + 0.55, 0.62, '#fff', 'center', 700); label(g, '2', x, RING_Z + THREE_M - 0.55, 0.5, 'rgba(255,255,255,.75)', 'center', 700);
    });
    g.beginPath(); g.moveTo(half, AZ.z0); g.lineTo(half, COURT.z1); g.stroke(); g.strokeRect(COURT.x0 + 0.05, AZ.z0 + 0.05, w - 0.1, d - 0.1);
  });
};
const lane = () => planks(256, 2048, [33, 58, 62, 18], (g, W, H) => { // z runs down the picture, the pins are at the bottom
  const m = H / (PINS_Z + 2 - FOUL_Z), c = W / LANE_W;
  g.fillStyle = '#20223e'; g.fillRect(0, 0, W, 0.06 * m); g.fillStyle = '#6b3512';
  for (let i = -3; i <= 3; i++) { const x = W / 2 + i * 0.18 * c, y = (4.6 - Math.abs(i) * 0.35 + 0.6) * m; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 9, y - 0.36 * m); g.lineTo(x + 9, y - 0.36 * m); g.fill(); }
  for (const z of [1.6, 2]) for (let i = -4; i <= 4; i++) { g.beginPath(); g.ellipse(W / 2 + i * 0.13 * c, z * m, 4, 4 * m / c, 0, 0, TAU); g.fill(); }
  g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(0, (PINS_Z - FOUL_Z - 0.4) * m, W, H);
});
const dartboard = () => canvasTexture(1024, 1024, (g) => {
  const R = 395, k = DART_RINGS, seg = TAU / 20; g.translate(512, 512);
  g.beginPath(); g.arc(0, 0, 508, 0, TAU); g.fillStyle = '#17181c'; g.fill();
  for (let i = 0; i < 20; i++) {
    const a = i * seg - Math.PI / 2 - seg / 2, ring = (r0, r1, c) => { g.beginPath(); g.arc(0, 0, r1 * R, a, a + seg); g.arc(0, 0, r0 * R, a + seg, a, true); g.closePath(); g.fillStyle = c; g.fill(); g.strokeStyle = '#c9ccd4'; g.lineWidth = 2.5; g.stroke(); };
    const c = i % 2 ? '#ece0c4' : '#1b1b1f', b = i % 2 ? '#1f8f4a' : '#c9252f';
    ring(k.ring, k.t0, c); ring(k.t0, k.t1, b); ring(k.t1, k.d0, c); ring(k.d0, k.d1, b);
    const m = i * seg - Math.PI / 2; label(g, String(DART_ORDER[i]), Math.cos(m) * 450, Math.sin(m) * 450, 62, '#f4f2ea', 'center', 700);
  }
  for (const [r, c] of [[k.ring, '#1f8f4a'], [k.bull, '#c9252f']]) { g.beginPath(); g.arc(0, 0, r * R, 0, TAU); g.fillStyle = c; g.fill(); g.strokeStyle = '#c9ccd4'; g.stroke(); }
});
const neon = (g, c, w, draw) => { g.lineCap = g.lineJoin = 'round'; for (const [col, k, blur] of [[c, 1, w * 5], [c, 1, w * 2], ['#fff', 0.35, 0]]) { g.shadowColor = c; g.shadowBlur = blur; g.strokeStyle = col; g.lineWidth = w * k; g.beginPath(); draw(g); g.stroke(); } g.shadowBlur = 0; };
const pinLine = (g, x, y, s) => { g.moveTo(x - 0.1 * s, y); g.bezierCurveTo(x - 0.34 * s, y - 0.35 * s, x - 0.1 * s, y - 0.55 * s, x - 0.09 * s, y - 0.72 * s); g.bezierCurveTo(x - 0.2 * s, y - 1.02 * s, x + 0.2 * s, y - 1.02 * s, x + 0.09 * s, y - 0.72 * s); g.bezierCurveTo(x + 0.1 * s, y - 0.55 * s, x + 0.34 * s, y - 0.35 * s, x + 0.1 * s, y); g.closePath(); };
const mural = () => canvasTexture(2048, 512, (g, W, H) => { // neon on the long wall
  for (let i = 0; i < 6; i++) neon(g, ['#ff3da6', '#ff6a3d', '#ffc23d', '#9dff4a', '#2fe6ff', '#9a5cff'][i], 7, (q) => { q.moveTo(0, 330 + i * 24); q.lineTo(620 + i * 18, 330 + i * 24); q.quadraticCurveTo(760 + i * 8, 330 + i * 24, 820, 240 + i * 24); q.lineTo(1000, 70 + i * 24); q.quadraticCurveTo(1060, 20 + i * 24, 1140, 20 + i * 24); q.lineTo(W, 20 + i * 24); });
  for (const [x, y, s, c] of [[180, 270, 210, '#ffffff'], [290, 280, 230, '#ff8fcb'], [400, 270, 210, '#ffffff']]) neon(g, c, 8, (q) => pinLine(q, x, y, s));
  neon(g, '#2fe6ff', 9, (q) => { q.arc(560, 200, 78, 0, TAU); }); for (const [a, b] of [[-22, -28], [10, -36], [-2, -4]]) neon(g, '#2fe6ff', 6, (q) => { q.arc(560 + a, 200 + b, 9, 0, TAU); });
  neon(g, '#ff8a3d', 9, (q) => { q.arc(1280, 330, 110, 0, TAU); q.moveTo(1170, 330); q.lineTo(1390, 330); q.moveTo(1280, 220); q.lineTo(1280, 440); q.moveTo(1203, 252); q.quadraticCurveTo(1260, 330, 1203, 408); q.moveTo(1357, 252); q.quadraticCurveTo(1300, 330, 1357, 408); });
  for (const [r, c] of [[118, '#ff3da6'], [82, '#2fe6ff'], [46, '#ffc23d'], [14, '#ff3d3d']]) neon(g, c, 8, (q) => { q.arc(1600, 330, r, 0, TAU); }); neon(g, '#9dff4a', 7, (q) => { q.moveTo(1606, 324); q.lineTo(1730, 220); q.lineTo(1768, 224); q.moveTo(1730, 220); q.lineTo(1732, 182); });
  neon(g, '#9a5cff', 8, (q) => { for (const [x, y, w, h] of [[1850, 270, 160, 110]]) { q.roundRect(x, y, w, h, 40); q.moveTo(x + 40, y + 55); q.lineTo(x + 76, y + 55); q.moveTo(x + 58, y + 37); q.lineTo(x + 58, y + 73); q.moveTo(x + 122, y + 44); q.arc(x + 114, y + 44, 8, 0, TAU); q.moveTo(x + 140, y + 66); q.arc(x + 132, y + 66, 8, 0, TAU); } });
});
const mask = () => canvasTexture(1360, 500, (g, W, H) => { // over the pins
  const l = g.createLinearGradient(0, 0, 0, H); l.addColorStop(0, '#1b0d3a'); l.addColorStop(0.6, '#6b1d74'); l.addColorStop(1, '#ff5a7a'); g.fillStyle = l; g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffd35c'; g.beginPath(); g.arc(W / 2, 330, 170, Math.PI, 0); g.fill(); g.fillStyle = '#6b1d74'; for (let i = 0; i < 5; i++) g.fillRect(W / 2 - 180, 205 + i * 27, 360, 4 + i * 2.4);
  g.strokeStyle = 'rgba(47,230,255,.8)'; g.lineWidth = 3; g.fillStyle = '#120a28'; g.fillRect(0, 330, W, H); for (let i = 0; i < 9; i++) { const y = 330 + i * i * 2.8; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } for (let i = -14; i <= 14; i++) { g.beginPath(); g.moveTo(W / 2 + i * 34, 330); g.lineTo(W / 2 + i * 190, H); g.stroke(); }
  for (const x of [170, 270, W - 270, W - 170]) neon(g, '#ffffff', 8, (q) => pinLine(q, x, 300, 230));
});
const GAMES = ['#ff3da6', '#2fe6ff', '#ffc23d', '#9dff4a', '#9a5cff', '#ff6a3d'];
const cabinets = () => canvasTexture(768, 256, (g) => { // six games, two pictures each
  for (let i = 0; i < 6; i++) for (let f = 0; f < 2; f++) {
    g.save(); g.translate(i * 128, f * 128); g.beginPath(); g.rect(0, 0, 128, 128); g.clip(); g.fillStyle = '#05060f'; g.fillRect(0, 0, 128, 128); g.fillStyle = GAMES[i];
    const px = (x, y, w = 6, h = 6, c = GAMES[i]) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    if (i === 0) { for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) { const x = 14 + c * 21 + f * 6, y = 20 + r * 18; px(x, y, 12, 6); px(x - 2, y + 4, 4, 5); px(x + 10, y + 4, 4, 5); } px(58 - f * 10, 108, 16, 6, '#fff'); px(65 - f * 10, 80 - f * 20, 2, 10, '#fff'); }
    else if (i === 1) { for (let k = 0; k < 9; k++) px(14 + k * 9 + f * 9, 64 - (k > 5 ? 9 * (k - 5) : 0), 8, 8); px(100, 30, 8, 8, RED); }
    else if (i === 2) { g.beginPath(); g.moveTo(50, 64); g.arc(50, 64, 26, f ? 0.15 : 0.6, f ? -0.15 : -0.6); g.fill(); for (let k = 0; k < 3; k++) px(88 + k * 14 - f * 7, 61, 6, 6, '#fff'); }
    else if (i === 3) { for (const [x, y] of [[0, 9], [1, 9], [2, 9], [2, 8], [4, 9], [5, 9], [6, 9], [5, 8], [7, 9], [0, 8]]) px(24 + x * 10, 20 + y * 10, 9, 9, GAMES[(x + y) % 6]); for (const [x, y] of [[3, 0], [3, 1], [3, 2], [4, 2]]) px(24 + x * 10, 20 + (y + f * 2) * 10, 9, 9, CYAN); }
    else if (i === 4) { px(8, 40 + f * 20, 5, 28, '#fff'); px(115, 60 - f * 20, 5, 28, '#fff'); for (let y = 6; y < 128; y += 14) px(62, y, 3, 7, '#555a80'); px(40 + f * 36, 50 + f * 16, 8, 8); }
    else { g.fillStyle = '#2a2d44'; g.beginPath(); g.moveTo(54, 50); g.lineTo(74, 50); g.lineTo(124, 128); g.lineTo(4, 128); g.fill(); for (let k = 0; k < 4; k++) px(62, 56 + ((k * 20 + f * 10) % 74), 3 + k, 8, '#fff'); px(44, 98, 34, 12, RED); px(50, 90, 22, 10, RED); px(0, 30, 128, 2); }
    g.restore();
  }
});

// ---------- what stands still: one mesh ----------
function furniture() {
  const list = [], put = (g, hex, x, y, z, glow) => list.push([g.translate(x, y, z), hex, false, glow]);
  for (const x of HOOPS) { put(new THREE.TorusGeometry(HOOP_R, 0.018, 10, 36).rotateX(Math.PI / 2), 0xff5a1f, x, HOOP_Y, RING_Z, true); put(cube(0.12, 0.05, 0.2), 0xff5a1f, x, HOOP_Y, RING_Z - HOOP_R - 0.08); }
  for (const y of [0.62, 1.12]) for (let i = 0; i < 6; i++) put(sphere(BALL_R), 0xd9702a, -31.8 - 0.68 + i * 0.27, y, AZ.z0 + 0.5);
  for (const z of DARTS) { put(cyl(0.6, 0.6, 0.07, 40).rotateZ(Math.PI / 2), 0x0c0d14, AZ.x1 - 0.11, DART_Y, z); put(new THREE.TorusGeometry(0.6, 0.022, 8, 48).rotateY(Math.PI / 2), 0xffe8c0, AZ.x1 - 0.15, DART_Y, z, true); }
  [0xd8263a, 0x2f6fd0, 0x2f9e58, 0xe8a53a, 0x8a4fd0, 0x17181c, 0xff5aa8, 0x20a8b8].forEach((c, i) => put(sphere(BOWL_R), c, (LANES[0] + LANES[1]) / 2 - 0.14 + (i % 2) * 0.28, 0.66, 34.2 + Math.floor(i / 2) * 0.42));
  for (const x of [-28.2, -33]) for (const k of [-0.35, 0.3]) { put(cyl(0.045, 0.036, 0.14, 12), k < 0 ? 0xff3da6 : 0x2fe6ff, x + k, 0.47, 52.9); put(cyl(0.006, 0.006, 0.12, 5), 0xffffff, x + k + 0.015, 0.58, 52.9); }
  for (const z of CABINETS) { put(cyl(0.2, 0.19, 0.08), 0x3b2f78, AZ.x1 - 1.5, 0.62, z); put(cyl(0.03, 0.03, 0.6, 8), 0x8f98d8, AZ.x1 - 1.5, 0.3, z); put(cyl(0.17, 0.19, 0.03), 0x2b2f52, AZ.x1 - 1.5, 0.015, z); put(sphere(0.035), 0xff3d3d, AZ.x1 - 0.68, 1.13, z - 0.22, true); }
  // a lamp over each table
  for (const [x, z] of FOOS) for (const k of [-1, 1]) put(cube(2.2, 0.04, 0.06), 0xfff2d8, x, 2.7, z + k * 0.12, true);
  return new THREE.Mesh(bake(list), basic({ vertexColors: true }));
}
const net = () => { // strings between the ring and a smaller ring below
  const p = [], n = 12; for (let i = 0; i < n; i++) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) for (const q of [k, k + 1]) { const a = (i + s * q * 0.5) / n * TAU, r = HOOP_R - q * 0.042 + (q === 3 ? 0.02 : 0); p.push(Math.cos(a) * r, -q * 0.14, Math.sin(a) * r); }
  return new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)), new THREE.LineBasicMaterial({ color: 0xf4f6ff }));
};
const dartShape = (c) => bake([[new THREE.ConeGeometry(0.004, 0.05, 6).rotateX(-Math.PI / 2).translate(0, 0, -0.025), 0xd8dce6], [cyl(0.0085, 0.0085, 0.07, 10).rotateX(Math.PI / 2).translate(0, 0, 0.08), 0xb9a05a], [cyl(0.005, 0.005, 0.07, 8).rotateX(Math.PI / 2).translate(0, 0, 0.15), 0x22242c], ...[0, 1].flatMap(k => [[cube(0.055, 0.002, 0.05).rotateZ(k * Math.PI / 2).translate(0, 0, 0.19), c]])]); // the point is at 0, it flies towards -z

export class Arcade {
  constructor(game) {
    this.game = game;
    this.world = game.world;
    this.s = { ball: [], dart: [], bowl: [], foos: [], best: { foos: {} } };
    this.at = {};
    this.stale = new Set();
    this.painted = {};
    this.flying = []; this.darts = []; // what is in the air
    this.rolls = LANES.map(() => null);
    this.up = LANES.map(() => ({ up: Array(10).fill(true), at: -9999 }));
    this.tables = FOOS.map(() => ({ f: newFoos(), acc: 0, off: [0, 0], spin: 0, still: true }));
    this.sent = 0; this.kicks = 0;
    const root = this.root = new THREE.Group(); this.world.scene.add(root);
    const add = (o, x = 0, y = 0, z = 0) => { if (x || y || z) o.position.set(x, y, z); root.add(o); return o; };
    const board = (...a) => { const b = new Board(root, ...a); b.dark = true; return b; };
    this.b = {};
    HOOPS.forEach((x, i) => { this.b['ball' + i] = board(x, 5.35, AZ.z0 + 0.06, 4.6, 1.9, 's', 100); });
    DARTS.forEach((z, i) => { this.b['dart' + i] = board(AZ.x1 - 0.1, 3.36, z, 2.6, 1.86, 'w', 150); });
    LANES.forEach((x, i) => { this.b['bowl' + i] = board(x, 3.98, 42.02, 2.76, 1.82, 'n', 170); });
    FOOS.forEach(([x, z], i) => { this.b['foos' + i + 'n'] = board(x, 3.35, z - 0.06, 2.6, 1.1, 'n', 130); this.b['foos' + i + 's'] = board(x, 3.35, z + 0.06, 2.6, 1.1, 's', 130); });
    this.b.best = board(-30.6, 4.1, AZ.z1 - 0.1, 9, 4.4, 'n', 80);
    this.boards = Object.values(this.b);

    add(furniture());
    const rug = carpet(), room = flat(AZ.x1 - AZ.x0, AZ.z1 - AZ.z0, rug, (AZ.x0 + AZ.x1) / 2, 0.004, (AZ.z0 + AZ.z1) / 2), hall = flat(HALLWAY.x1 - AZ.x1 + 0.1, HALLWAY.z1 - HALLWAY.z0 + 0.5, rug, (HALLWAY.x1 + AZ.x1) / 2, 0.009, (HALLWAY.z0 + HALLWAY.z1) / 2 - 0.25);
    for (const m of [room, hall]) { const uv = m.geometry.attributes.uv, { width: w, height: h } = m.geometry.parameters; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * w / 5, uv.getY(i) * h / 5); add(m); }
    add(flat(COURT.x1 - COURT.x0, COURT.z1 - AZ.z0, court(), (COURT.x0 + COURT.x1) / 2, 0.009, (COURT.z1 + AZ.z0) / 2));
    add(flat(APPROACH.x1 - AZ.x0, FOUL_Z - APPROACH.z0, planks(1024, 700, [30, 50, 45, 34]), (AZ.x0 + APPROACH.x1) / 2, 0.009, (APPROACH.z0 + FOUL_Z) / 2));
    const wood = lane(), gutter = basic({ color: 0x0a0b18 });
    for (const x of LANES) { add(flat(LANE_W, PINS_Z + 2 - FOUL_Z, wood, x, 0.012, (PINS_Z + 2 + FOUL_Z) / 2)); }
    add(new THREE.Mesh(new THREE.PlaneGeometry(APPROACH.x1 - AZ.x0, PINS_Z + 2 - FOUL_Z).rotateX(-Math.PI / 2), gutter), (AZ.x0 + APPROACH.x1) / 2, 0.009, (PINS_Z + 2 + FOUL_Z) / 2);
    const face = basic({ map: dartboard() }); for (const z of DARTS) { const k = DART_R * 1024 / 395 / 2; add(new THREE.Mesh(new THREE.CircleGeometry(k * 508 / 512, 64).rotateY(-Math.PI / 2), face), DART_X - 0.03, DART_Y, z); }
    const glow = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }, art = add(new THREE.Mesh(new THREE.PlaneGeometry(22, 5.5).rotateY(Math.PI / 2), basic({ map: mural(), ...glow })), AZ.x0 + 0.03, 3.6, 38.5);
    add(new THREE.Mesh(new THREE.PlaneGeometry(APPROACH.x1 - AZ.x0, 2.5).rotateY(Math.PI), basic({ map: mask() })), (AZ.x0 + APPROACH.x1) / 2, 2.3, PINS_Z - 0.66);
    // pictures on the machines
    const shots = cabinets(), screens = CABINETS.map((z, i) => { const p = new THREE.PlaneGeometry(0.7, 0.62).rotateY(-Math.PI / 2).rotateZ(-0.12).translate(AZ.x1 - 0.63, 1.42, z), uv = p.attributes.uv; for (let k = 0; k < 4; k++) uv.setXY(k, (i + uv.getX(k)) / 6, 0.5 + uv.getY(k) / 2); return p; });
    this.screens = shots; for (const p of screens) add(new THREE.Mesh(p, this.shotMat ??= basic({ map: shots })));
    add(pools([
      ...HOOPS.map((x, i) => [x, 0.014, 29, 7, 11, 0xffd9a8, 0.3]), ...HOOPS.map((x, i) => [x, 4.4, AZ.z0 + 0.03, 6, 5, i ? 0xff3da6 : 0x2f9cff, 0.4, true]), ...DARTS.map((z, i) => [AZ.x1 - 1.8, 0.016, z, 4, 3.2, [0x2fe6ff, 0xff3da6, 0x9dff4a][i], 0.34]), ...LANES.map(x => [x, 0.018, PINS_Z + 0.4, 3, 4, 0xffffff, 0.45]), [(AZ.x0 + APPROACH.x1) / 2, 0.016, 33.8, 9, 6, 0xffc890, 0.32],
      ...FOOS.map(([x, z]) => [x, 0.012, z, 5, 4.4, 0xffd9a8, 0.32]), [AZ.x1 - 1.6, 0.012, 47.2, 5, 9, 0x9a5cff, 0.42], [-30.6, 0.012, 54, 12, 6, 0xff3da6, 0.26], [-18.6, 0.018, 26.3, 8, 4, 0x7a5cff, 0.45], [-24.6, 0.016, 26.4, 5, 5, 0x2fe6ff, 0.28]
    ]));

    // ---------- what moves ----------
    this.nets = HOOPS.map(x => { const n = add(net(), x, HOOP_Y - 0.01, RING_Z); n.hit = -9999; return n; });
    const ballMat = basic({ map: ballPicture() }), ballGeo = new THREE.SphereGeometry(BALL_R, 24, 16);
    this.balls = Array.from({ length: 10 }, () => { const m = add(new THREE.Mesh(ballGeo, ballMat)); m.visible = false; return m; });
    this.shades = this.balls.map(() => { const m = add(new THREE.Mesh(new THREE.CircleGeometry(0.13, 16).rotateX(-Math.PI / 2), this.shadeMat ??= basic({ color: 0, transparent: true, opacity: 0.35, depthWrite: false }))); m.visible = false; return m; });
    const dartMat = basic({ vertexColors: true }), dartGeo = [0xff3da6, 0x2fe6ff, 0x9dff4a, 0xffc23d].map(dartShape);
    this.stuck = DARTS.map(() => [0, 1, 2].map(k => { const m = add(new THREE.Mesh(dartGeo[k], dartMat)); m.visible = false; return m; }));
    this.dartGeo = dartGeo;
    this.pins = add(new THREE.InstancedMesh(bake(pinParts(0.62)), basic({ vertexColors: true }), 20)); this.pins.frustumCulled = false;
    const holes = [[0, 0.115, 0.05], [0.04, 0.118, 0.03], [0.015, 0.112, -0.03]];
    this.bowls = LANES.map((_, i) => { const m = add(new THREE.Mesh(bake([[sphere(BOWL_R), i ? 0x2f6fd0 : 0xd8263a], ...holes.map(([x, y, z]) => [new THREE.SphereGeometry(0.02, 8, 6).translate(x, y, z), 0x08080c])]), basic({ vertexColors: true }))); m.visible = false; return m; });
    this.arrow = add(new THREE.Mesh(new THREE.PlaneGeometry(0.34, 5).rotateX(-Math.PI / 2).translate(0, 0, 2.5), basic({ transparent: true, depthWrite: false, map: canvasTexture(64, 512, (g) => { for (let i = 0; i < 8; i++) { g.strokeStyle = `rgba(47,230,255,${1 - i * 0.11})`; g.lineWidth = 11; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(10, 30 + i * 62); g.lineTo(32, 54 + i * 62); g.lineTo(54, 30 + i * 62); g.stroke(); } }) })));
    this.dot = add(new THREE.Mesh(new THREE.RingGeometry(0.012, 0.02, 20).rotateY(-Math.PI / 2), basic({ color: 0xffffff, side: THREE.DoubleSide, depthTest: false, transparent: true }))); this.dot.renderOrder = 5;
    // table football: field, rods, men, ball
    const field = canvasTexture(840, 464, (g, W, H) => { for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? '#2c8f4c' : '#33a057'; g.fillRect(i * W / 10, 0, W / 10, H); } g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 5; g.strokeRect(8, 8, W - 16, H - 16); g.beginPath(); g.moveTo(W / 2, 8); g.lineTo(W / 2, H - 8); g.stroke(); g.beginPath(); g.arc(W / 2, H / 2, 74, 0, TAU); g.stroke(); for (const x of [8, W - 128]) g.strokeRect(x, H / 2 - 120, 120, 240); for (const [x, c] of [[0, '#ff5a5a'], [W - 12, '#5a9bff']]) { g.fillStyle = c; g.fillRect(x, H / 2 - FT.goal * 400, 12, FT.goal * 800); } });
    for (const [x, z] of FOOS) { add(flat(2 * FT.l, 2 * FT.w, field, x, FIELD_Y, z)); for (const k of [-1, 1]) add(new THREE.Mesh(new THREE.PlaneGeometry(FT.goal * 2, 0.12).rotateY(-k * Math.PI / 2), gutter), x + k * (FT.l - 0.003), FIELD_Y + 0.06, z); }
    const white = basic({ vertexColors: true });
    this.men = add(new THREE.InstancedMesh(bake([[cube(0.045, 0.055, 0.07).translate(0, 0.02, 0), 0xffffff], [sphere(0.021).translate(0, 0.066, 0), 0xffe0c0], [cube(0.03, 0.05, 0.055).translate(0, -0.03, 0), 0xd8dce8], [cube(0.05, 0.045, 0.06).translate(0.006, -0.077, 0), 0xffffff]]), white, FOOS.length * 22));
    this.rods = add(new THREE.InstancedMesh(bake([[cyl(0.0085, 0.0085, 2 * FT.w + 0.62, 10).rotateX(Math.PI / 2), 0xdfe4f2], [cyl(0.02, 0.02, 0.15, 12).rotateX(Math.PI / 2).translate(0, 0, FT.w + 0.32), 0x16171f], [cyl(0.017, 0.017, 0.03, 12).rotateX(Math.PI / 2).translate(0, 0, -FT.w + 0.02), 0x16171f]]), white, FOOS.length * RODS.length));
    this.men.frustumCulled = this.rods.frustumCulled = false;
    const tint = SIDE.map(c => new THREE.Color(c)); let n = 0; FOOS.forEach(() => RODS.forEach(r => r.men.forEach(() => this.men.setColorAt(n++, tint[r.side]))));
    this.marbles = FOOS.map(() => { const m = add(new THREE.Mesh(sphere(FT.ball), basic({ color: 0xffffff }))); m.visible = false; return m; });
    // what you hold
    this.hand = { ball: new THREE.Mesh(ballGeo, ballMat), dart: new THREE.Mesh(dartGeo[3], dartMat), bowl: new THREE.Mesh(this.bowls[0].geometry, this.bowls[0].material) };
    this.hand.dart.scale.setScalar(0.6);
    for (const m of Object.values(this.hand)) { add(m); m.visible = false; }

    root.updateMatrixWorld(true);
    const moving = new Set([...this.nets, ...this.balls, ...this.shades, ...this.stuck.flat(), ...this.bowls, this.arrow, this.dot, ...this.marbles, ...Object.values(this.hand)]);
    for (const o of root.children) if (!moving.has(o)) o.matrixAutoUpdate = false;
    LANES.forEach((_, i) => this.setPins(i)); this.tables.forEach((_, i) => this.setTable(i));
    this.bar = document.createElement('div'); this.bar.className = 'oh-power hidden'; this.bar.innerHTML = '<span></span><i><s></s><u></u></i>'; game.hud.root.append(this.bar);
    this.show(false);
  }

  get me() { return this.game.id; }
  who(id) { return this.game.player(id)?.name || '?'; }
  color(id) { return this.game.player(id)?.color || '#fff'; }
  left(g, i) { const s = this.s[g][i]; return s?.left ? Math.max(0, s.left - (performance.now() - (this.at[g + i] || 0))) : 0; }
  show(on) { if (this.shown === on) return; this.shown = on; this.root.visible = on; }
  hide() { this.show(false); this.charge = null; this.bar.classList.add('hidden'); }
  hear(what, x, z, v = 1) { const c = this.game.app.camera.position; if (this.shown) soundManager.playCasino(what, v / (1 + Math.hypot(c.x - x, c.z - z) / 6)); }

  // ---------- news from the room ----------
  receive(m) {
    const now = performance.now(), { g, i } = m;
    if (g === 'best') { this.s.best = m.s; return this.draw(['best']); }
    if (m.f) return this.foosNews(i, m.f);
    if (m.from) return this.launch(i, m.from, now);
    if (m.d) return this.flyDart(i, m.d, now, m.by);
    if (g === 'bowl' && m.up) { this.rolls[i] = { at: now, sim: rollBall(m.x, m.r, m.k, m.s, m.up), up: m.up, by: m.by, hit: false }; return this.hear('roll', LANES[i], FOUL_Z, 1.2); }
    const old = this.s[g][i], s = this.s[g][i] = m.s;
    this.at[g + i] = now;
    if (g === 'ball') { if (old && s.streak > 2 && s.streak > old.streak && s.by === this.me) this.game.hud.big(t('ON FIRE'), t('{0} in a row, +1 point', s.streak), 900); if (old?.by === this.me && !s.by) { this.game.hud.big(t('{0} points', s.last.score), (s.last.best ? `${t('New record')}  ·  ` : '') + t('{0} of {1} went in', old.made, old.tries), 3500); soundManager.playGameOver(); } }
    if (g === 'dart') {
      this.darts = this.darts.filter(d => d.i !== i || now - d.at < 230); this.layDarts(i);
      const mine = s.phase === 'play' && s.seats[s.turn].id === this.me;
      if (mine && !(old?.phase === 'play' && old.seats[old.turn]?.id === this.me)) this.call(t('Your turn'));
      if (s.bust && !old?.bust && s.seats[s.turn].id === this.me) this.game.hud.big(t('BUST!'), t('Too many points, back to {0}', s.from), 1600);
      if (s.phase === 'play' && s.darts.length === 3 && old?.darts.length < 3 && !s.bust) { const n = s.darts.reduce((a, d) => a + d.n * d.m, 0); if (n >= 100) this.game.hud.big(String(n), this.who(s.seats[s.turn].id), 1500); }
    }
    if (g === 'bowl') {
      if (!this.rolls[i] && s.up.join() !== this.up[i].up.join()) { this.up[i] = { up: s.up, at: now }; }
      if (this.rolls[i]) this.rolls[i].next = s.up;
      const id = (x) => x?.phase === 'play' && x.seats[x.turn]?.id, sum = (x) => x?.seats?.find(q => q.id === id(old))?.rolls || [];
      if (id(old)) { const a = sum(old), b = sum(s); if (b.length > a.length) { const n = b.at(-1), r = bowlCard(a), f = r.frames[r.at]?.r || [], strike = n === 10 && r.fresh, spare = !strike && n > 0 && n === r.left; if (strike || spare) { this.hear('big', LANES[i], 38); if (id(old) === this.me) this.game.hud.big(t(strike ? 'STRIKE!' : 'SPARE!'), '', 1600); } } }
      if (id(s) === this.me && (id(old) !== this.me || !old)) this.call(t('Your turn'));
    }
    if (g === 'foos') {
      const side = s.seats.indexOf(this.me), k = [0, 1].find(q => s.score[q] > (old?.score[q] || 0));
      if (k !== undefined) { this.hear('goal', ...FOOS[i]); this.tables[i].f.b = null; if (side >= 0) this.game.hud.big(s.phase === 'show' ? t(k === side ? 'You won' : 'You lost') : t('GOAL!'), `${s.score[side]} : ${s.score[1 - side]}`, s.phase === 'show' ? 3500 : 1100); }
      if (side >= 0 && old?.seats.indexOf(this.me) !== side) this.sitDown(i, side);
      if (side < 0 && this.seat?.i === i) this.seat = null;
    }
    if ((g === 'dart' || g === 'bowl') && s.phase === 'show' && old?.phase !== 'show') { this.game.hud.feed(t('{0} wins at {1}', this.who(s.win), t(g === 'dart' ? 'Darts' : 'Bowling'))); if (s.win === this.me) this.game.hud.big(t('You won'), '', 3000); }
    this.draw(g === 'foos' ? ['foos' + i + 'n', 'foos' + i + 's'] : [g + i]);
  }
  call(text) { this.game.hud.big('', text, 1500); soundManager.playCasino('chip', 0.8); }

  // ---------- screens ----------
  press(a) { soundManager.playUIClick(); this.game.send({ t: 'arc', ...a }); }
  draw(names = Object.keys(this.b), ahead = false) {
    for (const n of names) { if (!this.shown && !ahead) { this.stale.add(n); continue; } this.painted[n] = performance.now(); const [, fn, i] = n.match(/^([a-z]+?)(\d?)[ns]?$/); this.b[n].show(this['draw_' + fn](+i, n)); }
  }
  draw_ball(i) {
    const s = this.s.ball[i]; if (!s) return null;
    const left = Math.ceil(this.left('ball', i) / 1000), on = s.by > 0;
    return { accent: i ? PINK : CYAN, items: [
      { text: t('BASKETBALL'), x: 0.25, y: 0.33, w: 2.4, size: 0.27, color: i ? PINK : CYAN, weight: 700 }, { text: on ? this.who(s.by) : s.last ? `${s.last.name}: ${s.last.score}` : '', x: 2.5, y: 0.33, w: 1.85, size: 0.25, align: 'right', color: on ? this.color(s.by) : MUTE },
      ...(on ? [{ text: String(s.score), x: 0.3, y: 1.05, w: 1.7, size: 1, weight: 700 }, { text: String(left), x: 2.6, y: 1.05, w: 1.7, size: 1, weight: 700, align: 'right', color: left <= 10 ? RED : SUN }, { text: s.streak > 2 ? t('{0} in a row, +1 point', s.streak) : t('{0} of {1} went in', s.made, s.tries), x: 0.3, y: 1.65, w: 4, size: 0.22, color: s.streak > 2 ? SUN : MUTE, align: 'center' }]
        : [{ text: t('Throw a ball to start'), x: 0.25, y: 0.95, w: 4.1, size: 0.4, align: 'center' }, { text: t('45 seconds. Behind the line a basket counts 3.'), x: 0.25, y: 1.45, w: 4.1, size: 0.2, align: 'center', color: MUTE }])
    ] };
  }
  // Buttons under a game with seats
  seats(g, i, s, x, y, w, h) {
    const inside = s.seats.some(q => q.id === this.me), b = (title, a, k, n, fill) => ({ x: x + k * (w + 0.08) / n, y, w: (w + 0.08) / n - 0.08, h, title: t(title), center: true, fill, ink: '#fff', action: { g, i, a } });
    if (s.phase === 'play') return inside ? [b('LEAVE', 'leave', 2, 3, '#5a4650')] : [];
    if (s.phase === 'join') return inside ? [b('START', 'start', 0, 2, GO), b('LEAVE', 'leave', 1, 2, '#5a4650')] : s.seats.length < 4 ? [b('JOIN', 'join', 0, 1, GO)] : [];
    return [b('PLAY', 'join', 0, 1, GO)];
  }
  draw_dart(i) {
    const s = this.s.dart[i]; if (!s) return null;
    const c = [CYAN, PINK, LIME][i], play = s.phase === 'play', now = s.seats[s.turn];
    const text = play ? (s.bust ? t('BUST!') : `${s.darts.map(dartName).join('  ')}${s.darts.length ? '   ' : ''}${'•'.repeat(3 - s.darts.length)}`) : s.phase === 'show' ? t('{0} wins', this.who(s.win)) : s.darts.length ? s.darts.map(dartName).join('  ') : t('First to exactly 0 wins');
    return { accent: c, items: [
      { text: `${t('DARTS')}  301`, x: 0.15, y: 0.2, w: 1.3, size: 0.17, color: c, weight: 700 }, { text, x: 1.2, y: 0.2, w: 1.27, size: 0.16, align: 'right', color: s.bust ? RED : '#fff' },
      ...(s.seats.length ? s.seats.flatMap((q, k) => { const y = 0.36 + k * 0.29, on = play && k === s.turn; return [{ art: (g) => { g.fillStyle = on ? c + '33' : 'rgba(255,255,255,.05)'; g.beginPath(); g.roundRect(0.12, y, 2.36, 0.26, 0.05); g.fill(); label(g, this.who(q.id), 0.2, y + 0.135, 0.16, this.color(q.id), 'left', 600, 1.4); label(g, String(q.left), 2.38, y + 0.14, 0.21, on ? '#fff' : MUTE, 'right', 700); }, key: [q, on, this.who(q.id)] }]; })
        : [{ text: t('Three darts each turn. 301 counts down.'), x: 0.15, y: 0.72, w: 2.3, size: 0.13, align: 'center', color: MUTE }, { text: t('Without a game you can just practise.'), x: 0.15, y: 0.95, w: 2.3, size: 0.13, align: 'center', color: MUTE }]),
      ...(play && now ? [{ text: t('{0} s', Math.ceil(this.left('dart', i) / 1000)), x: 0.15, y: 1.67, w: 0.8, size: 0.14, color: MUTE }] : []), ...this.seats('dart', i, s, 0.15, 1.53, 2.3, 0.26)
    ] };
  }
  draw_bowl(i) {
    const s = this.s.bowl[i]; if (!s) return null;
    const c = i ? PINK : CYAN, play = s.phase === 'play', X = 0.72, W = 0.16;
    return { accent: c, items: [
      { text: t('LANE {0}', i + 1), x: 0.1, y: 0.15, w: 0.9, size: 0.15, color: c, weight: 700 }, { text: play ? `${t("{0}'s turn", this.who(s.seats[s.turn].id))}  ·  ${Math.ceil(this.left('bowl', i) / 1000)}` : s.phase === 'show' ? t('{0} wins', this.who(s.win)) : t('Up to 4 players, ten frames'), x: 1, y: 0.15, w: 1.66, size: 0.13, align: 'right' },
      { key: [s.seats, s.turn, s.phase, s.seats.map(q => this.who(q.id))], art: (g) => {
        for (let f = 0; f < 10; f++) label(g, String(f + 1), X + (f + 0.5) * W, 0.31, 0.085, MUTE);
        s.seats.forEach((q, k) => {
          const y = 0.37 + k * 0.29, card = bowlCard(q.rolls), on = play && k === s.turn; if (on) { g.fillStyle = c + '30'; g.beginPath(); g.roundRect(0.05, y, 2.66, 0.27, 0.03); g.fill(); }
          label(g, this.who(q.id), 0.1, y + 0.14, 0.125, this.color(q.id), 'left', 600, 0.58);
          card.frames.forEach((f, n) => {
            const x = X + n * W; g.strokeStyle = on && n === card.at ? '#fff' : 'rgba(255,255,255,.2)'; g.lineWidth = 0.007; g.strokeRect(x, y + 0.01, W, 0.25);
            const r = f.r, mark = r.map((v, m) => (v === 10 && (m === 0 || r[m - 1] === 10 || m === 2) ? 'X' : m && v + r[m - 1] === 10 && !(m === 2 && r[0] + r[1] === 10) && r[m - 1] !== 10 ? '/' : v ? String(v) : '-'));
            label(g, mark.join(' '), x + W / 2, y + 0.075, 0.09, mark.includes('X') || mark.includes('/') ? SUN : '#fff', 'center', 700, W - 0.02); if (f.sum !== null) label(g, String(f.sum), x + W / 2, y + 0.19, 0.095, '#dfe4ff', 'center', 600, W - 0.02);
          });
          label(g, String(card.total), 2.68, y + 0.14, 0.17, '#fff', 'right', 700);
        });
        if (!s.seats.length) { label(g, t('Press PLAY for a game with scores.'), 1.38, 0.66, 0.15, '#fff'); label(g, t('Without a game you can just practise.'), 1.38, 0.95, 0.13, MUTE); }
      } }, ...this.seats('bowl', i, s, 0.1, 1.55, 2.56, 0.22)
    ] };
  }
  draw_foos(i, name) {
    const s = this.s.foos[i]; if (!s) return null;
    const view = name.endsWith('s') ? [0, 1] : [1, 0], who = (k) => (s.seats[k] ? this.who(s.seats[k]) : s.phase === 'idle' ? t(k ? 'Blue' : 'Red') : 'Bot'), sitting = s.seats.includes(this.me);
    return { accent: SUN, items: [
      { text: t('TABLE FOOTBALL'), x: 0.1, y: 0.15, w: 2.4, size: 0.15, align: 'center', color: SUN, weight: 700 },
      ...view.flatMap((k, n) => { const x = n ? 1.75 : 0.1; return [{ text: who(k), x, y: 0.42, w: 0.75, size: 0.17, align: 'center', color: SIDE[k] }, s.seats[k] || sitting ? { text: '', x, y: 0.8, w: 0.1, size: 0.1 } : { x, y: 0.66, w: 0.75, h: 0.32, title: t('PLAY'), center: true, fill: k ? '#2f5fc0' : '#b8332c', ink: '#fff', action: { g: 'foos', i, a: 'sit', k } }]; }),
      { text: `${s.score[view[0]]} : ${s.score[view[1]]}`, x: 0.85, y: 0.62, w: 0.9, size: 0.42, align: 'center', weight: 700 }, { text: t('First to {0}', FOOS_WIN), x: 0.85, y: 0.96, w: 0.9, size: 0.11, align: 'center', color: MUTE }
    ] };
  }
  draw_best() {
    const b = this.s.best, wins = Object.entries(b.foos || {}).sort((p, q) => q[1] - p[1])[0], row = (name, v, who, y) => [{ text: name, x: 0.4, y, w: 3.4, size: 0.42 }, { text: v, x: 3.9, y, w: 2.2, size: 0.42, color: SUN, weight: 700 }, { text: who || t('No record yet'), x: 6.1, y, w: 2.55, size: 0.36, align: 'right', color: who ? '#fff' : MUTE }];
    return { accent: PINK, items: [{ text: t('RECORDS OF THE GAME ROOM'), x: 0.4, y: 0.55, w: 8.2, size: 0.5, color: PINK, weight: 700 },
      ...row(t('Basketball'), b.ball ? t('{0} points', b.ball.n) : '', b.ball?.name, 1.35), ...row(t('Bowling'), b.bowl ? t('{0} points', b.bowl.n) : '', b.bowl?.name, 2.05), ...row(`${t('Darts')} 301`, b.dart ? t('{0} darts', b.dart.n) : '', b.dart?.name, 2.75), ...row(t('Table football'), wins ? t('{0} wins ', wins[1]) : '', wins?.[0], 3.45),
      { text: t('Coins: basket {0} each point, bowling {1} each point, darts {2} and football {3} for a win', ARC_PAY.ball, ARC_PAY.bowl, ARC_PAY.dart, ARC_PAY.foos), x: 0.4, y: 4.05, w: 8.2, size: 0.22, color: MUTE, align: 'center' }] };
  }

  // ---------- where am I and what do I hold ----------
  station() {
    if (this.seat || this.game.follow || this.game.zone !== 'arcade') return null;
    const { x, z } = this.game.body, yaw = this.game.app.cameraYaw, dx = -Math.sin(yaw), dz = -Math.cos(yaw);
    if (dz < -0.35 && x > COURT.x0 && x < COURT.x1 && z < COURT.z1 + 1.5 && z > RING_Z) { const off = (h) => Math.abs(Math.atan2(Math.sin(yaw - Math.atan2(x - HOOPS[h], z - RING_Z)), Math.cos(yaw - Math.atan2(x - HOOPS[h], z - RING_Z)))); const i = off(0) < off(1) ? 0 : 1; return off(i) < 0.6 ? { g: 'ball', i } : null; }
    if (dx > 0.5 && x > AZ.x1 - 4.6) { const i = DARTS.findIndex(d => Math.abs(d - z) < 1.5); return i < 0 ? null : { g: 'dart', i }; }
    if (dz > 0.5 && x < APPROACH.x1 && z > APPROACH.z0 && z < FOUL_Z) { const i = Math.abs(x - LANES[0]) < Math.abs(x - LANES[1]) ? 0 : 1; return Math.abs(x - LANES[i]) < 1.45 ? { g: 'bowl', i } : null; }
    return null;
  }
  // Is it my turn here? A text says why not
  may({ g, i }) {
    const s = this.s[g][i]; if (!s) return '…';
    if (g === 'ball') return '';
    if (s.phase === 'play' && s.seats[s.turn].id !== this.me) return s.seats.some(q => q.id === this.me) ? t("{0}'s turn", this.who(s.seats[s.turn].id)) : t('{0} is playing', this.who(s.seats[s.turn].id));
    if (s.phase === 'show' || (g === 'bowl' && this.rolls[i]) || (s.bust || (s.phase === 'play' && s.darts?.length >= 3))) return ' ';
    return '';
  }
  // Holding the button starts it, letting go throws
  down() {
    const now = performance.now();
    if (this.seat) { this.kicks++; const f = this.tables[this.seat.i].f; if (f.k[this.seat.side] <= 0.02) f.k[this.seat.side] = KICK; this.sent = 0; soundManager.playCasino('knock', 0.4); return; }
    const w = this.station();
    if (!w || now < (this.again || 0)) return;
    const no = this.may(w);
    if (no) { if (no.trim()) this.game.hud.big('', no, 900); return; }
    this.charge = { ...w, at: now, spin: 0 };
  }
  // 0…1 and back for as long as the button is down
  power(now) { const c = this.charge, s = (now - c.at) / 1000; return c.g === 'dart' ? Math.max(0.12, Math.abs(1 - s * 0.85)) : wave(s / (c.g === 'ball' ? 1.35 : 1.15)); }
  need(i) { const c = this.game.app.camera.position; return ballNeed(i, [c.x, c.y, c.z], this.game.app.cameraYaw, this.game.app.cameraPitch); }
  dartAim(now) { // the hand is never quite still
    const c = this.game.app.camera, k = this.charge ? Math.min(1, this.power(now)) : 1, d = c.getWorldDirection(_d), s = now / 1000, far = (DART_X - 0.03 - c.position.x) / Math.max(0.2, d.x), r = 0.085 * k;
    return [c.position.z + d.z * far + Math.sin(s * 2.3) * r + Math.sin(s * 5.1) * r * 0.3, c.position.y + d.y * far + Math.cos(s * 1.9) * r + Math.sin(s * 4.3) * r * 0.3];
  }
  bowlAim(now) { const yaw = this.game.app.cameraYaw, a = Math.atan2(-Math.sin(yaw), -Math.cos(yaw)), sway = this.charge ? Math.sin((now - this.charge.at) / 1000 * 3.1) * 0.016 : 0; return clamp(a + sway, -MAX_ANGLE, MAX_ANGLE); }
  letGo() {
    const c = this.charge, now = performance.now(), app = this.game.app; this.charge = null;
    if (!c || app.isPaused) return;
    const w = this.station(); if (!w || w.g !== c.g || w.i !== c.i || this.may(w)) return;
    this.charge = c; const k = this.power(now), cam = app.camera.position;
    if (c.g === 'ball') {
      const need = this.need(c.i), p = Math.abs(k - need) < 0.045 ? need + (k - need) * 0.12 : k, m = { x: cam.x, y: cam.y, z: cam.z, yaw: app.cameraYaw, pitch: app.cameraPitch, k: p };
      this.game.send({ t: 'arc', g: 'ball', i: c.i, ...m }); this.launch(c.i, ballStart([m.x, m.y, m.z], m.yaw, m.pitch, m.k), now); this.again = now + 480;
    } else if (c.g === 'dart') {
      const [z, y] = this.dartAim(now), u = z - DARTS[c.i], v = y - DART_Y; if (Math.abs(u) > 2.9 || Math.abs(v) > 2.9) { this.charge = null; return; }
      this.game.send({ t: 'arc', g: 'dart', i: c.i, a: 'throw', u, v }); this.flyDart(c.i, { u, v, ...dartScore(u, v) }, now, this.me); this.again = now + 560;
    } else { this.game.send({ t: 'arc', g: 'bowl', i: c.i, a: 'throw', x: clamp(this.game.body.x - LANES[c.i], -0.55, 0.55), r: this.bowlAim(now), k, s: c.spin }); this.again = now + 700; }
    this.charge = null;
  }

  // ---------- things in the air ----------
  launch(i, from, now) {
    const f = { i, at: now, ...flyBall(i, from), k: 0 }; this.flying.push(f);
    if (this.flying.length > this.balls.length) this.flying.shift();
    this.hear('whoosh', from[0], from[2], 0.6);
  }
  flyDart(i, d, now, by) {
    const r = by === this.me ? this.game.app.camera.position : this.game.remotes.get(by)?.rig.last;
    this.darts.push({ i, ...d, at: now, from: r ? [r.x + 0.2, by === this.me ? r.y - 0.1 : r.y + 1.5, r.z + 0.15] : [AZ.x1 - 2.8, 1.6, DARTS[i]] });
  }
  layDarts(i, now = performance.now()) {
    const list = [...(this.s.dart[i]?.darts || [])], mine = this.darts.filter(d => d.i === i);
    if (mine.length && list.length >= 3 && this.s.dart[i].phase !== 'play') list.length = 0;
    const all = [...list.map(d => [d, 1]), ...mine.map(d => [d, (now - d.at) / 230])].slice(-3);
    this.stuck[i].forEach((m, k) => {
      const [d, f] = all[k] || []; m.visible = !!d; if (!d) return;
      const x = DART_X - 0.035, y = DART_Y + d.v, z = DARTS[i] + d.u, g = Math.min(1, f);
      if (d.from) m.position.set(d.from[0] + (x - d.from[0]) * g, d.from[1] + (y - d.from[1]) * g + Math.sin(g * Math.PI) * 0.12, d.from[2] + (z - d.from[2]) * g); else m.position.set(x, y, z);
      m.rotation.set(0, -Math.PI / 2, 0); m.rotation.order = 'YXZ'; m.rotation.x = 0.1 + d.v * 0.25; m.rotation.z = d.u * 9;
      if (f >= 1 && d.at && !d.heard) { d.heard = true; this.hear('dart', x, z); }
    });
  }
  setPins(i, now = 0) {
    const r = this.rolls[i], f = r && r.sim.frames[Math.min(r.sim.frames.length - 1, Math.floor((now - r.at) * 0.06))], back = this.up[i], drop = r ? 0 : 0.75 * (1 - ease((now - back.at) / 500));
    PIN_SPOTS.forEach(([x, z], k) => {
      const on = r ? r.up[k] : back.up[k]; let y = 0.012 + drop, tilt = 0, way = 0;
      if (f) { const p = 2 + k * 3; if (f[p + 2] >= 0) { const s = (now - r.at) / 1000 - f[p + 2]; tilt = Math.min(1.5, s * s * 14 + s * 3); way = Math.atan2(f[p] - x, f[p + 1] - z); y += Math.sin(tilt) * 0.06; } x = f[p]; z = f[p + 1]; }
      _q.setFromEuler(_e.set(tilt, way, 0, 'YXZ')); this.pins.setMatrixAt(i * 10 + k, _m.compose(_v.set(LANES[i] + x, y, z), _q, on ? _s : _none));
    });
    this.pins.instanceMatrix.needsUpdate = true;
  }

  // ---------- table football ----------
  sitDown(i, side) { this.seat = { i, side, s: 0 }; this.kicks = 0; this.charge = null; this.game.keys.clear(); this.game.app.weaponController.stopShooting(); const [x, z] = FOOS[i]; this.game.teleport(x, 0, z + (side ? -1.2 : 1.2), side ? Math.PI : 0, -0.88); this.game.hud.big('', t('Mouse up and down slides your men, click kicks'), 3500); this.game.hud.refresh(); }
  standUp() { if (!this.seat) return; const { i, side } = this.seat; this.seat = null; this.game.send({ t: 'arc', g: 'foos', i, a: 'leave' }); this.game.teleport(FOOS[i][0], 0, FOOS[i][1] + (side ? -1.3 : 1.3), side ? Math.PI : 0, 0); this.game.hud.refresh(); }
  // The mouse moves the rods instead of the view, the camera hangs over the table
  look(now, act) {
    const app = this.game.app, { i, side } = this.seat, [x, z] = FOOS[i], k = this.game.keys;
    this.seat.s = clamp(this.seat.s + (act ? (app.cameraPitch + 0.88) * 3.2 + (k.has('KeyW') - k.has('KeyS')) * 0.035 : 0), -1, 1);
    app.cameraPitch = -0.88; app.cameraYaw = side ? Math.PI : 0; app.camera.position.set(x, 2, z + (side ? -0.84 : 0.84));
    const f = this.tables[i].f; f.to[side] = this.seat.s * (side ? 1 : -1); // up on the mouse is away from me
    if (now - this.sent > 33 && (this.seat.last !== f.to[side] || now - this.sent > 120)) { this.sent = now; this.seat.last = f.to[side]; this.game.send({ t: 'arc', g: 'foos', i, a: 'rod', r: Math.round(f.to[side] * 1000) / 1000, n: this.kicks }, true); }
  }
  foosNews(i, s) {
    const o = this.tables[i], f = o.f, mine = this.seat?.i === i ? this.seat.side : -1, old = f.b;
    for (const k of [0, 1]) if (k !== mine) { f.r[k] = s.r[k]; f.to[k] = s.to[k]; if (s.k[k] > f.k[k] + 0.05) f.k[k] = s.k[k]; }
    if (s.b) { // where the ball is by now: the news is half a round trip old
      const g = { b: [...s.b], r: [...f.r], to: [...f.to], k: [...f.k], still: 0 }; for (let n = Math.min(30, Math.round(this.game.ping / 2 / 5)); n > 0; n--) if (foosStep(g, 0.005) >= 0) break;
      f.b = g.b;
      if (old) { const u = old[0] + o.off[0] - f.b[0], v = old[1] + o.off[1] - f.b[1]; o.off = Math.hypot(u, v) > 0.3 ? [0, 0] : [u, v]; if (Math.hypot(old[2] - f.b[2], old[3] - f.b[3]) > 1.6) this.hear('knock', ...FOOS[i], 0.6); } else o.off = [0, 0];
    } else f.b = null;
    o.at = performance.now();
  }
  setTable(i) {
    const { f, off } = this.tables[i], [x, z] = FOOS[i], n0 = i * 22, r0 = i * RODS.length; let n = 0;
    RODS.forEach((rod, k) => {
      const v = z + f.r[rod.side] * rod.slide, way = rod.side ? -1 : 1, kick = f.k[rod.side] / KICK, a = kick > 0 ? Math.sin((1 - kick) * Math.PI) * 1.15 - (kick > 0.85 ? (kick - 0.85) * 4 : 0) : 0;
      _q.setFromEuler(_e.set(0, rod.side ? Math.PI : 0, a, 'YXZ')); this.rods.setMatrixAt(r0 + k, _m.compose(_v.set(x + rod.u, ROD_Y, v), _q, _s));
      for (const man of rod.men) this.men.setMatrixAt(n0 + n++, _m.compose(_v.set(x + rod.u, ROD_Y, v + man), _q, _s));
    });
    this.men.instanceMatrix.needsUpdate = this.rods.instanceMatrix.needsUpdate = true;
    const b = this.marbles[i]; b.visible = !!f.b; if (f.b) b.position.set(x + f.b[0] + off[0], FIELD_Y + FT.ball, z + f.b[1] + off[1]);
  }

  // ---------- every frame ----------
  get busy() { return !!this.seat || this.charge?.g === 'bowl'; } // the keys do something else now
  warmUp(now) { // bit by bit while you are in the hall
    if (now - (this.warmAt || 0) < 60) return;
    this.warmAt = now; const r = this.game.app.renderer;
    if (!this.warm) { this.warm = new Set(); this.root.traverse(o => { if (o.material?.map && !this.boards.some(b => b.tex === o.material.map)) this.warm.add(o.material.map); }); }
    const [map] = this.warm, [n] = this.stale;
    if (map) { this.warm.delete(map); r.initTexture(map); } else if (n && this.s.foos.length && !this.warmed) { this.stale.delete(n); this.draw([n], true); r.initTexture(this.b[n].tex); this.warmed = !this.stale.size; }
  }
  update(now, delta, camera) {
    if (!this.shown) { this.warmUp(now); if (this.charge) this.charge = null; return; }
    if (this.stale.size) { const [n] = this.stale; this.stale.delete(n); this.draw([n]); }
    for (const g of ['ball', 'dart', 'bowl']) this.s[g].forEach((s, i) => { if (s?.left && now - (this.painted[g + i] || 0) > 250) this.draw([g + i]); });
    this.screens.offset.y = Math.floor(now / 420) % 2 ? -0.5 : 0;
    // basketballs
    this.flying = this.flying.filter(f => now - f.at < f.path.length / 0.12 + 200);
    this.balls.forEach((m, k) => {
      const f = this.flying[k]; m.visible = this.shades[k].visible = !!f; if (!f) return;
      const at = (now - f.at) * 0.12, n = Math.min(f.path.length - 1, Math.floor(at)), a = f.path[n], b = f.path[Math.min(f.path.length - 1, n + 1)], q = at - n; m.position.set(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q);
      m.rotation.x = -at * 0.07; m.rotation.y = f.at % 6; this.shades[k].position.set(m.position.x, 0.02, m.position.z);
      while (f.k < f.rim.length && (now - f.at) / 1000 >= f.rim[f.k][0]) this.hear(f.rim[f.k++][1] === 'floor' ? 'bounce' : 'rim', m.position.x, m.position.z);
      if (f.hit && !f.done && (now - f.at) / 1000 >= f.hit) { f.done = true; this.nets[f.i].hit = now; this.hear('net', HOOPS[f.i], RING_Z, 1.4); }
    });
    for (const n of this.nets) { const s = (now - n.hit) / 1000, w = s < 0.7 ? Math.exp(-s * 5) * Math.sin(s * 26) : 0; n.scale.set(1 + w * 0.25, 1 - w * 0.35, 1 + w * 0.25); }
    // darts
    if (this.darts.length) { const had = this.darts.length; DARTS.forEach((_, i) => { if (this.darts.some(d => d.i === i)) this.layDarts(i, now); }); this.darts = this.darts.filter(d => now - d.at < 2500); if (had !== this.darts.length) DARTS.forEach((_, i) => this.layDarts(i, now)); }
    // bowling
    this.rolls.forEach((r, i) => {
      const m = this.bowls[i];
      if (r) {
        const n = (now - r.at) * 0.06, F = r.sim.frames, f = F[Math.min(F.length - 1, Math.floor(n))]; m.visible = f[1] < PINS_Z + 1.85; m.position.set(LANES[i] + f[0], BOWL_R + 0.012 - (Math.abs(f[0]) > LANE_W / 2 + 0.05 ? 0.05 : 0), f[1]); m.rotation.x = (f[1] - FOUL_Z) / BOWL_R;
        if (r.sim.first && !r.hit && (now - r.at) / 1000 >= r.sim.first) { r.hit = true; this.hear('pins', LANES[i], PINS_Z - 6, 0.8 + r.sim.down.filter(Boolean).length * 0.08); }
        if (n > F.length + 45) { this.rolls[i] = null; this.up[i] = { up: r.next || Array(10).fill(true), at: now }; m.visible = false; }
        this.setPins(i, now);
      } else if (now - this.up[i].at < 700) this.setPins(i, now);
    });
    // football tables run on between two messages
    this.tables.forEach((o, i) => {
      const alive = now - (o.at || -9999) < 400 || this.seat?.i === i; if (!alive && o.still) return;
      o.still = !alive; o.acc = Math.min(0.1, o.acc + delta); while (o.acc >= 0.005) { o.acc -= 0.005; if (foosStep(o.f, 0.005) >= 0 && o.f.b) o.f.b[2] = o.f.b[3] = 0; }
      const k = Math.exp(-delta * 14); o.off[0] *= k; o.off[1] *= k; this.setTable(i);
    });
    this.hold(now, delta, camera);
  }

  // The camera runs after my own bowling ball, so the pins can be seen
  chase(camera) {
    const i = this.rolls.findIndex(r => r?.by === this.me); if (i < 0 || this.game.zone !== 'arcade' || this.game.follow) return;
    const r = this.rolls[i], at = Math.min(r.sim.frames.length - 1, Math.floor((performance.now() - r.at) * 0.06)), k = ease(at / 45), z = clamp(r.sim.frames[at][1] - 2.2, FOUL_Z - 1.4, PINS_Z - 1.7);
    if (at < 6) return;
    camera.position.lerp(_v.set(LANES[i], 1.25, z), k); camera.quaternion.slerp(_q.setFromEuler(_e.set(-0.42, Math.PI, 0, 'YXZ')), k);
  }

  hold(now, delta, camera) {
    const w = this.station(), can = w && !this.may(w), c = this.charge, ready = can && now > (this.again || 0);
    if (c && (!w || w.g !== c.g || w.i !== c.i)) this.charge = null;
    for (const g in this.hand) {
      const m = this.hand[g]; m.visible = !!ready && w.g === g; if (!m.visible) continue;
      const pull = this.charge ? (g === 'dart' ? 1 - this.power(now) : this.power(now)) : 0, [x, y, z] = { ball: [0.2, -0.27 + pull * 0.1, -0.5 + pull * 0.1], dart: [0.13, -0.1, -0.34 + pull * 0.09], bowl: [0.26, -0.36 - pull * 0.06, -0.55 + pull * 0.2] }[g];
      m.position.set(x, y, z).applyQuaternion(camera.quaternion).add(camera.position); m.quaternion.copy(camera.quaternion);
    }
    const aim = ready && w.g === 'bowl'; this.arrow.visible = aim; if (aim) { this.arrow.position.set(LANES[w.i] + clamp(this.game.body.x - LANES[w.i], -0.55, 0.55), 0.02, FOUL_Z + 0.2); this.arrow.rotation.y = this.bowlAim(now); }
    this.dot.visible = !!ready && w.g === 'dart'; if (this.dot.visible) { const [z, y] = this.dartAim(now); this.dot.position.set(DART_X - 0.045, y, z); }
    if (this.charge?.g === 'bowl') { const k = this.game.keys, want = (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) - (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0); this.charge.spin += clamp(want - this.charge.spin, -delta * 3, delta * 3); }
    // power bar
    const b = this.bar, on = !!w && !this.seat; b.classList.toggle('hidden', !on); if (!on) return;
    const why = this.may(w), text = why.trim() || (why ? '' : t(w.g === 'ball' ? 'Hold the left button, let go in the green part' : w.g === 'dart' ? 'Hold the left button to steady your hand, let go to throw' : 'Hold and let go to roll. Hold A or D as well for spin')), p = this.charge ? this.power(now) : 0, [span, i] = b.children, [zone, fill] = i.children;
    if (span.textContent !== text) span.textContent = text;
    i.style.visibility = why ? 'hidden' : ''; fill.style.transform = `scaleX(${w.g === 'dart' ? (this.charge ? 1 - p : 0) : p})`;
    const need = w.g === 'ball' ? this.need(w.i) : -1; zone.style.display = need >= 0 && need <= 1.04 ? '' : 'none'; if (need >= 0) zone.style.left = `${clamp(need - 0.045, 0, 0.91) * 100}%`;
    zone.style.width = '9%';
  }

  // One line for the top of the screen
  status() {
    if (this.seat) { const s = this.s.foos[this.seat.i], me = this.seat.side; return `${t('You')} ${s.score[me]} : ${s.score[1 - me]} ${s.seats[1 - me] ? this.who(s.seats[1 - me]) : 'Bot'}`; }
    const w = this.station(), s = w && this.s[w.g][w.i];
    if (w?.g === 'ball' && s?.by) return `${this.who(s.by)}: ${t('{0} points', s.score)}  ·  ${t('{0} s', Math.ceil(this.left('ball', w.i) / 1000))}`;
    if (w?.g === 'dart' && s?.phase === 'play') return s.seats.map(q => `${this.who(q.id)} ${q.left}`).join('   ');
    if (w?.g === 'bowl' && s?.phase === 'play') return s.seats.map(q => `${this.who(q.id)} ${bowlCard(q.rolls).total}`).join('   ');
    return t('Basketball, bowling, darts and table football');
  }
  dispose() { this.root.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); }); this.bar.remove(); }
}
const _none = new THREE.Vector3(1e-4, 1e-4, 1e-4);
