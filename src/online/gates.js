// The two gates in the south wall of the hall: a red carpet into the casino, neon into the game room.
// Behind a closed door nothing is drawn; doors open as soon as somebody comes near.
import * as THREE from 'three';
import { GATE, CZ } from '../../shared/casino.mjs';
import { inArcade } from '../../shared/arcade.mjs';
import { Board, FONT } from './boards.js';
import { bake, pools, canvasTexture } from './world.js';
import { soundManager } from '../audio/SoundEngine.js';
import { t } from '../core/i18n.js';

const { x: GX, w: GW, h: GH } = GATE, FRONT = 24, TAU = Math.PI * 2, OPEN_AT = 7;
const basic = (o) => new THREE.MeshBasicMaterial(o);
const cyl = (a, b, h, n = 24) => new THREE.CylinderGeometry(a, b, h, n), cube = (w, h, d) => new THREE.BoxGeometry(w, h, d), ball = (r, n = 14) => new THREE.SphereGeometry(r, n, n * 0.7 | 0);
const CYAN = 0x2fe6ff, PINK = 0xff3da6, GOLD = 0xd9a441, GLOW = 0xffdf9e;
export const pinShape = (k = 1) => new THREE.LatheGeometry([[0, 0], [0.052, 0], [0.058, 0.02], [0.108, 0.16], [0.112, 0.2], [0.1, 0.28], [0.052, 0.44], [0.046, 0.5], [0.056, 0.58], [0.064, 0.63], [0.054, 0.69], [0.03, 0.72], [0, 0.73]].map(([x, y]) => new THREE.Vector2(x * k, y * k)), 18);
export const pinParts = (k = 1) => [[pinShape(k), 0xf6f4ee], ...[0.47, 0.525].map(y => [new THREE.TorusGeometry(0.047 * k, 0.012 * k, 6, 18).rotateX(Math.PI / 2).translate(0, y * k, 0), 0xe0342e])];
export const ballPicture = () => canvasTexture(512, 256, (g) => {
  g.fillStyle = '#d9702a'; g.fillRect(0, 0, 512, 256);
  g.fillStyle = 'rgba(90,35,5,.22)'; for (let i = 0; i < 2600; i++) g.fillRect((i * 97.3) % 512, (i * 53.7) % 256, 1.6, 1.6);
  g.strokeStyle = '#1d1512'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 128); g.lineTo(512, 128); for (const x of [0, 256, 512]) { g.moveTo(x, 0); g.lineTo(x, 256); } g.stroke();
  for (const x of [128, 384]) { g.beginPath(); g.ellipse(x, 128, 58, 92, 0, 0, TAU); g.stroke(); }
});

// A person in a suit in front of the door
function bouncer(put, x, z, skin) {
  put(new THREE.CapsuleGeometry(0.24, 0.44, 4, 16).scale(1, 1, 0.66), 0x15161b, x, 1.28, z); put(cyl(0.2, 0.22, 0.9).scale(1, 1, 0.7), 0x101116, x, 0.46, z);
  put(new THREE.ConeGeometry(0.09, 0.34, 3).rotateX(Math.PI).scale(1, 1, 0.4), 0xf2f0ea, x, 1.42, z - 0.145); put(cube(0.035, 0.26, 0.02), 0xa3142a, x, 1.4, z - 0.185);
  put(ball(0.125).scale(0.92, 1.12, 1), skin, x, 1.8, z); put(cube(0.2, 0.05, 0.05), 0x08090c, x, 1.825, z - 0.11); put(new THREE.SphereGeometry(0.13, 14, 9, 0, TAU, 0, 1.3), 0x17120f, x, 1.83, z + 0.015);
  for (const k of [-1, 1]) { put(new THREE.CapsuleGeometry(0.068, 0.36, 3, 10).rotateZ(0.2 * k), 0x15161b, x + 0.3 * k, 1.3, z); put(new THREE.CapsuleGeometry(0.06, 0.2, 3, 10).rotateZ(1.25 * k), 0x15161b, x + 0.2 * k, 1.03, z - 0.13); put(ball(0.06), skin, x + 0.07 * k, 1, z - 0.18); put(cube(0.12, 0.08, 0.28), 0x08080a, x + 0.11 * k, 0.04, z - 0.05); }
}

