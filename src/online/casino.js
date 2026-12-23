// The casino as you see it: screens you press, tables, wheels, cards, and what moves on them.
// Nothing is decided here. The room sends results, this file only shows them.
import * as THREE from 'three';
import {
  ROUNDS, CHIPS, REDS, POCKETS, FIELDS, HORSES, horseAt, DICE_PAY, SYMBOLS, STRIP, SLOT_PAYS, SLOT_MS, SLOT_Z, PLINKO, PLINKO_STEP, MINES, minesPay, crashAt,
  rank, suit, handValue, isNatural, baccValue, bjBest, POKER, pokerHand, BACK_PCT, AUTO_OUT, ITEMS, itemsOf, SLOTS, RARITY, CASES, CASE_MS, HELP, PAY, CZ, TABLES, PILLARS, LOOK, GATE
} from '../../shared/casino.mjs';
import { Board, FONT } from './boards.js';
import { Rig, BODY_MAT, bake, pools, canvasTexture } from './world.js';
import { Pet, petShape } from './pets.js';
import { WeaponMeshBuilder } from '../weapons/WeaponMeshBuilder.js';
import { WEAPON_DEFINITIONS } from '../weapons/WeaponDefinitions.js';
import { photoStudio } from '../weapons/weaponImages.js';
import { dressGun } from '../weapons/skins.js';
import { wallet, coins } from '../core/wallet.js';
import { keyed } from '../core/keys.js';
import { soundManager } from '../audio/SoundEngine.js';
import { t } from '../core/i18n.js';