// Everything around the casino door that stands still
function casinoFront() {
  const list = [], put = (g, hex, x, y, z, glow) => list.push([g.translate(x, y, z), hex, false, glow]);
  for (const k of [-1, 1]) {
    const x = GX + k * 2.36, z = FRONT - 0.5;
    put(cyl(0.3, 0.3, 4.3, 32), 0x8a1f34, x, 2.55, z);
    for (const [y, r, h] of [[0.14, 0.52, 0.28], [0.36, 0.43, 0.16], [0.5, 0.36, 0.12], [4.62, 0.36, 0.12], [4.76, 0.44, 0.16], [4.9, 0.5, 0.12]]) put(cyl(r, r, h, 32), GOLD, x, y, z);
    for (const y of [0.62, 1.6, 2.6, 3.6, 4.5]) put(cyl(0.312, 0.312, 0.06, 32), GLOW, x, y, z, true);
    put(cube(0.14, GH, 0.6), GOLD, GX + k * (GW / 2 + 0.05), GH / 2, FRONT + 0.2); put(cube(0.05, GH, 0.03), GLOW, GX + k * (GW / 2 + 0.05), GH / 2, FRONT - 0.12, true);
    bouncer(put, GX + k * 2.3, FRONT - 1.7, k < 0 ? 0xd9a883 : 0x8d5b3c);
    // golden posts with a rope along the carpet
    const posts = [1.9, 3.9, 5.9, 7.9].map(d => FRONT - d - 0.6);
    for (const pz of posts) { put(cyl(0.17, 0.2, 0.05), GOLD, GX + k * 1.62, 0.025, pz); put(cyl(0.028, 0.028, 0.95, 12), 0xe8b95a, GX + k * 1.62, 0.5, pz); put(ball(0.062), 0xffd98a, GX + k * 1.62, 1, pz); }
    for (let i = 0; i < 3; i++) put(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.88, posts[i]), new THREE.Vector3(0, 0.36, (posts[i] + posts[i + 1]) / 2), new THREE.Vector3(0, 0.88, posts[i + 1])), 14, 0.032, 8), 0xb01c33, GX + k * 1.62, 0, 0);
  }
  put(cube(5.7, 0.22, 1.1), 0x7a1a2c, GX, 5.07, FRONT - 0.5); for (const y of [4.98, 5.18]) put(cube(5.8, 0.06, 1.16), GOLD, GX, y, FRONT - 0.52); put(cube(3.74, 0.14, 0.6), GOLD, GX, GH + 0.05, FRONT + 0.2);
  put(cube(5.5, 1.86, 0.5), 0x4a0f1c, GX, 6.16, FRONT - 0.3); // the box of the sign
  for (const [y, h] of [[5.27, 0.1], [7.09, 0.1]]) put(cube(5.62, h, 0.62), GOLD, GX, y, FRONT - 0.32);
  for (const k of [-1, 1]) put(cube(0.1, 1.9, 0.62), GOLD, GX + k * 2.76, 6.18, FRONT - 0.32);
  // half a sun on top
  for (let i = 0; i < 13; i++) { const a = Math.PI * (i + 0.5) / 13; put(new THREE.CircleGeometry(1.75, 2, a - Math.PI / 26, Math.PI / 13).rotateY(Math.PI), i % 2 ? 0x8a1f34 : 0xe0a93f, GX, 7.15, FRONT - 0.2, true); }
  put(new THREE.TorusGeometry(1.75, 0.07, 10, 40, Math.PI), GOLD, GX, 7.15, FRONT - 0.24); put(new THREE.CircleGeometry(0.74, 28, 0, Math.PI).rotateY(Math.PI), 0x4a0f1c, GX, 7.15, FRONT - 0.23, true); put(new THREE.TorusGeometry(0.74, 0.045, 8, 28, Math.PI), GLOW, GX, 7.15, FRONT - 0.25, true);
  return new THREE.Mesh(bake(list), basic({ vertexColors: true }));
}

export class Gates {
  constructor(game) {
    this.game = game;
    const scene = this.scene = game.world.scene, front = this.front = new THREE.Group();
    this.k = [0, 0]; // how far casino and game room are open, 0…1
    scene.add(front);
    front.add(casinoFront());

    // ---------- casino: lamps running around the sign, carpet, wooden doors ----------
    const spots = [];
    for (let i = 0; i <= 18; i++) for (const y of [5.42, 6.93]) spots.push([GX - 2.6 + i * 5.2 / 18, y, FRONT - 0.58, y > 6 ? i : 40 - i]);
    for (let i = 1; i < 5; i++) for (const k of [-1, 1]) spots.push([GX + k * 2.6, 5.42 + i * 0.302, FRONT - 0.58, k > 0 ? 24 - i : 42 + i]);
    for (let i = 0; i <= 16; i++) { const a = Math.PI * i / 16; spots.push([GX + Math.cos(a) * 1.75, 7.15 + Math.sin(a) * 1.75, FRONT - 0.33, i]); }
    for (let i = 0; i < 12; i++) for (const k of [-1, 1]) spots.push([GX + k * (GW / 2 + 0.05), 0.35 + i * 0.36, FRONT - 0.16, i]);
    this.bulbs = [0, 1, 2].map(n => { const m = new THREE.Mesh(bake(spots.filter(s => s[3] % 3 === n).map(([x, y, z]) => [ball(0.055, 8).translate(x, y, z), 0xffffff, false, true])), basic({ vertexColors: true })); front.add(m); return m; });
    this.casinoSign = new Board(front, GX, 6.18, FRONT - 0.57, 5, 1.4, 'n', 150); this.casinoSign.dark = true;
    this.casinoSign.show({ accent: '#f0c24a', items: [{ art: (g) => {
      const l = g.createLinearGradient(0, 0, 0, 1.4); l.addColorStop(0, '#7a1628'); l.addColorStop(1, '#2e0812'); g.fillStyle = l; g.fillRect(0.02, 0.02, 4.96, 1.36);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#ffb020'; g.shadowBlur = 34; g.font = `700 1.05px ${FONT}`; g.fillStyle = '#ffe6ac'; for (let i = 0; i < 2; i++) g.fillText('CASINO', 2.5, 0.77);
      g.shadowBlur = 0; g.font = `0.42px ${FONT}`; ['♠', '♥', '♦', '♣'].forEach((s, i) => { g.fillStyle = i % 3 ? '#ff5a6e' : '#fff2d8'; g.fillText(s, [0.32, 0.32, 4.68, 4.68][i], [0.45, 0.97][i % 2]); });
    } }] });
    const crown = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6).rotateY(Math.PI), basic({ transparent: true, map: canvasTexture(256, 128, (g) => { g.font = `110px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffdc8a'; g.fillText('♛', 128, 72); }) }));
    crown.position.set(GX, 7.45, FRONT - 0.27); front.add(crown);
    const carpet = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 9.6).rotateX(-Math.PI / 2), basic({ map: canvasTexture(256, 910, (g, W, H) => {
      g.fillStyle = '#9c1429'; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(0,0,0,.09)'; for (let i = 0; i < 4000; i++) g.fillRect((i * 71.3) % W, (i * 131.7) % H, 2, 3);
      g.strokeStyle = '#e0b050'; g.lineWidth = 7; g.strokeRect(13, -20, W - 26, H + 40); g.lineWidth = 2; g.strokeRect(24, -20, W - 48, H + 40);
      g.fillStyle = 'rgba(224,176,80,.5)'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `70px ${FONT}`; ['♠', '♦', '♣', '♥'].forEach((s, i) => g.fillText(s, W / 2, 120 + i * 220));
    }) }));
    carpet.position.set(GX, 0.012, FRONT + 0.5 - 4.8); front.add(carpet);
    const wood = basic({ map: canvasTexture(256, 640, (g, W, H) => {
      const l = g.createLinearGradient(0, 0, W, 0); l.addColorStop(0, '#54131f'); l.addColorStop(0.5, '#7d2032'); l.addColorStop(1, '#54131f'); g.fillStyle = l; g.fillRect(0, 0, W, H);
      g.strokeStyle = '#d9a441'; g.lineWidth = 8; g.strokeRect(6, 6, W - 12, H - 12); g.lineWidth = 4; for (const [y, h] of [[34, 210], [270, 90], [386, 220]]) { g.strokeRect(34, y, W - 68, h); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(34, y, W - 68, h); }
      g.fillStyle = '#f0c868'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `100px ${FONT}`; g.fillText('♠', W / 2, 144); g.fillText('♦', W / 2, 500); g.font = `700 54px ${FONT}`; g.fillText('★', W / 2, 318);
    }) });
    const leaf = (hinge, way) => { // turns around its outer edge
      const o = new THREE.Group(), door = new THREE.Mesh(cube(GW / 2, GH, 0.08).translate(way * GW / 4, GH / 2, 0), wood);
      o.add(door, new THREE.Mesh(bake([-0.1, 0.1].flatMap(z => [[cyl(0.025, 0.025, 0.7, 10).translate(way * (GW / 2 - 0.16), 1.25, z), 0xf0c868], [ball(0.045).translate(way * (GW / 2 - 0.16), 1.62, z), 0xffe0a0], [ball(0.045).translate(way * (GW / 2 - 0.16), 0.88, z), 0xffe0a0]])), basic({ vertexColors: true })));
      o.position.set(hinge, 0, FRONT + 0.3); scene.add(o); return o;
    };
    this.wood = [leaf(GX - GW / 2, 1), leaf(GX + GW / 2, -1)];

    // ---------- game room: neon frames, a big pin and a big ball, glass doors ----------
    const P = -GX, list = [], put = (g, hex, x, y, z, glow) => list.push([g.translate(x, y, z), hex, false, glow]);
    for (const k of [-1, 1]) { put(cube(1.16, 5, 0.1), 0x14162e, P + k * (GW / 2 + 0.58), 2.5, FRONT - 0.03); put(cyl(0.62, 0.7, 0.42, 32), 0x1d2045, P + k * 2.42, 0.21, FRONT - 1.1); put(cyl(0.63, 0.63, 0.05, 32), k < 0 ? CYAN : PINK, P + k * 2.42, 0.4, FRONT - 1.1, true); }
    put(cube(5.96, 3.5, 0.1), 0x14162e, P, 6.15, FRONT - 0.03);
    for (const [g, hex] of pinParts(2.3)) put(g, hex, P + 2.42, 0.42, FRONT - 1.1);
    front.add(new THREE.Mesh(bake(list), basic({ vertexColors: true })));
    this.globe = new THREE.Mesh(new THREE.SphereGeometry(0.62, 32, 20), basic({ map: ballPicture() })); this.globe.position.set(P - 2.42, 1.06, FRONT - 1.1); front.add(this.globe);
    this.tubes = [0, 1, 2, 3].map(n => { // frames that light up one after the other
      const w = GW / 2 + 0.14 + n * 0.24, h = GH + 0.14 + n * 0.17, c = n % 2 ? PINK : CYAN, z = FRONT - 0.12, r = 0.035;
      const m = new THREE.Mesh(bake([[cyl(r, r, h, 8).translate(P - w, h / 2, z), c, false, true], [cyl(r, r, h, 8).translate(P + w, h / 2, z), c, false, true], [cyl(r, r, 2 * w, 8).rotateZ(Math.PI / 2).translate(P, h, z), c, false, true], ...[-1, 1].map(k => [ball(r * 1.05, 8).translate(P + k * w, h, z), c, false, true])]), basic({ vertexColors: true }));
      front.add(m); return m;
    });
    this.arcadeSign = new Board(front, P, 6.42, FRONT - 0.12, 5.7, 2.5, 'n', 140); this.arcadeSign.dark = true;
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 9.6).rotateX(-Math.PI / 2), basic({ map: canvasTexture(256, 910, (g, W, H) => {
      g.fillStyle = '#14122c'; g.fillRect(0, 0, W, H); g.lineWidth = 6; for (const [c, x] of [['#2fe6ff', 10], ['#ff3da6', 24]]) { g.strokeStyle = c; g.strokeRect(x, -20, W - 2 * x, H + 40); }
      for (let i = 0; i < 9; i++) { g.strokeStyle = i % 2 ? '#ff3da6' : '#2fe6ff'; g.lineWidth = 9; g.beginPath(); g.moveTo(66, 80 + i * 100); g.lineTo(W / 2, 40 + i * 100); g.lineTo(W - 66, 80 + i * 100); g.stroke(); }
    }) }));
    rug.position.set(P, 0.012, FRONT + 0.5 - 4.8); front.add(rug);
    const pane = basic({ map: canvasTexture(256, 640, (g, W, H) => {
      const l = g.createLinearGradient(0, 0, W, H); l.addColorStop(0, '#1c1f4a'); l.addColorStop(1, '#0e0f26'); g.fillStyle = l; g.fillRect(0, 0, W, H);
      g.lineWidth = 7; for (let i = 0; i < 6; i++) { g.strokeStyle = i % 2 ? '#ff3da6' : '#2fe6ff'; g.beginPath(); g.moveTo(0, 90 + i * 90); g.lineTo(W, 20 + i * 90); g.stroke(); } g.strokeStyle = '#8f98d8'; g.lineWidth = 10; g.strokeRect(5, 5, W - 10, H - 10);
    }) });
    this.glass = [-1, 1].map(k => { const m = new THREE.Mesh(cube(GW / 2, GH, 0.06), pane); m.position.set(P + k * GW / 4, GH / 2, FRONT + 0.25); m.home = m.position.x; m.way = k; scene.add(m); return m; });

    front.add(pools([[GX, 0.016, 19.5, 6, 11, 0xffb84a, 0.34], [GX, 3.1, FRONT - 0.13, 7, 7, 0xffa040, 0.2, true], [-GX, 0.016, 19.5, 6, 11, 0x7a5cff, 0.4], [-GX, 4, FRONT - 0.14, 8, 9, 0x5a4cff, 0.22, true]]));
    front.updateMatrixWorld(true);
    front.traverse(o => { if (o !== this.globe) o.matrixAutoUpdate = false; });
    this.doors = [...this.wood, ...this.glass];
    this.place();
  }

  place() {
    const [a, b] = this.k.map(k => k * k * (3 - 2 * k));
    this.wood[0].rotation.y = -a * 1.75; this.wood[1].rotation.y = a * 1.75;
    for (const m of this.glass) m.position.x = m.home + m.way * b * (GW / 2 - 0.02);
  }

  // What can be seen from here: { hall, casino, arcade }
  update(now, delta, camera, people) {
    const c = camera.position, near = (s) => people.some(p => Math.hypot(p.x - s * GX, p.z - FRONT) < OPEN_AT);
    [1, -1].forEach((s, i) => {
      const open = near(s), was = this.k[i];
      this.k[i] = Math.max(0, Math.min(1, was + (open ? 3 : -2) * delta));
      if (open && !was) soundManager.playAt({ x: s * GX, y: 1.5, z: FRONT }, 5, false, () => soundManager.playCasino(i ? 'slide' : 'door', 0.9));
    });
    this.place();
    const arcade = inArcade(c.x, c.z), casino = !arcade && c.z > CZ.z0 && Math.abs(c.x) < CZ.x + 0.3, hall = !arcade && !casino;
    const see = { hall: hall || this.k[+arcade] > 0, casino: casino || (hall && this.k[0] > 0), arcade: arcade || (hall && this.k[1] > 0) };
    this.front.visible = see.hall;
    this.wood.forEach(d => { d.visible = !arcade; }); this.glass.forEach(d => { d.visible = !casino; });
    if (!see.hall) return see;
    const step = Math.floor(now / 160) % 3;
    this.bulbs.forEach((m, i) => m.material.color.setHex(i === step ? 0xfff6dc : 0xc98a35));
    this.tubes.forEach((m, i) => m.material.color.setScalar(0.35 + 0.65 * Math.max(0, Math.sin(now / 420 - i * 0.9))));
    this.globe.rotation.y = now * 0.0006;
    const name = t('GAME ROOM'), lines = [t('BASKETBALL'), t('BOWLING'), t('DARTS'), t('TABLE FOOTBALL')];
    this.arcadeSign.show({ accent: '#2fe6ff', items: [{ key: [name, lines], art: (g) => {
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      let size = 1.1; g.font = `700 ${size}px ${FONT}`; size *= Math.min(1, 5.1 / g.measureText(name).width); g.font = `700 ${size}px ${FONT}`;
      for (const [c, w, blur] of [['#ff3da6', 0.09, 40], ['#ffd9ee', 0.03, 12]]) { g.shadowColor = '#ff3da6'; g.shadowBlur = blur; g.strokeStyle = c; g.lineWidth = w; g.strokeText(name, 2.85, 0.92); }
      g.shadowColor = '#2fe6ff'; g.shadowBlur = 22; g.strokeStyle = '#2fe6ff'; g.lineWidth = 0.045; g.beginPath(); g.moveTo(0.4, 1.62); g.lineTo(5.3, 1.62); g.stroke();
      g.fillStyle = '#c9f7ff'; g.shadowBlur = 14; let s2 = 0.33; const text = lines.join('  ·  '); g.font = `600 ${s2}px ${FONT}`; s2 *= Math.min(1, 5.1 / g.measureText(text).width); g.font = `600 ${s2}px ${FONT}`; g.fillText(text, 2.85, 2.03);
    } }] });
    return see;
  }
  hide() { for (const o of [this.front, ...this.doors]) o.visible = false; }
  dispose() { for (const o of [this.front, ...this.doors]) o.traverse(m => { m.geometry?.dispose(); m.material?.map?.dispose(); }); }
}