const GOLD = '#f0c24a', GREEN = '#3ecf7a', REDC = '#e0483f', MUTE = '#a99aa0', GO = '#2f9e58', PI2 = Math.PI * 2;
const ease = (k) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
const short = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${+(n / 1e3).toFixed(1)}K` : String(n));
const sum = (o) => Object.values(o || {}).reduce((s, n) => s + n, 0);
const bareKnife = () => { const k = WeaponMeshBuilder.createKnife('karambit'), { arm } = k.userData.knife; arm.rotation.set(0, 0, 0); arm.children.pop(); k.userData.knife.swoosh.removeFromParent(); return k; }; // no hand
const basic = (o) => new THREE.MeshBasicMaterial(o);

// ---------- cards ----------
const CW = 90, CH = 126;
let deck = null; // one picture with all cards, for the screens and for the tables
const cardPicture = () => deck ??= (() => {
  const cv = document.createElement('canvas'); cv.width = CW * 13; cv.height = CH * 5;
  const g = cv.getContext('2d');
  for (let c = 0; c <= 52; c++) {
    const x = (c % 13) * CW, y = Math.floor(c / 13) * CH;
    g.beginPath(); g.roundRect(x + 1.5, y + 1.5, CW - 3, CH - 3, 9); g.fillStyle = c === 52 ? '#8f1d2c' : '#fbfaf5'; g.fill();
    if (c === 52) { g.strokeStyle = '#f0c24a'; g.lineWidth = 3; g.beginPath(); g.roundRect(x + 8, y + 8, CW - 16, CH - 16, 6); g.stroke(); for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(x + CW / 2, y + 22 + k * 8); g.lineTo(x + CW - 20 - k * 4, y + CH / 2); g.lineTo(x + CW / 2, y + CH - 22 - k * 8); g.lineTo(x + 20 + k * 4, y + CH / 2); g.closePath(); g.stroke(); } continue; }
    const r = rank(c), s = '♠♥♦♣'[suit(c)], name = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][r];
    g.fillStyle = suit(c) === 1 || suit(c) === 2 ? '#cf2233' : '#17181c'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const flip of [0, 1]) { g.save(); g.translate(x + CW / 2, y + CH / 2); if (flip) g.rotate(Math.PI); g.font = `700 26px ${FONT}`; g.fillText(name, -CW / 2 + 18, -CH / 2 + 20); g.font = `20px ${FONT}`; g.fillText(s, -CW / 2 + 18, -CH / 2 + 42); g.restore(); }
    g.font = `${r > 9 ? '700 50' : '56'}px ${FONT}`; g.fillText(r > 9 ? name : s, x + CW / 2, y + CH / 2 + 3);
  }
  return cv;
})();
const drawCard = (g, c, x, y, w) => { const i = c < 0 ? 52 : c; g.drawImage(cardPicture(), (i % 13) * CW, Math.floor(i / 13) * CH, CW, CH, x, y, w, w * CH / CW); };
const drawCards = (g, list, x, y, w, room = 99) => { const step = Math.min(w * 1.06, (room - w) / Math.max(1, list.length - 1)); list.forEach((c, i) => drawCard(g, c, x + i * step, y, w)); };
const label = (g, text, x, y, size, color = '#fff', align = 'center', weight = 600) => { g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(text, x, y); };

// ---------- pictures for wheels, felt and carpet ----------
const wheelPicture = (n, color, text, inner) => canvasTexture(1024, 1024, (g) => {
  g.translate(512, 512);
  for (let i = 0; i < n; i++) {
    g.save(); g.rotate(i / n * PI2);
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 505, -Math.PI / 2 - Math.PI / n, -Math.PI / 2 + Math.PI / n); g.fillStyle = color(i); g.fill(); g.strokeStyle = '#e8c878'; g.lineWidth = 3; g.stroke();
    label(g, text(i), 0, -505 + (n > 40 ? 52 : 40), n > 40 ? 46 : 46, '#fff', 'center', 700);
    g.restore();
  }
  g.beginPath(); g.arc(0, 0, inner, 0, 7); const l = g.createRadialGradient(0, 0, 10, 0, 0, inner); l.addColorStop(0, '#8a5a2c'); l.addColorStop(1, '#3a2013'); g.fillStyle = l; g.fill(); g.lineWidth = 10; g.strokeStyle = '#e8c878'; g.stroke();
});
const feltPicture = (name) => canvasTexture(1024, 420, (g, W, H) => {
  const l = g.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W / 2); l.addColorStop(0, '#1d8a55'); l.addColorStop(1, '#0d4f30'); g.fillStyle = l; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(240,205,120,.75)'; g.lineWidth = 5; g.beginPath(); g.ellipse(W / 2, H / 2, W * 0.46, H * 0.43, 0, 0, 7); g.stroke();
  label(g, name, W / 2, H * 0.52, 58, 'rgba(240,205,120,.6)', 'center', 700);
});
const carpetPicture = () => {
  const m = canvasTexture(512, 512, (g) => {
    g.fillStyle = '#4c1220'; g.fillRect(0, 0, 512, 512); g.strokeStyle = '#5e1a2a'; g.lineWidth = 6; for (let i = -512; i < 1024; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 512, 512); g.moveTo(i + 512, 0); g.lineTo(i, 512); g.stroke(); }
    for (const [x, y, k] of [[256, 256, 1], [0, 0, 1], [512, 0, 1], [0, 512, 1], [512, 512, 1], [256, 0, 0.45], [0, 256, 0.45], [512, 256, 0.45], [256, 512, 0.45]]) {
      g.save(); g.translate(x, y); g.scale(k, k);
      for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.beginPath(); g.moveTo(0, -30); g.quadraticCurveTo(38, -85, 0, -140); g.quadraticCurveTo(-38, -85, 0, -30); g.fillStyle = i % 2 ? '#6a1c2c' : '#8a5c34'; g.fill(); }
      g.beginPath(); g.arc(0, 0, 26, 0, 7); g.fillStyle = '#a87a3e'; g.fill(); g.beginPath(); g.arc(0, 0, 14, 0, 7); g.fillStyle = '#4c1220'; g.fill(); g.restore();
    }
  });
  m.wrapS = m.wrapT = THREE.RepeatWrapping; m.repeat.set(18, 18.6);
  return m;
};

// ---------- round furniture and the staff: one mesh ----------
function furniture() {
  const list = [], put = (g, hex, x, y, z, glow) => list.push([g.translate(x, y, z), hex, false, glow]);
  const cyl = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n), box = (w, h, d) => new THREE.BoxGeometry(w, h, d), ball = (r) => new THREE.SphereGeometry(r, 12, 9);
  for (const [name, [x, z]] of Object.entries(TABLES)) {
    put(cyl(1, 1, 0.12, 48).scale(3, 1, 1.3), 0x6a3c20, x, 0.95, z); put(new THREE.TorusGeometry(1, 0.035, 8, 48).rotateX(Math.PI / 2).scale(3, 1.6, 1.3), 0x8a4f28, x, 1.02, z);
    put(cyl(1, 0.75, 0.3, 40).scale(2.7, 1, 1.05), 0x33191f, x, 0.75, z); for (const k of [-1.5, 1.5]) { put(cyl(0.16, 0.26, 0.62), 0x4a2a1c, x + k, 0.31, z); put(cyl(0.46, 0.5, 0.07), 0xc9973f, x + k, 0.035, z); }
    for (let i = 0; i < 5; i++) { // stools, and chips on the table
      const a = (i - 2) * 1.25, sz = z - 1.75 + Math.abs(i - 2) * 0.16;
      put(cyl(0.2, 0.19, 0.1), 0xa02b3c, x + a, 0.62, sz); put(cyl(0.035, 0.035, 0.6, 8), 0xc9a25a, x + a, 0.3, sz); put(cyl(0.17, 0.19, 0.03), 0x8d6b35, x + a, 0.015, sz);
    }
    if (name !== 'duel') for (let i = 0; i < 7; i++) put(cyl(0.05, 0.05, 0.02 * (3 + i * 5 % 6), 14), [0xd8433a, 0x2f6fd0, 0x2f9e58, 0x17181c, 0xe8b53a, 0x8a4fd0, 0xe8e8e8][i], x - 0.5 + i * 0.115, 1.03 + 0.01 * (3 + i * 5 % 6), z + 0.86);
  }
  // dealers and the cashier
  for (const [x, z, y, turn] of [...['dice', 'roulette', 'duel', 'blackjack', 'baccarat'].map(k => [TABLES[k][0], TABLES[k][1] + 1.75, 0, 0]), [0, 25.6, 0, Math.PI]]) {
    const from = list.length, skin = [0xd9a883, 0x8d5b3c, 0xe8bf9c, 0xb67d57][(x * 2 + z | 0) & 3];
    put(new THREE.CapsuleGeometry(0.19, 0.42, 4, 14).scale(1, 1, 0.68), 0xf1efe9, 0, 1.2, 0); put(cyl(0.205, 0.185, 0.42).scale(1, 1, 0.74), 0x1c1c22, 0, 1.16, 0.004); put(cyl(0.17, 0.2, 0.85).scale(1, 1, 0.75), 0x17171c, 0, 0.45, 0);
    put(ball(0.115).scale(0.92, 1.15, 1), skin, 0, 1.64, 0); put(new THREE.SphereGeometry(0.125, 12, 8, 0, PI2, 0, 1.6).scale(0.96, 1.05, 1.04), [0x2a1c14, 0x15120f, 0x6b4526, 0x3a3a3e][(x + z | 0) & 3], 0, 1.67, 0.016);
    for (const k of [-1, 1]) {
      put(box(0.055, 0.035, 0.02).rotateZ(0.35 * k), 0xb3202f, 0.034 * k, 1.47, -0.135); put(ball(0.012), 0x15151a, 0.04 * k, 1.655, -0.108);
      const arm = new THREE.CapsuleGeometry(0.055, 0.34, 3, 8).rotateX(0.95).rotateZ(-0.22 * k); put(arm, 0xf1efe9, 0.24 * k, 1.24, -0.14); put(ball(0.052), skin, 0.18 * k, 1.12, -0.31);
    }
    for (const part of list.slice(from)) part[0].rotateY(turn).translate(x, y, z);
  }
  for (const [x, z] of PILLARS) { put(cyl(0.52, 0.52, CZ.h, 28), 0x7a2333, x, CZ.h / 2, z); for (const [y, r, h] of [[0.2, 0.68, 0.4], [0.5, 0.58, 0.16], [CZ.h - 0.7, 0.6, 0.16], [CZ.h - 0.45, 0.72, 0.3]]) put(cyl(r, r, h, 28), 0xc9973f, x, y, z); for (const y of [2.6, 5.4]) put(cyl(0.535, 0.535, 0.07, 28), 0xffd98a, x, y, z, true); }
  // chandeliers
  for (const [x, z] of [[0, 31.5], [0, 46.5], [0, 62], [-15.5, 39], [15.5, 39], [-15.5, 54.5], [15.5, 54.5]]) {
    const big = x ? 0.55 : 1; put(cyl(0.02, 0.02, 1.4, 6), 0xc9973f, x, CZ.h - 0.9, z);
    for (const [r, y] of [[1.5 * big, 7], [0.95 * big, 6.6]]) { put(new THREE.TorusGeometry(r, 0.045, 8, 40).rotateX(Math.PI / 2), 0xd9a441, x, y, z); const n = Math.round(r * 12); for (let i = 0; i < n; i++) { const a = i / n * PI2; put(ball(0.07), 0xfff0c8, x + Math.cos(a) * r, y + 0.1, z + Math.sin(a) * r, true); put(new THREE.OctahedronGeometry(0.055).scale(0.7, 1.6, 0.7), 0xffe2a8, x + Math.cos(a) * r, y - 0.15, z + Math.sin(a) * r, true); } }
  }
  // wall lamps between the screens
  for (const [x, z, dx, dz] of [[CZ.x, 41, -1, 0], [CZ.x, 52.3, -1, 0], [CZ.x, 60.8, -1, 0], [-CZ.x, 47.7, 1, 0], [-CZ.x, 57.5, 1, 0], [-8.5, CZ.z1, 0, -1], [7.4, CZ.z1, 0, -1], ...[-14, -9, 9, 14].map(x => [x, CZ.z0, 0, 1])]) {
    put(box(dx ? 0.1 : 0.34, 6.6, dx ? 0.34 : 0.1), 0x7a2f3d, x + dx * 0.05, 4.5, z + dz * 0.05); for (const y of [1.25, 7.75]) put(box(dx ? 0.16 : 0.44, 0.14, dx ? 0.44 : 0.16), 0xc9973f, x + dx * 0.08, y, z + dz * 0.08);
    put(cyl(0.03, 0.03, 0.3, 8), 0xc9973f, x + dx * 0.24, 4.35, z + dz * 0.24); for (const [y, r] of [[4.62, 0.14], [4.2, 0.07]]) put(ball(r), 0xffe6b0, x + dx * 0.24, y, z + dz * 0.24, true);
  }
  for (const z of SLOT_Z) { put(cyl(0.022, 0.022, 0.62, 8), 0xd8d8e0, -CZ.x + 0.9, 1.75, z - 1.08); put(ball(0.075), 0xe0342e, -CZ.x + 0.9, 2.1, z - 1.08); put(cyl(0.23, 0.22, 0.1), 0xa02b3c, -CZ.x + 2, 0.62, z); put(cyl(0.035, 0.035, 0.6, 8), 0xc9a25a, -CZ.x + 2, 0.3, z); }
  return new THREE.Mesh(bake(list), basic({ vertexColors: true }));
}

// A cube with dice faces; F[i] = number on the side +x, -x, +y, -y, +z, -z
const F = [3, 4, 1, 6, 2, 5], SIDE = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(v => new THREE.Vector3(...v)), UP = new THREE.Vector3(0, 1, 0);
function die() {
  const map = canvasTexture(384, 64, (g) => { F.forEach((n, i) => { g.fillStyle = '#c9242f'; g.fillRect(i * 64, 0, 64, 64); g.fillStyle = '#fff'; for (const [x, y] of { 1: [[2, 2]], 2: [[1, 1], [3, 3]], 3: [[1, 1], [2, 2], [3, 3]], 4: [[1, 1], [1, 3], [3, 1], [3, 3]], 5: [[1, 1], [1, 3], [3, 1], [3, 3], [2, 2]], 6: [[1, 1], [1, 2], [1, 3], [3, 1], [3, 2], [3, 3]] }[n]) { g.beginPath(); g.arc(i * 64 + x * 16, y * 16, 6.5, 0, 7); g.fill(); } }); });
  const geo = new THREE.BoxGeometry(0.3, 0.3, 0.3), uv = geo.attributes.uv;
  for (let i = 0; i < 24; i++) uv.setX(i, (Math.floor(i / 4) + uv.getX(i)) / 6);
  return [geo, basic({ map })];
}

const pct = (v) => `${Math.round(v * 100)}%`, CHANCE = { under: 15, seven: 6, over: 15, double: 6, two: 1, twelve: 1 };

export class Casino {
  constructor(game) {
    this.game = game;
    this.world = game.world;
    this.s = {};        // game -> what the room said last
    this.at = {};       // game -> when
    this.chip = 100;
    this.auto = 0; // leave the rocket at this
    this.tab = 'hat';
    this.page = 0;
    this.queue = [];    // pictures to take
    this.sel = '';
    this.gift = { to: 0, n: 0 }; // coins for a friend, not sent yet
    this.balls = [];
    this.stale = new Set(); // screens to draw once somebody comes
    this.art = {};      // item -> picture
    this.painted = {};
    const root = this.root = new THREE.Group(); root.matrixAutoUpdate = false;
    this.world.scene.add(root);

    const { x: X, z0, z1 } = CZ, V = (k) => TABLES[k];
    const board = (...a) => { const b = new Board(root, ...a); b.dark = true; return b; };
    const screen = (k) => board(V(k)[0], 3.85, V(k)[1] + 2.66, 7.6, 3.75, 'n', 110);
    const behind = (k) => board(V(k)[0], 3.85, V(k)[1] + 2.9, 7.6, 3.75, 's', 90);
    this.b = {
      roulette: screen('roulette'), dice: screen('dice'), duel: screen('duel'), bj: screen('blackjack'), baccarat: screen('baccarat'),
      crash: board(-14.9, 4.3, z1 - 0.12, 12.4, 5.8, 'n', 70), horses: board(-0.6, 4.3, z1 - 0.12, 15.4, 5.8, 'n', 70), wheel: board(11.2, 4.3, z1 - 0.12, 7, 5.8, 'n', 80),
      plinko: board(-X + 0.12, 4.2, 53, 6.4, 6.2, 'e', 80), case: board(X - 0.12, 3.6, 46.5, 10.4, 4.8, 'w', 80), shop: board(X - 0.12, 4.2, 34, 13.4, 6.2, 'w', 80),
      mines0: board(X - 0.12, 3.6, 56.6, 7.4, 4.8, 'w', 80), mines1: board(X - 0.12, 3.6, 65, 7.4, 4.8, 'w', 80), rich: board(-X + 0.12, 4.2, 63.4, 9, 5, 'e', 60),
      cashier: board(0, 4.4, z0 + 0.16, 14, 4.4, 's', 60),
      // on the back of the screens at the tables
      poker0: behind('dice'), poker1: behind('duel'), stats: behind('roulette'), odds0: behind('blackjack'), odds1: behind('baccarat')
    };
    SLOT_Z.forEach((z, i) => { this.b['slot' + i] = board(-X + 1.08, 1.12, z, 1.72, 0.72, 'e', 190); });
    this.boards = Object.values(this.b);

    const add = (o, x, y, z) => { o.position.set(x, y, z); root.add(o); return o; };
    root.add(furniture());
    const carpet = add(new THREE.Mesh(new THREE.PlaneGeometry(2 * X, z1 - z0).rotateX(-Math.PI / 2), basic({ map: carpetPicture() })), 0, 0.004, (z0 + z1) / 2);
    this.lights = pools([
      ...Object.values(TABLES).flatMap(([x, z]) => [[x, 0.012, z - 0.6, 11, 9, 0xffc98a, 0.42]]), ...SLOT_Z.map(z => [-X + 2.4, 0.013, z, 4.4, 4.2, 0xd03aff, 0.3]), [0, 0.013, z1 - 4, 40, 10, 0xffb060, 0.34],
      [0, 0.013, 28.5, 16, 8, 0xffc98a, 0.4], [LOOK.x, 0.32, LOOK.z, 3.4, 3.4, 0xfff0cc, 0.5], ...[34, 46.5, 60].map(z => [X - 2.4, 0.013, z, 6, 13, 0xffb060, 0.32]), [GATE.x, 0.013, 26.5, 4, 5, 0xffc23d, 0.5]
    ]);
    root.add(this.lights);
    // The runners are pictures in front of the screen: painting the whole screen for every step was slow
    const runners = canvasTexture(1152, 128, (g) => HORSES.forEach((h, i) => {
      g.save(); g.translate(i * 192 + 112, 66); g.scale(-1, 1); label(g, '🏇', 0, 0, 104); g.restore();
      g.fillStyle = ['#e0483f', '#3b7bff', '#f0c24a', '#e07a3a', '#c77dff', '#5ad58a'][i]; g.beginPath(); g.arc(i * 192 + 28, 90, 22, 0, 7); g.fill(); label(g, String(i + 1), i * 192 + 28, 92, 31, '#111', 'center', 700);
    }));
    const pic = basic({ map: runners, transparent: true, depthWrite: false });
    this.runners = HORSES.map((h, i) => {
      const g = new THREE.PlaneGeometry(1.05, 0.7), uv = g.attributes.uv;
      for (let k = 0; k < 4; k++) uv.setX(k, (i + uv.getX(k)) / HORSES.length);
      const m = new THREE.Mesh(g, pic); m.position.z = 0.02; m.renderOrder = 1;
      this.b.horses.mesh.add(m);
      return m;
    });
    // felt; the writing faces the players
    for (const [k, [x, z]] of Object.entries(TABLES)) {
      const geo = new THREE.CircleGeometry(1, 48).scale(2.86, 1.18, 1).rotateX(-Math.PI / 2).rotateY(Math.PI);
      add(new THREE.Mesh(geo, basic({ map: feltPicture({ roulette: '', dice: 'DICE', duel: 'COIN DUEL', blackjack: 'BLACKJACK  3 : 2', baccarat: 'BACCARAT' }[k]) })), x, 1.016, z);
    }
    // roulette wheel
    const W = this.wheel = new THREE.Group();
    this.spinner = new THREE.Mesh(new THREE.CircleGeometry(0.86, 74).rotateX(-Math.PI / 2), basic({ map: wheelPicture(37, (i) => (!POCKETS[i] ? '#0f8a45' : REDS.has(POCKETS[i]) ? '#b8202c' : '#15151a'), (i) => String(POCKETS[i]), 270) }));
    this.spinner.position.y = 0.09;
    const bowl = new THREE.Mesh(bake([[new THREE.CylinderGeometry(1.06, 0.9, 0.14, 48, 1, true).translate(0, 0.05, 0), 0x6a3c20], [new THREE.TorusGeometry(1.03, 0.06, 10, 60).rotateX(Math.PI / 2).translate(0, 0.13, 0), 0x9a5c2e], [new THREE.RingGeometry(0.85, 1.04, 60).rotateX(-Math.PI / 2).translate(0, 0.1, 0), 0x4a2a18], [new THREE.CylinderGeometry(0.03, 0.09, 0.2, 14).translate(0, 0.18, 0), 0xe0b050], [new THREE.SphereGeometry(0.05, 12, 8).translate(0, 0.3, 0), 0xf0c860]]), basic({ vertexColors: true }));
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 9), basic({ color: 0xffffff }));
    W.add(this.spinner, bowl, this.ball);
    add(W, V('roulette')[0] + 1.5, 1.03, V('roulette')[1] - 0.05);
    // the big wheel stands on the wall
    this.lucky = new THREE.Mesh(new THREE.CircleGeometry(2.7, 100), basic({ map: wheelPicture(50, (i) => ({ 0: '#101014', 2: '#7a2b8f', 4: '#2f6fd0', 8: '#2f9e58', 12: '#d88a1e', 24: '#c9242f', 48: '#d9a441' }[FIELDS[i]]), (i) => (FIELDS[i] ? '×' + FIELDS[i] : '☠'), 330) }));
    const turn = new THREE.Group(); turn.rotation.y = Math.PI; turn.add(this.lucky);
    turn.add(new THREE.Mesh(bake([[new THREE.TorusGeometry(2.78, 0.12, 10, 80), 0xd9a441], [new THREE.CylinderGeometry(0.3, 0.3, 0.16, 24).rotateX(Math.PI / 2).translate(0, 0, 0.08), 0xe0b050], [new THREE.ConeGeometry(0.2, 0.55, 4).rotateX(Math.PI).translate(0, 2.72, 0.16), 0xffffff, false, true], ...Array.from({ length: 24 }, (_, i) => [new THREE.SphereGeometry(0.07, 8, 6).translate(Math.sin(i / 24 * PI2) * 2.78, Math.cos(i / 24 * PI2) * 2.78, 0.12), 0xfff0c8, false, true])]), basic({ vertexColors: true })));
    add(turn, 18.1, 4.3, z1 - 0.25);
    // dice and the coin
    const [dg, dm] = die();
    this.dice = [0.32, -0.32].map(k => add(new THREE.Mesh(dg, dm), V('dice')[0] + k, 1.17, V('dice')[1] - 0.1));
    const face = (c, text) => basic({ map: canvasTexture(256, 256, (g) => { g.fillStyle = '#e8b53a'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#9a6a14'; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 108, 0, 7); g.stroke(); label(g, text, 128, 136, 130, '#8a5a10', 'center', 700); }) });
    this.coin = add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.07, 40), [basic({ color: 0xb98a2c }), face(0, '♛'), face(1, '1')]), V('duel')[0], 1.09, V('duel')[1] - 0.1);
    this.coin.rotation.order = 'YXZ'; this.coin.rotation.y = Math.PI;
    // reels
    const strip = canvasTexture(1536, 128, (g) => { STRIP.forEach((s, i) => { g.fillStyle = i % 2 ? '#f3efe4' : '#fffdf6'; g.fillRect(i * 128, 0, 128, 128); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(i * 128, 0, 3, 128); g.save(); g.translate(i * 128 + 64, 64); g.rotate(Math.PI / 2); if (s === 5) label(g, '7', 0, 6, 112, '#d81f2a', 'center', 700); else label(g, SYMBOLS[s], 0, 6, 84); g.restore(); }); });
    const reel = new THREE.CylinderGeometry(0.4, 0.4, 0.5, 48, 1, true).rotateX(Math.PI / 2), paper = basic({ map: strip });
    this.reels = SLOT_Z.map((z, i) => [0.54, 0, -0.54].map((k, j) => { const m = add(new THREE.Mesh(reel, paper), -X + 0.62, 1.98, z + k); m.rotation.z = m.stop = this.reelAngle(j + i); return m; }));
    // signs over the machines
    const sign = basic({ map: canvasTexture(512, 256, (g) => { const l = g.createLinearGradient(0, 0, 0, 256); l.addColorStop(0, '#ff3d81'); l.addColorStop(1, '#7a1fa8'); g.fillStyle = l; g.fillRect(0, 0, 512, 256); label(g, 'LUCKY 7', 256, 112, 104, '#ffe9a8', 'center', 700); label(g, '7 7 7  =  ×' + SLOT_PAYS[5], 256, 204, 44, '#fff'); }) });
    for (const z of SLOT_Z) add(new THREE.Mesh(new THREE.PlaneGeometry(1.68, 0.8).rotateY(Math.PI / 2), sign), -X + 0.98, 2.93, z);
    // cards lying on the tables
    const cards = new THREE.CanvasTexture(cardPicture()); cards.colorSpace = THREE.SRGBColorSpace; cards.anisotropy = 8;
    this.cards = {};
    for (const k of ['bj', 'baccarat']) { this.cards[k] = new THREE.Mesh(new THREE.BufferGeometry(), basic({ map: cards, transparent: true })); this.cards[k].frustumCulled = false; root.add(this.cards[k]); }
    // the figure in the shop, and a gun next to it
    this.model = new Rig(root, '', '#e4e2dc');
    this.model.label.visible = false;
    this.model.root.visible = true;
    this.gun = WeaponMeshBuilder.createWeaponMesh('ak47', WEAPON_DEFINITIONS.ak47);
    this.gun.children = this.gun.children.filter(o => !['glove', 'sleeve', 'off', 'muzzleFlash'].includes(o.name));
    this.gunSpin = add(new THREE.Group(), LOOK.x - 1.9, 1.6, LOOK.z + 0.5);
    this.gun.position.set(0, 0, 0.12); this.gun.scale.setScalar(1.7);
    this.gunSpin.add(this.gun);
    this.knife = bareKnife(); // instead of the gun while you look at knife skins
    this.knife.scale.setScalar(3.4); this.knife.visible = false;
    this.gunSpin.add(this.knife);
    this.dressModel();
    // almost everything stands still, so its place is worked out once
    const moving = new Set([this.model.root, this.gunSpin, W, turn, ...this.dice, this.coin, ...this.reels.flat()]);
    for (const o of root.children) if (!moving.has(o)) { o.updateMatrix(); o.matrixAutoUpdate = false; }
    this.show(false);
  }

  get me() { return this.game.id; }
  who(id) { return this.game.player(+id)?.name || '?'; }
  color(id) { return this.game.player(+id)?.color || '#888'; }
  since(g) { return performance.now() - (this.at[g] || 0); }
  left(g, s = this.s[g]) { return Math.max(0, (s?.left || 0) - this.since(g)); }
  reelAngle(i) { return Math.PI / 2 - PI2 * ((i % 12) + 0.5) / 12; }

  show(on) { this.shown = this.root.visible = on; }

  // Quieter the further away the table is
  hear(what, [x, z], v = 1) { soundManager.playAt({ x, y: 1.5, z }, 4, false, () => soundManager.playCasino(what, v)); }

  // ---------- news from the room ----------
  receive(m) {
    const g = m.g, old = this.s[g], s = this.s[g] = m.s, now = performance.now(), near = this.shown;
    this.at[g] = now;
    const cue = (k, at, v) => near && this.hear(k, at, v);
    if (m.ball) this.balls.push({ ...m.ball, at: now });
    if (g === 'slots') s.forEach((x, i) => { if (x.left && !(old?.[i].left > x.left - 1 && old[i].by === x.by && old[i].s.join() === x.s.join())) this.startReels(i, x, now - (SLOT_MS - x.left)); });
    if (g === 'bj') { const n = (o) => (o ? o.dealer.length + Object.values(o.seats).reduce((k, x) => k + x.cards.length, 0) : 0); if (n(s) > n(old)) cue('card', TABLES.blackjack); if (s.phase === 'show' && old?.phase !== 'show') this.dealt = now; this.layBj(); }
    if (g === 'baccarat') this.layBaccarat();
    if (g === 'crash' && s.phase === 'show' && old?.phase === 'run') cue('boom', [-14.9, CZ.z1], 0.8);
    if (ROUNDS[g] && s.phase === 'play' && old?.phase !== 'play') this[g + 'At'] = now - (ROUNDS[g].play - s.left);
    if (near && ROUNDS[g] && s.phase === 'show' && old?.phase === 'play' && s.bets[this.me] && !s.won[this.me]) soundManager.playCasino('lose', 0.7);
    if (g === 'mines') s.forEach((x, i) => { if (x.phase === 'over' && !x.won && old?.[i].phase === 'play') cue('boom', [CZ.x, i ? 65 : 56.6], 0.6); else if (x.open.length > (old?.[i].open.length || 0)) cue('chip', [CZ.x, i ? 65 : 56.6], 0.8); });
    this.draw(g === 'slots' ? SLOT_Z.map((_, i) => 'slot' + i) : g === 'mines' ? ['mines0', 'mines1'] : g === 'poker' ? ['poker0', 'poker1'] : [g]);
  }
  // My coins, my things or the people changed
  refresh() { this.dressModel(); this.draw(['shop', 'case', 'rich', 'cashier', 'stats', 'odds0', 'odds1']); }

  // Everything that can be pressed ends here. Things only I see stay here, the rest goes to the room
  press(a) {
    if (a.chip) { this.chip = a.chip; soundManager.playCasino('chip', 0.7); return this.draw(); }
    if (a.page) { this.page = a.page; this.sel = ''; soundManager.playUIClick(); this.dressModel(); return this.draw(['shop']); }
    if (a.tab) { this.tab = a.tab; this.page = 0; this.sel = ''; soundManager.playUIClick(); this.dressModel(); return this.draw(['shop']); }
    if (a.sel) { this.sel = this.sel === a.sel ? '' : a.sel; soundManager.playUIClick(); this.dressModel(); return this.draw(['shop']); }
    if (a.auto !== undefined) { this.auto = a.auto; soundManager.playUIClick(); this.game.send({ t: 'cas', g: 'crash', a: 'auto', k: a.auto }); return this.draw(['crash']); }
    if (a.tip) { this.tip = !this.tip; soundManager.playUIClick(); return this.draw(['bj']); }
    if (a.gift) { Object.assign(this.gift, a.gift); soundManager.playCasino('chip', 0.7); return this.draw(['rich']); }
    const { money, ...m } = a;
    if (m.g === 'send') this.gift = { to: 0, n: 0 };
    if (money) { m.n = this.chip; soundManager.playCasino('chip'); } else soundManager.playUIClick();
    this.game.send({ t: 'cas', ...m });
  }

  // ---------- screens ----------
  draw(names = Object.keys(this.b), ahead = false) {
    if (!this.shown && !ahead) { for (const n of names) this.stale.add(n); return; }
    for (const n of names) {
      const b = this.b[n];
      if (!b) continue;
      this.painted[n] = performance.now();
      const [fn, i] = n.startsWith('slot') ? ['slot', +n[4]] : n.startsWith('mines') ? ['mines', +n[5]] : n.startsWith('poker') ? ['poker', +n[5]] : n.startsWith('odds') ? ['odds'] : [n];
      const items = this['draw_' + fn](i);
      b.show(items && { accent: GOLD, k: this.frame, items });
    }
  }
  head(title, status, w, color = '#ffffff') { return [{ text: title, x: 0.25, y: 0.33, w: w * 0.4, size: 0.4, color: GOLD, weight: 700 }, { text: status, x: w * 0.42, y: 0.34, w: w * 0.58 - 0.25, size: 0.3, align: 'right', color }]; }
  // One line of a list: name left, number right
  row(x, y, w, h, name, note, color = '#fff', on = false) {
    const o = { y: y + h / 2 + 0.01, size: h * 0.76 };
    return [{ key: on, art: (g) => { g.fillStyle = on ? 'rgba(92,224,138,.22)' : 'rgba(255,255,255,.05)'; g.beginPath(); g.roundRect(x, y, w, h, 0.05); g.fill(); } }, { ...o, text: name, x: x + 0.1, w: w * 0.68 }, { ...o, text: note, x: x + w * 0.7, w: w * 0.3 - 0.1, align: 'right', color }];
  }
  chips(x, y, w, h = 0.5) { const k = (w + 0.07) / CHIPS.length; return CHIPS.map((c, i) => ({ x: x + i * k, y, w: k - 0.07, h, title: short(c), center: true, on: this.chip === c, action: { chip: c } })); }
  // Chips, take back, ready: under every table
  foot(g, y, w, mine, phase = this.s[g].phase) {
    const open = phase === 'bet' && mine > 0, ready = this.s[g].go?.includes(this.me);
    return [...this.chips(0.2, y, w - 3.4), { x: w - 3.1, y, w: 1.3, h: 0.5, title: t('CLEAR'), center: true, off: !open, action: open ? { g, a: 'clear' } : null },
      { x: w - 1.7, y, w: 1.5, h: 0.5, title: t(ready ? 'WAITING' : 'READY'), center: true, off: !open, fill: open && !ready ? GO : '', action: open && !ready ? { g, a: 'go' } : null }];
  }
  status(g, result) {
    const s = this.s[g], mine = sum(s.bets?.[this.me]);
    if (s.phase === 'idle') return [t('Pick a chip, then press where you bet'), MUTE];
    if (s.phase === 'bet') return [t('Bets close in {0} s', Math.ceil(this.left(g) / 1000)) + (mine ? `  ·  ${t('Your bets: {0}', coins(mine))}` : ''), '#ffffff'];
    if (s.phase === 'play') return [t('No more bets'), GOLD];
    return [`${result}${mine ? `  ·  ${s.won[this.me] ? t('You get {0}', coins(s.won[this.me])) : t('No luck this time')}` : ''}`, s.won[this.me] ? GREEN : '#ffffff'];
  }
  // One field to bet on, with my chips and the dots of everybody else
  spot(g, k, o) {
    const s = this.s[g], open = s.phase === 'idle' || s.phase === 'bet';
    return { center: true, ...o, bet: s.bets[this.me]?.[k] ? short(s.bets[this.me][k]) : '', votes: Object.keys(s.bets).filter(id => +id !== this.me && s.bets[id][k]).map(id => this.color(id)), action: open ? { g, a: 'bet', k, money: true } : null };
  }

  draw_roulette() {
    const s = this.s.roulette; if (!s) return null;
    const W = 7.6, cw = 0.445, x0 = 0.75, y0 = 0.7, hit = s.phase === 'show' ? s.out : -1, tone = (n) => (n === 0 ? '#0f8a45' : REDS.has(n) ? '#b8202c' : '#1d1d23');
    const [text, color] = this.status('roulette', t('Number {0}', s.out)), out = (k, title, i, fill) => this.spot('roulette', k, { title: t(title), x: x0 + i * cw * 2, y: y0 + 1.96, w: cw * 2 - 0.05, h: 0.46, fill, on: hit >= 0 && ROUNDS.roulette.pay(k, hit) > 0 });
    return [...this.head(t('ROULETTE'), text, W, color),
      this.spot('roulette', 'n0', { title: '0', x: 0.2, y: y0, w: 0.5, h: 1.42, fill: hit === 0 ? '#f0c24a' : tone(0) }),
      ...Array.from({ length: 36 }, (_, i) => { const n = i + 1; return this.spot('roulette', 'n' + n, { title: String(n), x: x0 + Math.floor(i / 3) * cw, y: y0 + (2 - i % 3) * 0.48, w: cw - 0.04, h: 0.44, fill: hit === n ? '#f0c24a' : tone(n), ink: '#fff' }); }),
      ...[3, 2, 1].map((c, i) => this.spot('roulette', 'c' + c, { title: '2:1', x: x0 + 12 * cw, y: y0 + i * 0.48, w: 0.6, h: 0.44 })),
      ...['1 – 12', '13 – 24', '25 – 36'].map((n, i) => this.spot('roulette', 'd' + (i + 1), { title: n, x: x0 + i * cw * 4, y: y0 + 1.46, w: cw * 4 - 0.05, h: 0.45 })),
      out('low', '1 – 18', 0), out('even', 'EVEN', 1), out('red', 'RED', 2, '#b8202c'), out('black', 'BLACK', 3, '#1d1d23'), out('odd', 'ODD', 4), out('high', '19 – 36', 5),
      { art: (g) => s.hist.slice(0, 12).forEach((n, i) => { g.fillStyle = tone(n); g.beginPath(); g.roundRect(6.86 + (i % 1) * 0.3, 0.7 + i * 0.212, 0.52, 0.19, 0.05); g.fill(); label(g, String(n), 7.12, 0.8 + i * 0.212, 0.15); }) },
      ...this.foot('roulette', 3.2, W, sum(s.bets[this.me]))];
  }

  draw_dice() {
    const s = this.s.dice; if (!s) return null;
    const W = 7.6, end = s.phase === 'show', [text, color] = this.status('dice', end ? `${s.out[0]} + ${s.out[1]} = ${s.out[0] + s.out[1]}` : ''), b = (k, title, x, y, w, h) => this.spot('dice', k, { title: t(title), sub: `×${DICE_PAY[k]}  ·  ${pct(CHANCE[k] / 36)}`, x, y, w, h, on: end && ROUNDS.dice.pay(k, s.out) > 0 });
    return [...this.head(t('DICE'), text, W, color), b('under', 'UNDER 7', 0.2, 0.72, 2.35, 1.3), b('seven', 'EXACTLY 7', 2.63, 0.72, 2.35, 1.3), b('over', 'OVER 7', 5.06, 0.72, 2.35, 1.3), b('two', 'TWO ONES', 0.2, 2.1, 2.35, 0.75), b('double', 'ANY DOUBLE', 2.63, 2.1, 2.35, 0.75), b('twelve', 'TWO SIXES', 5.06, 2.1, 2.35, 0.75), ...this.foot('dice', 3.1, W, sum(s.bets[this.me]))];
  }

  draw_baccarat() {
    const s = this.s.baccarat; if (!s) return null;
    const W = 7.6, open = s.phase === 'play' || s.phase === 'show', n = open ? Math.floor(1 + (s.phase === 'show' ? 9 : this.since('baccarat') / 750)) : 0, P = open ? s.out.p.filter((_, i) => i * 2 < n) : [], B = open ? s.out.b.filter((_, i) => i * 2 + 1 < n) : [];
    const win = s.phase === 'show' ? baccValue(s.out.p) - baccValue(s.out.b) : null, [text, color] = this.status('baccarat', win === null ? '' : t(win > 0 ? 'Player wins' : win < 0 ? 'Banker wins' : 'Tie'));
    const b = (k, title, sub, x, on) => this.spot('baccarat', k, { title: t(title), sub, x, y: 2.06, w: 2.35, h: 0.9, on });
    return [...this.head(t('BACCARAT'), text, W, color), { art: (g) => { drawCards(g, P, 0.3, 0.72, 0.8, 2.6); drawCards(g, B, 4.5, 0.72, 0.8, 2.6); if (P.length) label(g, String(baccValue(P)), 3.2, 1.28, 0.6, win > 0 ? GREEN : '#fff'); if (B.length) label(g, String(baccValue(B)), 4.15, 1.28, 0.6, win < 0 ? GREEN : '#fff'); label(g, ':', 3.68, 1.25, 0.5, MUTE); } },
      b('player', 'PLAYER', '×2', 0.2, win > 0), b('tie', 'TIE', '×10', 2.63, win === 0), b('banker', 'BANKER', '×1.95', 5.06, win < 0), ...this.foot('baccarat', 3.1, W, sum(s.bets[this.me]))];
  }

  draw_bj() {
    const s = this.s.bj; if (!s) return null;
    const W = 7.6, me = s.seats[this.me], seats = Object.entries(s.seats), show = s.phase === 'show', n = show ? 2 + Math.floor(Math.max(0, performance.now() - (this.dealt || 0) - 300) / 700) : 2, D = s.dealer.slice(0, n), done = show && n >= s.dealer.length;
    const act = s.phase === 'play' && me && !me.done, text = s.phase === 'idle' ? t('Pick a chip, then press BET') : s.phase === 'bet' ? t('Cards in {0} s', Math.ceil(this.left('bj') / 1000)) : act ? t('Your move: {0} s', Math.ceil(this.left('bj') / 1000)) : s.phase === 'play' ? t('Waiting for the others') : done && me ? `${t(me.res)}${me.win ? `  +${coins(me.win)}` : ''}` : t('Dealer');
    const best = act && this.tip ? bjBest(me.cards, s.dealer[0]) : '';
    const btn = (title, a, i, on, fill, money) => ({ on: a === best, x: 4.62 + i * 0.97, y: 3.1, w: 0.92, h: 0.5, title: t(title), center: true, off: !on, fill: on ? fill : '', action: on ? { g: 'bj', a, money } : null });
    return [{ x: 6.1, y: 0.82, w: 1.3, h: 0.56, title: t('HINT'), center: true, on: !!this.tip, action: { tip: 1 } }, ...this.head(t('BLACKJACK'), text, W, done && me ? (me.win > me.n ? GREEN : me.win ? '#fff' : REDC) : '#fff'),
      { art: (g) => {
        label(g, t('Dealer'), 0.3, 0.85, 0.22, MUTE, 'left'); drawCards(g, D, 1.5, 0.66, 0.62, 3.4);
        if (D.length) label(g, D.includes(-1) ? `${handValue([D[0]]).sum}+` : String(handValue(D).sum), 5.35, 1.1, 0.42);
        seats.forEach(([id, x], i) => {
          const X = 0.2 + i * 1.45, v = handValue(x.cards), mine = +id === this.me;
          g.fillStyle = mine ? 'rgba(240,194,74,.16)' : 'rgba(255,255,255,.05)'; g.beginPath(); g.roundRect(X, 1.62, 1.4, 1.38, 0.1); g.fill(); if (mine) { g.strokeStyle = GOLD; g.lineWidth = 0.03; g.stroke(); }
          label(g, this.who(id).slice(0, 11), X + 0.08, 1.76, 0.17, this.color(id), 'left'); label(g, short(x.n), X + 1.32, 1.76, 0.17, '#fff', 'right');
          drawCards(g, x.cards, X + 0.08, 1.88, 0.5, 1.24);
          if (x.cards.length) label(g, done ? `${t(x.res)}${x.win ? ' ' + short(x.win) : ''}` : isNatural(x.cards) ? t('BLACKJACK') : (v.soft && v.sum < 21 ? `${v.sum - 10}/` : '') + v.sum, X + 0.7, 2.82, 0.2, done ? (x.win > x.n ? GREEN : x.win ? '#fff' : REDC) : v.sum > 21 ? REDC : '#fff');
        });
        if (!seats.length) label(g, t('Blackjack pays 3 to 2. The dealer stands on 17.'), W / 2, 2.3, 0.26, MUTE);
      } },
      ...this.chips(0.2, 3.1, 4.3),
      ...(s.phase === 'play' ? [btn('HIT', 'hit', 0, act, GO), btn('STAND', 'stand', 1, act, '#b8332c'), btn('DOUBLE', 'double', 2, act && me.cards.length === 2, '#2f6fd0')]
        : [btn('BET', 'bet', 0, s.phase !== 'show', '#b98a24', true), btn('CLEAR', 'clear', 1, s.phase === 'bet' && !!me, ''), btn('DEAL', 'go', 2, s.phase === 'bet' && !!me && !s.go.includes(this.me), GO)])];
  }

  draw_duel() {
    const s = this.s.duel; if (!s) return null;
    const W = 7.6, me = this.me, side = (k) => t(k ? 'TAILS' : 'HEADS'), end = s.phase === 'show', won = end && (s.out === s.side ? s.by : s.foe);
    const text = s.phase === 'idle' ? t('Bet against another player') : s.phase === 'open' ? t('{0} looks for an opponent', this.who(s.by)) : s.phase === 'flip' ? t('The coin is in the air') : t('{0} wins {1}', this.who(won), coins(s.n * 2));
    const items = this.head(t('COIN DUEL'), text, W, end ? GREEN : '#fff');
    if (s.phase === 'idle') return [...items, { text: t('Choose your side. The winner takes both bets.'), x: 0.2, y: 1, w: 7.2, size: 0.3, align: 'center', color: MUTE }, ...[0, 1].map(k => ({ x: 0.2 + k * 3.65, y: 1.35, w: 3.55, h: 1.5, title: side(k), sub: t('bet {0}', coins(this.chip)), center: true, fill: k ? '#2f5fae' : '#a8761a', action: { g: 'duel', a: 'open', k, money: true } })), ...this.chips(0.2, 3.1, 7.2)];
    items.push({ art: (g) => [[s.by, s.side], [s.foe, 1 - s.side]].forEach(([id, k], i) => { const x = 0.2 + i * 3.65; g.fillStyle = won === id && end ? 'rgba(62,207,122,.22)' : 'rgba(255,255,255,.06)'; g.beginPath(); g.roundRect(x, 0.8, 3.55, 1.7, 0.12); g.fill(); label(g, id ? this.who(id) : '?', x + 1.77, 1.35, 0.46, id ? this.color(id) : MUTE); label(g, `${side(k)}  ·  ${coins(s.n)}`, x + 1.77, 2, 0.3, '#fff'); }) });
    if (s.phase === 'open') items.push(s.by === me ? { x: 2.3, y: 2.8, w: 3, h: 0.75, title: t('TAKE IT BACK'), center: true, action: { g: 'duel', a: 'cancel' } } : { x: 1.8, y: 2.7, w: 4, h: 0.9, title: t('ACCEPT'), sub: t('bet {0}', coins(s.n)), center: true, fill: GO, action: { g: 'duel', a: 'join' } });
    return items;
  }

  draw_slot(i) {
    const s = this.s.slots?.[i]; if (!s) return null;
    const busy = this.left('slots', s) > 0, win = !busy && s.win && this.since('slots') < 30000, k = 1.6 / 6;
    return [{ text: busy ? t('Good luck, {0}', this.who(s.by)) : win ? t('{0} wins {1}', this.who(s.by), coins(s.win)) : t('Three of a kind wins'), x: 0.06, y: 0.12, w: 1.6, size: 0.11, align: 'center', color: win ? GREEN : '#fff' },
      ...CHIPS.map((c, n) => ({ x: 0.06 + n * k, y: 0.22, w: k - 0.025, h: 0.18, title: short(c), center: true, on: this.chip === c, action: { chip: c } })),
      { x: 0.06, y: 0.44, w: 1.58, h: 0.23, title: busy ? '…' : `${t('SPIN')}  ${short(this.chip)}`, center: true, fill: busy ? '#4a3a52' : '#d81f5a', action: busy ? null : { g: 'slots', i, money: true } }];
  }

  draw_crash() {
    const s = this.s.crash; if (!s) return null;
    const W = 12.4, run = s.phase === 'run', ms = run ? s.run + this.since('crash') : 0, x = run ? crashAt(ms) : s.x || 1, me = s.bets[this.me], over = s.phase === 'show', can = s.phase === 'idle' || s.phase === 'bet';
    const text = s.phase === 'idle' ? t('Get out before it crashes') : s.phase === 'bet' ? t('Take-off in {0} s', Math.ceil(this.left('crash') / 1000)) : over ? t('Crashed at ×{0}', x.toFixed(2)) : t('Flying');
    return [...this.head(t('CRASH'), text, W, over ? REDC : '#fff'),
      { art: (g) => {
        g.fillStyle = '#120d16'; g.beginPath(); g.roundRect(0.25, 0.7, 8, 4, 0.12); g.fill(); g.save(); g.clip();
        g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 0.02; for (let k = 1; k < 8; k++) { g.beginPath(); g.moveTo(0.25 + k, 0.7); g.lineTo(0.25 + k, 4.7); g.moveTo(0.25, 0.7 + k * 0.5); g.lineTo(8.25, 0.7 + k * 0.5); g.stroke(); }
        if (run || over) {
          const T = Math.max(6000, Math.log(x) / 0.00011), top = Math.max(1.9, x), at = (k) => [0.35 + 7 * k * (Math.log(x) / 0.00011) / T, 4.55 - 3.2 * (Math.exp(k * Math.log(x)) - 1) / (top - 1)];
          const c = over ? REDC : GOLD; g.beginPath(); g.moveTo(...at(0)); for (let k = 1; k <= 40; k++) g.lineTo(...at(k / 40)); g.strokeStyle = c; g.lineWidth = 0.09; g.stroke(); g.lineTo(at(1)[0], 4.6); g.lineTo(0.35, 4.6); g.fillStyle = c + '33'; g.fill();
          const [px, py] = at(1); g.save(); g.translate(px, py); if (!over) g.rotate(-0.1); label(g, over ? '💥' : '🚀', 0, 0, 0.8); g.restore();
        }
        g.restore(); label(g, `×${x.toFixed(2)}`, 3.3, 1.75, 1.15, over ? REDC : '#fff', 'center', 700);
        s.hist.slice(0, 8).forEach((v, i) => { g.fillStyle = v >= 2 ? 'rgba(62,207,122,.25)' : 'rgba(224,72,63,.25)'; g.beginPath(); g.roundRect(0.25 + i * 1.01, 4.85, 0.93, 0.36, 0.08); g.fill(); label(g, '×' + v.toFixed(2), 0.71 + i * 1.01, 5.04, 0.21, v >= 2 ? GREEN : '#f08a80'); });
        Object.entries(s.bets).slice(0, 4).forEach(([id, b], i) => { label(g, this.who(id), 8.6, 0.95 + i * 0.36, 0.25, this.color(id), 'left'); label(g, b.out ? `×${b.out.toFixed(2)}  +${short(Math.floor(b.n * b.out))}` : short(b.n), 12.1, 0.95 + i * 0.36, 0.25, b.out ? GREEN : over ? REDC : '#fff', 'right'); });
      } },
      run && me && !me.out ? { x: 8.55, y: 3.1, w: 3.6, h: 1.55, title: t('CASH OUT'), sub: coins(me.n * x), center: true, fill: GO, action: { g: 'crash', a: 'out' } }
        : { x: 8.55, y: 3.1, w: me && s.phase === 'bet' ? 2.1 : 3.6, h: 1.55, title: t('BET'), sub: me && !over ? coins(me.n) : coins(this.chip), center: true, off: !can, fill: can ? '#b98a24' : '', action: can ? { g: 'crash', a: 'bet', money: true } : null },
      ...(me && s.phase === 'bet' ? [{ x: 10.75, y: 3.1, w: 1.4, h: 1.55, title: t(s.go.includes(this.me) ? 'WAITING' : 'START'), center: true, fill: GO, action: { g: 'crash', a: 'go' } }] : []),
      { text: t('GET OUT BY ITSELF AT'), x: 8.6, y: 2.38, w: 3.5, size: 0.2, color: MUTE }, ...AUTO_OUT.map((v, i) => ({ x: 8.55 + i * 0.605, y: 2.52, w: 0.56, h: 0.42, title: v ? '×' + v : t('OFF'), center: true, on: this.auto === v, action: { auto: v } })),
      ...this.chips(8.55, 4.85, 3.6, 0.55)];
  }

  draw_horses() {
    const s = this.s.horses; if (!s) return null;
    const W = 15.4, [text, color] = this.status('horses', s.phase === 'show' ? t('{0} wins the race', t(HORSES[s.out.order[0]].name)) : '');
    return [...this.head(t('HORSE RACE'), text, W, color),
      { art: (g) => HORSES.forEach((h, i) => {
        const y = 0.72 + i * 0.7, first = s.phase === 'show' && s.out.order[0] === i; g.fillStyle = i % 2 ? '#3f6b35' : '#4a7a3e'; g.fillRect(4.3, y, 10.8, 0.7); if (first) { g.fillStyle = 'rgba(240,194,74,.35)'; g.fillRect(4.3, y, 10.8, 0.7); }
        g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 0.025; g.beginPath(); g.moveTo(4.3, y + 0.7); g.lineTo(15.1, y + 0.7); g.stroke();
        for (let c = 0; c < 4; c++) { g.fillStyle = (c + i) % 2 ? '#fff' : '#111'; g.fillRect(14.45 + (c % 2) * 0.12, y + c * 0.175, 0.12, 0.175); }
      }) },
      ...HORSES.map((h, i) => this.spot('horses', 'h' + i, { x: 0.25, y: 0.75 + i * 0.7, w: 3.9, h: 0.64, title: `${i + 1}  ${t(h.name)}`, center: false, note: `${pct(h.p)}  ×${h.pay}`, on: s.phase === 'show' && s.out.order[0] === i })), ...this.foot('horses', 5.1, W, sum(s.bets[this.me]))];
  }

  draw_wheel() {
    const s = this.s.wheel; if (!s) return null;
    const W = 7, f = s.phase === 'show' ? FIELDS[s.out] : -1, [text, color] = this.status('wheel', f ? '×' + f : t('Nobody wins'));
    return [{ text: t('LUCKY WHEEL'), x: 0.25, y: 0.36, w: 4, size: 0.44, color: GOLD, weight: 700 }, { text, x: 0.25, y: 0.86, w: 6.5, size: 0.28, color },
      ...[2, 4, 8, 12, 24, 48].map((x, i) => this.spot('wheel', 'x' + x, { title: '×' + x, sub: t('{0} of 50 fields', FIELDS.filter(v => v === x).length), x: 0.25 + (i % 2) * 3.3, y: 1.15 + Math.floor(i / 2) * 1.12, w: 3.2, h: 1.04, fill: f === x ? '' : { 2: '#6a257d', 4: '#2a5fb5', 8: '#28894c', 12: '#b87316', 24: '#a81f29', 48: '#a87c2a' }[x], ink: '#fff', on: f === x })),
      { art: (g) => s.hist.slice(0, 11).forEach((n, i) => label(g, FIELDS[n] ? '×' + FIELDS[n] : '☠', 0.55 + i * 0.59, 4.75, 0.24, i ? MUTE : '#fff')) }, ...this.foot('wheel', 5.08, W, sum(s.bets[this.me]))];
  }

  draw_plinko() {
    const s = this.s.plinko; if (!s) return null;
    const now = performance.now(), X = (c) => 3.2 + c * 0.42, Y = (r) => 1 + r * 0.29, bin = {};
    this.balls = this.balls.filter(b => now - b.at < 14 * PLINKO_STEP + 600);
    return [{ text: t('PLINKO'), x: 0.25, y: 0.36, w: 3, size: 0.44, color: GOLD, weight: 700 }, { text: s.hist.map(v => '×' + v).join('  '), x: 2.4, y: 0.36, w: 3.8, size: 0.24, align: 'right', color: MUTE },
      { art: (g) => {
        g.fillStyle = '#e9dfe4'; for (let r = 1; r <= 12; r++) for (let c = 0; c <= r; c++) { g.beginPath(); g.arc(X(c - r / 2), Y(r) - 0.12, 0.04, 0, 7); g.fill(); }
        for (const b of this.balls) {
          const k = (now - b.at) / PLINKO_STEP, r = Math.min(12, Math.floor(k)), f = Math.min(1, k - r), pos = b.path.slice(0, r).reduce((a, v) => a + v - 0.5, 0);
          if (k >= 13) { bin[b.path.reduce((a, v) => a + v, 0)] = 1; continue; }
          const next = r < 12 ? b.path[r] - 0.5 : 0; g.fillStyle = this.color(b.by); g.beginPath(); g.arc(X(pos + next * f), Y(r) + (0.29 * f * f - 0.16 * Math.sin(f * Math.PI)) + 0.02, 0.105, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 0.02; g.stroke();
        }
        PLINKO.forEach((m, i) => { g.fillStyle = bin[i] ? '#ffffff' : m >= 9 ? '#d8263a' : m >= 2 ? '#e07a2a' : m >= 1 ? '#c9a02e' : '#4a4452'; g.beginPath(); g.roundRect(X(i - 6) - 0.2, 4.68, 0.4, 0.34, 0.06); g.fill(); label(g, String(m), X(i - 6), 4.86, 0.17, bin[i] ? '#111' : '#fff'); });
      } },
      ...this.chips(0.25, 5.3, 3.8, 0.6), { x: 4.2, y: 5.2, w: 1.95, h: 0.78, title: t('DROP'), center: true, fill: '#d81f5a', action: { g: 'plinko', money: true } }];
  }

  draw_mines(i) {
    const s = this.s.mines?.[i]; if (!s) return null;
    const play = s.phase === 'play', mine = play && s.by === this.me, next = minesPay(s.m, s.open.length + 1), text = play ? (mine ? t('Next field: ×{0}', next) : t('{0} is playing', this.who(s.by))) : s.phase === 'over' ? (s.won ? t('{0} wins {1}', this.who(s.by), coins(s.won)) : t('Boom! {0} lost {1}', this.who(s.by), coins(s.n))) : t('Find the diamonds, not the mines');
    return [{ text: t('MINES'), x: 0.25, y: 0.36, w: 2.2, size: 0.42, color: GOLD, weight: 700 }, { text, x: 2.2, y: 0.37, w: 5, size: 0.27, align: 'right', color: s.phase === 'over' ? (s.won ? GREEN : REDC) : '#fff' },
      ...Array.from({ length: 25 }, (_, k) => { const open = s.open.includes(k), bomb = s.bombs.includes(k); return { x: 0.25 + (k % 5) * 0.8, y: 0.68 + Math.floor(k / 5) * 0.8, w: 0.75, h: 0.75, title: open || bomb ? (bomb ? '💣' : '💎') : '', center: true, fill: open ? (bomb ? '#a81f29' : '#1f5c43') : bomb ? '#40252b' : '', action: mine && !open ? { g: 'mines', i, a: 'open', k } : null }; }),
      { text: t('MINES IN THE FIELD'), x: 4.4, y: 0.85, w: 2.8, size: 0.2, color: MUTE }, ...MINES.map((m, k) => ({ x: 4.4 + k * 0.94, y: 1, w: 0.88, h: 0.55, title: String(m), center: true, on: s.m === m, off: play, action: play ? null : { g: 'mines', i, a: 'count', k: m } })),
      { text: t('BET'), x: 4.4, y: 1.8, w: 2, size: 0.2, color: MUTE }, ...CHIPS.map((c, k) => ({ x: 4.4 + (k % 3) * 0.94, y: 1.94 + Math.floor(k / 3) * 0.58, w: 0.88, h: 0.52, title: short(c), center: true, on: this.chip === c, action: { chip: c } })),
      play ? { x: 4.4, y: 3.3, w: 2.76, h: 1.3, title: t('CASH OUT'), sub: coins(s.value), center: true, off: !mine || !s.open.length, fill: mine && s.open.length ? GO : '', action: mine && s.open.length ? { g: 'mines', i, a: 'out' } : null }
        : { x: 4.4, y: 3.3, w: 2.76, h: 1.3, title: t('START'), sub: t('bet {0}', coins(this.chip)), center: true, fill: '#d81f5a', action: { g: 'mines', i, a: 'start', money: true } }];
  }

  draw_poker(i) {
    const s = this.s.poker?.[i]; if (!s) return null;
    const W = 7.6, play = s.phase === 'draw', mine = play && s.by === this.me, over = s.phase === 'over', hand = s.cards.length ? pokerHand(s.cards) : -1;
    const text = mine ? t('Press the cards you want to keep') : play ? t('{0} is playing', this.who(s.by)) : over ? (s.win ? t('{0} wins {1}', this.who(s.by), coins(s.win)) : t('Nothing this time')) : t('Five cards. Keep the good ones, change the rest once');
    return [...this.head(t('VIDEO POKER'), text, W, over ? (s.win ? GREEN : '#fff') : '#fff'),
      ...POKER.flatMap(([name, pay], k) => this.row(5, 0.66 + k * 0.262, 2.4, 0.25, t(name), '×' + pay, hand === k ? GREEN : '#fff', hand === k)),
      ...[0, 1, 2, 3, 4].map(k => ({ x: 0.2 + k * 0.94, y: 2.42, w: 0.88, h: 0.5, title: s.keep.includes(k) ? t('KEPT') : mine ? t('KEEP') : '', center: true, on: s.keep.includes(k) && play, off: !mine, action: mine ? { g: 'poker', i, a: 'keep', k } : null })),
      ...(mine ? [0, 1, 2, 3, 4].map(k => ({ x: 0.2 + k * 0.94, y: 0.7, w: 0.88, h: 1.62, title: '', action: { g: 'poker', i, a: 'keep', k } })) : []),
      { key: [s.cards, s.keep], art: (g) => (s.cards.length ? s.cards : [-1, -1, -1, -1, -1]).forEach((c, k) => drawCard(g, c, 0.24 + k * 0.94, play && s.keep.includes(k) ? 0.76 : 0.94, 0.8)) },
      ...this.chips(0.2, 3.1, 4.6),
      mine ? { x: 5, y: 3.1, w: 2.4, h: 0.5, title: t(s.keep.length === 5 ? 'KEEP ALL' : 'CHANGE THE REST'), center: true, fill: GO, action: { g: 'poker', i, a: 'draw' } }
        : { x: 5, y: 3.1, w: 2.4, h: 0.5, title: `${t('DEAL')}  ${short(this.chip)}`, center: true, off: play, fill: play ? '' : '#b98a24', action: play ? null : { g: 'poker', i, a: 'deal', money: true } }];
  }

  // What the evening really cost: written down by the room, nothing left out
  draw_stats() {
    const list = Object.entries(this.game.stat || {}).sort((a, b) => b[1][0] - a[1][0]), bet = list.reduce((n, [, v]) => n + v[0], 0), won = list.reduce((n, [, v]) => n + v[1], 0), net = won - bet;
    const signed = (n) => (n > 0 ? '+' : '') + coins(n), box = (name, v, x, color) => [{ x, y: 0.7, w: 2.35, h: 0.86, title: '' }, { text: name, x: x + 0.12, y: 0.87, w: 2.1, size: 0.19, color: MUTE }, { text: v, x: x + 0.12, y: 1.26, w: 2.1, size: 0.38, color, weight: 700 }];
    return [...this.head(t('YOUR GAMES'), t('Since you entered this room'), 7.6, MUTE),
      ...box(t('Bet'), coins(bet), 0.2, '#fff'), ...box(t('Came back'), coins(won), 2.63, '#fff'), ...box(t('Result'), signed(net), 5.06, net > 0 ? GREEN : net < 0 ? REDC : '#fff'),
      ...(list.length ? list.slice(0, 10).flatMap(([game, [b, w]], i) => this.row(0.2 + (i % 2) * 3.65, 1.68 + Math.floor(i / 2) * 0.32, 3.55, 0.3, t(game), signed(w - b), w > b ? GREEN : w < b ? REDC : '#fff')) : [{ text: t('Nothing played yet'), x: 0.2, y: 2.3, w: 7.2, size: 0.3, align: 'center', color: MUTE }]),
      { text: t('Every game keeps a little. Play long enough and the house wins.'), x: 0.2, y: 3.48, w: 7.2, size: 0.23, align: 'center', color: GOLD }];
  }

  draw_odds() {
    return [...this.head(t('HOW FAIR IS IT?'), t('Of 100 coins this many come back'), 7.6, MUTE),
      ...Object.entries(BACK_PCT).flatMap(([game, v], i) => this.row(0.2 + (i % 2) * 3.65, 0.72 + Math.floor(i / 2) * 0.44, 3.55, 0.4, t(game), v.toLocaleString(document.documentElement.lang || 'en'))),
      { text: t('On average, over many rounds. Blackjack and poker: when you play well.'), x: 0.2, y: 3.5, w: 7.2, size: 0.22, align: 'center', color: MUTE }];
  }

  // ---------- shop, cases, cashier ----------
  picture(g, id, x, y, w, h) {
    const p = this.art[id], it = ITEMS[id];
    if (it.slot === 'trail') { const l = g.createLinearGradient(x, 0, x + w, 0); if (it.c === 'rainbow') for (let k = 0; k <= 6; k++) l.addColorStop(k / 6, `hsl(${k * 55},100%,62%)`); else { l.addColorStop(0, it.c + '00'); l.addColorStop(1, it.c); } g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(-0.35); g.translate(-x - w / 2, 0); g.fillStyle = l; g.fillRect(x + w * 0.05, -0.035, w * 0.9, 0.07); g.restore(); return; }
    if (it.slot === 'boom') { // sparks flying apart
      const X = x + w / 2, Y = y + h / 2, m = Math.min(w, h); let h0 = 7;
      for (let i = 0; i < 34; i++) { h0 = h0 * 16807 % 2147483647; const a = i * 2.4, r = (0.06 + (h0 % 100) / 100 * 0.42) * m, R = (0.018 + (h0 % 7) * 0.007) * m; g.fillStyle = id === 'b_rainbow' ? `hsl(${i * 41 % 360},100%,62%)` : id === 'b_confetti' ? ['#ff5d8f', '#ffd23f', '#4ab8ff', '#7dff9a', '#b57cff'][i % 5] : i % 4 ? it.c : '#ffffff'; g.beginPath(); g.arc(X + Math.cos(a) * r, Y + Math.sin(a) * r, R, 0, 7); g.fill(); }
      return;
    }
    if (!p) { if (!this.queue.includes(id)) this.queue.push(id); return label(g, '…', x + w / 2, y + h / 2, 0.3, MUTE); }
    const k = Math.min(w / p.width, h / p.height); g.drawImage(p, x + (w - p.width * k) / 2, y + (h - p.height * k) / 2, p.width * k, p.height * k);
  }
  draw_shop() {
    const w = wallet(), all = itemsOf(this.tab), pages = Math.ceil(all.length / 16), page = this.page % pages, list = all.slice(page * 16, page * 16 + 16), sel = ITEMS[this.sel], per = 8, cw = 1.62, ch = list.length > 8 ? 1.62 : 2.4, own = sel && w.own.includes(this.sel), on = sel && w.wear[sel.slot] === this.sel;
    const place = (i) => [0.25 + (i % per) * cw, 1.44 + Math.floor(i / per) * (ch + 0.08)];
    return [{ text: t('SHOP'), x: 0.25, y: 0.46, w: 1.9, size: 0.5, color: GOLD, weight: 700 }, ...Object.entries(SLOTS).map(([k, name], i) => ({ x: 2.3 + (i % 6) * 1.45, y: 0.16 + Math.floor(i / 6) * 0.6, w: 1.39, h: 0.54, title: t(name), center: true, on: this.tab === k, action: { tab: k } })), { text: `${coins(w.coins)} ${t('coins')}`, x: 11.05, y: 0.44, w: 2.12, size: 0.36, align: 'right', color: '#ffdc8a' },
      ...list.map((id, i) => { const [x, y] = place(i); return { x, y, w: cw - 0.08, h: ch, title: '', on: this.sel === id, accent: RARITY[ITEMS[id].r].color, action: { sel: id } }; }),
      { key: [w.own.length, w.wear, list.map(id => !!this.art[id])], art: (g) => list.forEach((id, i) => {
        const it = ITEMS[id], [X, Y] = place(i), W = cw - 0.08, has = w.own.includes(id), wear = w.wear[it.slot] === id;
        this.picture(g, id, X + 0.1, Y + 0.12, W - 0.2, ch - 0.68); g.fillStyle = RARITY[it.r].color; g.fillRect(X + 0.12, Y + ch - 0.5, W - 0.24, 0.035);
        const name = t(it.name); let size = 0.19; g.font = `600 ${size}px ${FONT}`; size *= Math.min(1, (W - 0.12) / g.measureText(name).width);
        label(g, name, X + W / 2, Y + ch - 0.34, size); label(g, wear ? t('Wearing') : has ? t('Yours') : coins(it.price), X + W / 2, Y + ch - 0.13, 0.18, wear ? GREEN : has ? '#9fd0ff' : GOLD);
      }) },
      ...(pages > 1 ? [{ x: 0.3, y: 5.2, w: 1.9, h: 0.72, title: `${page + 1} / ${pages}  ▶`, center: true, action: { page: page + 1 } }] : []),
      ...(sel ? [{ text: `${t(sel.name)}  ·  ${t(RARITY[sel.r].name)}`, x: 2.5, y: 5.56, w: 6.5, size: 0.34, color: RARITY[sel.r].color }, own ? { x: 9.3, y: 5.2, w: 3.8, h: 0.72, title: t(on ? 'TAKE OFF' : 'WEAR'), center: true, fill: on ? '#5a4650' : GO, action: { g: 'shop', a: 'wear', k: sel.slot, id: on ? '' : this.sel } }
        : { x: 9.3, y: 5.2, w: 3.8, h: 0.72, title: `${t('BUY')}  ${coins(sel.price)}`, center: true, off: w.coins < sel.price, fill: w.coins < sel.price ? '' : GO, action: w.coins < sel.price ? null : { g: 'shop', a: 'buy', id: this.sel } }]
        : [{ text: this.tab === 'dance' ? keyed(t('Try one on the figure next to the gate. In the room you dance with H'), t) : t('Press something to try it on. The figure next to the gate shows it.'), x: 2.5, y: 5.56, w: 10.4, size: 0.3, color: MUTE }])];
  }

  draw_case() {
    const s = this.s.case; if (!s) return null;
    const left = this.left('case'), k = s.item ? 1 - left / CASE_MS : 1, busy = left > 0, it = ITEMS[s.item], W = 10.4;
    const strip = (i) => { if (i === 42) return s.item; const pool = Object.keys(ITEMS).filter(id => CASES[s.id].slots.includes(ITEMS[id].slot)), h = Math.abs(Math.sin(i * 127.1 + s.seed) * 43758.5) % 1, rare = h < 0.62 ? 0 : h < 0.88 ? 1 : h < 0.97 ? 2 : 3, list = pool.filter(id => ITEMS[id].r === rare); return list[Math.floor(h * 9973) % list.length]; };
    return [...this.head(t('CASES'), !it ? t('Rare things for less, with luck') : busy ? t('{0} opens a case', this.who(s.by)) : `${this.who(s.by)}: ${t(it.name)}${s.again ? `  ·  ${t('already owned, coins back')}` : ''}`, W, it && !busy ? RARITY[it.r].color : '#fff'),
      { key: Object.keys(this.art).length, art: (g) => {
        g.fillStyle = '#120d16'; g.beginPath(); g.roundRect(0.25, 0.7, 9.9, 1.9, 0.1); g.fill();
        if (!it) return label(g, '🎁', W / 2, 1.68, 1.1);
        g.save(); g.clip(); const pos = 42 * ease(Math.min(1, k * 1.08)) ** 1 + ((s.seed % 70) / 100 - 0.35) * (k < 1 ? 1 : Math.max(0, 1 - (this.since('case') - s.left) / 400));
        for (let i = Math.max(0, Math.floor(pos) - 3); i < pos + 4; i++) { const id = strip(i), x = W / 2 + (i - pos) * 1.86 - 0.88; g.fillStyle = RARITY[ITEMS[id].r].color + '33'; g.fillRect(x, 0.82, 1.76, 1.66); g.fillStyle = RARITY[ITEMS[id].r].color; g.fillRect(x, 2.4, 1.76, 0.08); this.picture(g, id, x + 0.15, 0.9, 1.46, 1.1); label(g, t(ITEMS[id].name), x + 0.88, 2.2, 0.17); }
        g.restore(); g.fillStyle = GOLD; g.fillRect(W / 2 - 0.025, 0.66, 0.05, 1.98);
      } },
      ...Object.entries(CASES).map(([id, c], i) => ({ x: 0.25 + i * 1.99, y: 2.85, w: 1.92, h: 1.3, title: t(c.name), sub: `${coins(c.price)} ${t('coins')}`, center: true, off: busy, fill: busy ? '' : ['#2a5fb5', '#6a257d', '#2a7d5f', '#b5472a', '#a87c2a'][i], ink: busy ? '' : '#fff', action: busy ? null : { g: 'case', id } })),
      { text: t('Legendary: {0}%, VIP Case {1}%. Doubles give {2}% of the price back.', 2.5, 14, 40), x: 0.3, y: 4.47, w: 9.8, size: 0.24, color: MUTE, align: 'center' }];
  }

  draw_cashier() {
    return [{ text: 'CASINO', x: 0.4, y: 0.85, w: 13.2, size: 1.2, align: 'center', color: '#ffdc8a', weight: 700 }, { text: t('Play money only. You earn it by playing:'), x: 0.4, y: 1.75, w: 13.2, size: 0.36, align: 'center' },
      { text: t('Kill {0}  ·  Match {1}, won {2}  ·  Course {3} – {4}  ·  Aim round up to {5}', PAY.kill, PAY.match, PAY.match + PAY.win, 95, 360, PAY.aim), x: 0.4, y: 2.3, w: 13.2, size: 0.34, align: 'center', color: GOLD },
      { x: 4, y: 2.85, w: 6, h: 1.15, title: t('HELP ME OUT'), sub: t('{0} coins when you have less than {1}', HELP.coins, HELP.below), center: true, fill: '#6a257d', ink: '#fff', action: { g: 'help' } }];
  }
  draw_rich() {
    const list = (this.game.room?.players || []).filter(p => !p.bot).sort((a, b) => b.coins - a.coins).slice(0, 8);
    const mine = this.game.purse ?? wallet().coins, gift = this.gift, to = list.find(p => p.id === gift.to && p.id !== this.me), n = Math.min(gift.n, mine), ok = to && n > 0;
    return [{ text: t('RICHEST PLAYERS'), x: 0.35, y: 0.4, w: 8, size: 0.44, color: GOLD, weight: 700 },
      ...list.flatMap((p, i) => [
        ...(p.id === this.me ? [] : [{ x: 0.25, y: 0.72 + i * 0.36, w: 8.5, h: 0.34, title: '', on: to === p, action: { gift: { to: to === p ? 0 : p.id } } }]),
        { text: `${i + 1}  ${p.name}`, x: 0.4, y: 0.9 + i * 0.36, w: 5, size: 0.27, color: p.color }, { text: coins(p.coins || 0), x: 5.4, y: 0.9 + i * 0.36, w: 3.2, size: 0.27, align: 'right' }]),
      { text: to ? t('Coins for {0}: {1}', to.name, coins(n)) : t('Want to give a friend coins? Press the name.'), x: 0.35, y: 3.83, w: 8.3, size: 0.27, color: to ? '#ffffff' : MUTE },
      ...(to ? [...[100, 500, 1000, 5000].map((v, i) => ({ x: 0.25 + i * 1.13, y: 4.1, w: 1.06, h: 0.65, title: `+${short(v)}`, center: true, off: n + v > mine, action: n + v > mine ? null : { gift: { n: n + v } } })),
        { x: 4.8, y: 4.1, w: 1.3, h: 0.65, title: t('CLEAR'), center: true, off: !n, action: n ? { gift: { n: 0 } } : null },
        { x: 6.2, y: 4.1, w: 2.55, h: 0.65, title: t('SEND'), center: true, off: !ok, fill: ok ? GO : '', action: ok ? { g: 'send', id: to.id, n } : null }] : [])];
  }

  // ---------- what stands on the tables ----------
  layCards(k, list) { // [card, x, z] seen from the players' side
    const [tx, tz] = TABLES[k === 'bj' ? 'blackjack' : k], pos = [], uv = [], idx = [], w = 0.13, h = 0.182;
    list.forEach(([c, x, z], i) => { const n = c < 0 ? 52 : c, u = (n % 13) / 13, v = 1 - Math.floor(n / 13) / 5, y = 1.03 + i * 0.0015; for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { pos.push(tx - x - a * w, y, tz + z + b * h); uv.push(u + (a + 1) / 26, v - (1 - b) / 10); } idx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2); });
    const g = this.cards[k].geometry; g.dispose();
    const next = new THREE.BufferGeometry(); next.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); next.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); next.setIndex(idx.flatMap((_, i) => (i % 3 ? [] : [idx[i], idx[i + 2], idx[i + 1]])));
    this.cards[k].geometry = next; this.cards[k].visible = list.length > 0; this.cards[k].material.side = THREE.DoubleSide;
  }
  layBj(n = 2) { const s = this.s.bj, seats = Object.values(s.seats); this.layCards('bj', [...s.dealer.slice(0, s.phase === 'show' ? n : 2).map((c, i) => [c, -0.25 + i * 0.29, 0.42]), ...seats.flatMap((x, k) => x.cards.map((c, i) => [c, (k - (seats.length - 1) / 2) * 1 - 0.1 + i * 0.15, -0.55 + i * 0.03]))]); }
  layBaccarat(n = 9) { const s = this.s.baccarat, open = s.phase === 'play' || s.phase === 'show'; if (s.phase === 'play') n = 1 + Math.floor(this.since('baccarat') / 750); this.layCards('baccarat', open ? [...s.out.p.filter((_, i) => i * 2 < n).map((c, i) => [c, -1.3 + i * 0.3, -0.1]), ...s.out.b.filter((_, i) => i * 2 + 1 < n).map((c, i) => [c, 0.7 + i * 0.3, -0.1])] : []); }
  startReels(i, s, at) { this.reels[i].forEach((m, k) => { const stops = STRIP.map((v, n) => (v === s.s[k] ? n : -1)).filter(n => n >= 0), stop = this.reelAngle(stops[(s.by + k) % stops.length]); m.from = ((m.rotation.z % PI2) + PI2) % PI2; m.to = stop - PI2 * (4 + k * 2); while (m.to > m.from - PI2 * 3) m.to -= PI2; m.at = at; m.ms = 1300 + k * 650; }); }

  dressModel() {
    const w = { ...wallet().wear }; if (this.sel) w[ITEMS[this.sel].slot] = this.sel;
    this.model.setLook('', '#e4e2dc', w);
    // the pet next to it, and the dance you look at
    if (this.pet?.id !== w.pet) { this.pet?.remove(); this.pet = w.pet ? new Pet(this.root, w.pet) : null; if (this.pet) this.pet.mesh.scale.setScalar(1.5); }
    const dance = this.tab === 'dance' && this.sel;
    if (this.dancing !== dance) { this.dancing = dance; if (dance) { this.model.hold('hands'); this.model.dance(dance); } else { this.model.stopDance(); this.model.hold('arms', 'ak47'); } }
    dressGun(this.gun, w.skin, '');
    dressGun(this.knife, w.knife, '');
    this.knife.visible = this.tab === 'knife'; this.gun.visible = !this.knife.visible;
  }
  // Pictures of the things on the screens, one at a time and only of what somebody looks at
  takePicture(now) {
    if (!this.queue.length) { if (this.fresh) { this.fresh = false; this.draw(['shop', 'case']); } return; }
    if (now - (this.pictureAt || 0) < 40) return;
    this.pictureAt = now;
    const id = this.queue.shift(), it = ITEMS[id], wear = { [it.slot]: id };
    const s = this.studio ??= (() => {
      const only = (yes) => { const m = WeaponMeshBuilder.createWeaponMesh('ak47', WEAPON_DEFINITIONS.ak47); m.children = m.children.filter(o => yes(o.name)); return m; };
      const hands = only(n => n === 'glove' || n === 'off'), left = hands.children.find(o => o.name === 'off');
      left.children = left.children.filter(o => o.name === 'glove');
      const doll = new Rig(new THREE.Scene(), '', '#aeb4bd'); doll.root.visible = true; doll.hold('hands'); doll.label.removeFromParent();
      return { ...photoStudio(this.game.app.renderer, 256, 160), gun: only(n => !['glove', 'sleeve', 'off', 'muzzleFlash'].includes(n)), hands, knife: bareKnife(), doll };
    })();
    if (it.slot === 'skin') { dressGun(s.gun, id); this.art[id] = s.snap(s.gun); }
    else if (it.slot === 'knife') { dressGun(s.knife, id); this.art[id] = s.snap(s.knife); }
    else if (it.slot === 'glove') { dressGun(s.hands, '', id); this.art[id] = s.snap(s.hands, [2, 1.2, -1.6], 0.12); }
    else if (it.slot === 'pet') { const m = new THREE.Mesh(petShape(id), BODY_MAT); this.art[id] = s.snap(m, [-1.5, 0.9, -2.6], 0.1); }
    else if (it.slot === 'dance') { // a moment in the middle of it
      const d = s.doll; d.setLook('', '#ff8a5c', {}); d.dance(id);
      for (let i = 0; i < ({ d_flip: 45, d_float: 70, d_zeybek: 22, d_floss: 34 }[id] || 40); i++) d.moveDance(0, 0, 0, 0, 1 / 60);
      const scene = d.root.parent; d.root.position.set(0, 0, 0); this.art[id] = s.snap(d.root, [-1.1, 0.3, -2.6], 0.1); d.stopDance(); d.pose(0, 0, 0, 0, 0, 0); scene?.add(d.root);
    } else {
      const d = s.doll, head = it.slot === 'hat' || it.slot === 'face' || it.slot === 'char';
      d.setLook('', '#aeb4bd', wear);
      const o = it.slot === 'hat' ? d.extra.hat : head ? d.head : it.slot === 'back' ? d.extra.back : d.body, home = o.parent, pos = o.position.clone();
      this.art[id] = s.snap(o, it.slot === 'back' ? [1.3, 0.6, 2.6] : [-1.1, 0.5, -2.6], 0.1);
      home?.add(o); o.position.copy(pos);
    }
    this.fresh = true;
    if (this.queue.length % 8 === 0) this.draw(['shop', 'case']);
  }

  // Loads the casino bit by bit while you are still in the hall, so walking in does not stutter
  warmUp(now) {
    if (now - (this.warmAt || now - 60) < 60) return;
    this.warmAt = now;
    const renderer = this.game.app.renderer;
    if (!this.warm) {
      this.warm = new Set();
      this.root.traverse(o => { for (const m of [o.material].flat()) if (m?.map && !this.boards.some(b => b.tex === m.map)) this.warm.add(m.map); });
    }
    const [map] = this.warm, [n] = this.stale;
    if (map) { this.warm.delete(map); renderer.initTexture(map); }
    else if (n && Object.keys(this.s).length > 10 && !this.warmed) { this.stale.delete(n); this.draw([n], true); renderer.initTexture(this.b[n].tex); if (!this.stale.size) this.warmed = true; }
  }

  // ---------- every frame ----------
  update(now, delta, camera) {
    if (!this.shown) return this.warmUp(now);
    if (this.stale.size) { const [n] = this.stale; this.stale.delete(n); this.draw([n]); } // one per frame
    this.takePicture(now);
    this.frame = (this.frame || 0) + 1;
    const s = this.s, live = { crash: s.crash?.phase === 'run', plinko: this.balls.length > 0, case: this.left('case') > 0 || this.since('case') < (s.case?.left || 0) + 700, bj: s.bj?.phase === 'show', baccarat: s.baccarat?.phase === 'play' };
    camera.getWorldDirection(_d);
    for (const n in this.b) { // only screens in front of you, fast ones 30 times a second (10 from far away)
      const slow = n.startsWith('slot') || (s[n]?.phase && s[n].phase !== 'idle'), far = Math.hypot(this.b[n].x - camera.position.x, this.b[n].z - camera.position.z) > 22, gap = live[n] ? (far ? 100 : 33) : slow ? 250 : 0;
      if (!gap || now - (this.painted[n] || 0) < gap) continue;
      const b = this.b[n];
      if ((b.x - camera.position.x) * _d.x + (b.z - camera.position.z) * _d.z > -2) this.draw([n]);
    }
    this.turnThings(now, delta);
  }

  turnThings(now, delta) {
    const s = this.s, tick = (k, n, at, v = 0.8) => { if (this['n' + k] !== n) { this['n' + k] = n; this.hear('tick', at, v); } };
    // roulette: the wheel always turns slowly, the ball runs against it
    this.spinner.rotation.y += delta * 0.7;
    if (s.roulette) {
      const { phase, out } = s.roulette, k = phase === 'play' ? (now - this.rouletteAt) / (ROUNDS.roulette.play - 700) : 1;
      this.ball.visible = out !== null && out !== undefined;
      if (this.ball.visible) { const e = ease(k), a = POCKETS.indexOf(out) / 37 * PI2 - this.spinner.rotation.y - (1 - e) * PI2 * 7, fall = Math.min(1, Math.max(0, (k - 0.62) / 0.38)), r = 0.95 - fall * 0.27; this.ball.position.set(Math.sin(a) * r, 0.14 + (k > 0.62 && k < 1 ? Math.abs(Math.sin(k * 60)) * 0.06 * (1 - fall) : 0) - fall * 0.015, -Math.cos(a) * r); if (k < 1) tick('ball', Math.floor(a * 3), TABLES.roulette, 0.5); }
    }
    if (s.wheel) {
      const { phase, out } = s.wheel, k = phase === 'play' ? (now - this.wheelAt) / (ROUNDS.wheel.play - 500) : 1;
      if (out !== null && out !== undefined) { const a = out / 50 * PI2 + PI2 * 5 * ease(k) - PI2 * 5; this.lucky.rotation.z = a; if (k < 1) tick('field', Math.floor(a / PI2 * 50), [11.2, CZ.z1]); }
    }
    if (s.horses) {
      const { phase, out } = s.horses, k = phase === 'play' ? Math.min(1, (now - this.horsesAt) / (ROUNDS.horses.play - 500)) : phase === 'show' ? 1 : 0;
      this.runners.forEach((m, i) => {
        const hop = k && k < 1 ? Math.sin(now / 55 + i * 2) * 0.05 : 0, b = this.b.horses;
        m.position.x = 4.67 + (k ? horseAt(out, i, k) : 0) * 9.6 - b.w / 2; m.position.y = b.h / 2 - 1.07 - i * 0.7 - hop; m.rotation.z = -hop * 1.2;
      });
    }
    if (s.dice?.out) {
      const k = s.dice.phase === 'play' ? Math.min(1, (now - this.diceAt) / (ROUNDS.dice.play - 600)) : 1;
      this.dice.forEach((m, i) => {
        _q.setFromUnitVectors(SIDE[F.indexOf(s.dice.out[i])], UP); m.quaternion.setFromAxisAngle(UP, 0.4 + i * 0.9).multiply(_q);
        if (k < 1) { _q.setFromAxisAngle(_a.set(0.6, 0.2, i ? 0.8 : -0.8).normalize(), (1 - ease(k)) * 24); m.quaternion.premultiply(_q); }
        m.position.y = 1.17 + Math.abs(Math.sin(ease(k) * Math.PI * 4)) * (1 - k) * 0.9; m.position.z = TABLES.dice[1] - 0.1 + (1 - ease(k)) * -0.6;
      });
    }
    if (s.duel) { const k = s.duel.phase === 'flip' ? Math.min(1, 1 - this.left('duel') / 3600) : 1, flat = s.duel.phase === 'open' || s.duel.phase === 'idle' ? 0 : s.duel.out; this.coin.rotation.x = (flat ? Math.PI : 0) + ease(k) * PI2 * 7; this.coin.position.y = 1.09 + Math.sin(Math.min(1, k * 1.1) * Math.PI) * 1.6 * (k < 0.91 ? 1 : 0); }
    this.reels.forEach((row) => row.forEach((m) => { if (!m.at) return; const k = (now - m.at) / m.ms; if (k >= 1) { m.rotation.z = m.to; m.at = 0; { m.getWorldPosition(_a); this.hear('reel', [_a.x, _a.z], 0.6); } } else m.rotation.z = m.from + (m.to - m.from) * (k < 0.8 ? k * 1.12 : 0.896 + 0.104 * ease((k - 0.8) / 0.2)); }));
    if (s.bj?.phase === 'show') { const n = 2 + Math.floor(Math.max(0, now - this.dealt - 300) / 700); if (n !== this.bjN) { this.bjN = n; this.layBj(n); if (n > 2 && n <= s.bj.dealer.length) this.hear('card', TABLES.blackjack); } } else this.bjN = 0;
    if (s.baccarat?.phase === 'play') { const n = Math.floor(this.since('baccarat') / 750); if (n !== this.bacN) { this.bacN = n; this.layBaccarat(); if (n < s.baccarat.out.p.length + s.baccarat.out.b.length) this.hear('card', TABLES.baccarat); } }
    const turn = now * 0.0006;
    if (this.dancing) this.model.moveDance(LOOK.x, 0.3, LOOK.z, Math.PI * 0.62, delta); else this.model.pose(LOOK.x, 0.3, LOOK.z, turn, 0, delta);
    if (this.pet) this.pet.stand(LOOK.x - 0.85, 0.3, LOOK.z + 0.55, turn, delta);
    this.gunSpin.rotation.y = -turn * 1.3;
    if (s.case?.item && this.left('case') > 0) tick('case', Math.floor(42 * ease(Math.min(1, (1 - this.left('case') / CASE_MS) * 1.08))), [CZ.x, 46.5], 0.9);
  }

  dispose() {
    this.studio?.close();
    this.root.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) m?.map?.dispose(); });
  }
}
const _d = new THREE.Vector3(), _a = new THREE.Vector3(), _q = new THREE.Quaternion();
