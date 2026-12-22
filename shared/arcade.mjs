// The game room: basketball, bowling, darts and table football. Building, rules and physics.
// The room and every player run the same throw from the same few numbers, so a flight needs one message.
import { box } from './maps.mjs';

// x0/x1/z0/z1: inside of the room. The hallway behind the west gate belongs to it
export const AZ = { x0: -43.5, x1: -22.5, z0: 24.5, z1: 57, h: 7.2 };
export const HALLWAY = { x0: -22, x1: -15, z0: 24.5, z1: 28.3, h: 5 };
export const inArcade = (x, z) => (x > AZ.x0 - 0.6 && x < AZ.x1 + 0.6 && z > AZ.z0 - 0.4 && z < AZ.z1 + 0.6) || (x < HALLWAY.x1 + 0.2 && x > AZ.x1 && z > AZ.z0 + 0.1 && z < HALLWAY.z1 + 0.1);
export const ARC_PAY = { ball: 3, ballMax: 180, dart: 40, bowl: 1, foos: 80, foosBot: 30 }; // dart and foos: per opponent beaten
const RIM = 0.085; // the ring is kinder than a real one: it touches a smaller ball
const G = 9.8, TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- basketball ----------
export const HOOPS = [-34.4, -29.2], HOOP_Y = 3.05, HOOP_R = 0.27, BALL_R = 0.12, BOARD_Z = AZ.z0 + 1, RING_Z = BOARD_Z + 0.17 + HOOP_R;
export const BALL_TIME = 45000, COURT = { x0: -37, x1: -26.6, z1: 34.6 }, THREE_M = 6;
const LIFT = 0.62, V0 = 4.5, V1 = 12;
// Eye, where you look and power 0…1 -> start and speed of the ball
export function ballStart(e, yaw, pitch, k) {
  const up = clamp(pitch + LIFT, -0.4, 1.4), v = V0 + (V1 - V0) * clamp(k, 0, 1), c = Math.cos(up) * v;
  return [e[0] - Math.sin(yaw) * 0.35, e[1] + 0.12, e[2] - Math.cos(yaw) * 0.35, -Math.sin(yaw) * c, Math.sin(up) * v, -Math.cos(yaw) * c];
}
// The power that drops the ball right into the ring from here
export function ballNeed(hoop, e, yaw, pitch) {
  const s = ballStart(e, yaw, pitch, 0), up = clamp(pitch + LIFT, -0.4, 1.4), d = Math.hypot(HOOPS[hoop] - s[0], RING_Z - s[2]) + 0.05, rise = d * Math.tan(up) - (HOOP_Y - s[1]);
  return rise <= 0.05 ? -1 : (Math.sqrt(G * d * d / (2 * Math.cos(up) ** 2 * rise)) - V0) / (V1 - V0);
}
// Whole flight: 120 places a second, `hit` = second it goes in (0: never), `rim` = seconds it touches something
export function flyBall(hoop, [x, y, z, vx, vy, vz]) {
  const path = [], rim = [], hx = HOOPS[hoop], dt = 1 / 240;
  let hit = 0, last = -1, bounces = 0;
  const touch = (t, what) => { if (t - last > 0.08) rim.push([t, what]); last = t; };
  for (let i = 0; i < 240 * 4.2 && bounces < 4; i++) {
    const t = i * dt, was = y;
    vy -= G * dt; x += vx * dt; y += vy * dt; z += vz * dt;
    // the ring: nearest point on the circle
    const dx = x - hx, dz = z - RING_Z, r = Math.hypot(dx, dz) || 1e-6, qx = hx + dx / r * HOOP_R, qz = RING_Z + dz / r * HOOP_R;
    const nx = x - qx, ny = y - HOOP_Y, nz = z - qz, d = Math.hypot(nx, ny, nz);
    if (d < RIM && d > 0) {
      const a = nx / d, b = ny / d, c = nz / d, into = vx * a + vy * b + vz * c;
      x = qx + a * RIM; y = HOOP_Y + b * RIM; z = qz + c * RIM;
      if (into < 0) { vx -= 1.5 * into * a; vy -= 1.5 * into * b; vz -= 1.5 * into * c; touch(t, 'rim'); }
    }
    // the board behind it, 1.8 × 1.05 m
    if (Math.abs(x - hx) < 0.9 + BALL_R / 2 && y > 2.85 && y < 4 && z - BALL_R < BOARD_Z && z > BOARD_Z - 0.12 && vz < 0) { z = BOARD_Z + BALL_R; vz *= -0.62; vx *= 0.94; touch(t, 'board'); }
    if (!hit && was >= HOOP_Y && y < HOOP_Y && r < HOOP_R) { hit = t; vx *= 0.25; vz *= 0.25; vy *= 0.5; } // the net holds it back
    if (y < BALL_R && vy < 0) { y = BALL_R; vy *= -0.66; vx *= 0.8; vz *= 0.8; bounces++; if (vy > 0.8) touch(t, 'floor'); }
    if (x - BALL_R < AZ.x0 || x + BALL_R > AZ.x1) { x = clamp(x, AZ.x0 + BALL_R, AZ.x1 - BALL_R); vx *= -0.6; }
    if (z - BALL_R < AZ.z0) { z = AZ.z0 + BALL_R; vz *= -0.6; } else if (z + BALL_R > AZ.z1) { z = AZ.z1 - BALL_R; vz *= -0.6; }
    if (y + BALL_R > AZ.h) { y = AZ.h - BALL_R; vy *= -0.4; }
    if (!(i % 2)) path.push([x, y, z]);
  }
  return { path, hit, rim };
}

// ---------- darts ----------
export const DARTS = [31.4, 35.4, 39.4], DART_Y = 1.73, DART_R = 0.42, DART_X = AZ.x1 - 0.12, OCHE = AZ.x1 - 2.5, DART_START = 301;
export const DART_ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
export const DART_RINGS = { bull: 0.055, ring: 0.115, t0: 0.565, t1: 0.65, d0: 0.925, d1: 1 }; // parts of DART_R
// u: right, v: up from the middle, metres -> { n: number, m: 1-3 or 0 }
export function dartScore(u, v) {
  const r = Math.hypot(u, v) / DART_R, k = DART_RINGS;
  if (r > k.d1) return { n: 0, m: 0 };
  if (r < k.bull) return { n: 25, m: 2 };
  if (r < k.ring) return { n: 25, m: 1 };
  const n = DART_ORDER[Math.floor(((Math.atan2(u, v) / TAU + 1 + 1 / 40) % 1) * 20)];
  return { n, m: r > k.t0 && r < k.t1 ? 3 : r > k.d0 ? 2 : 1 };
}
export const dartName = ({ n, m }) => (!m ? '0' : n === 25 ? (m === 2 ? '50' : '25') : ['', '', 'D', 'T'][m] + n);

// ---------- bowling ----------
export const LANES = [-41.3, -38.3], FOUL_Z = 36, PINS_Z = 51, LANE_W = 1.3, BOWL_R = 0.13, APPROACH = { x1: -36.7, z0: 31.4 };
const SPOT = [0, 1, 2, 3].flatMap(r => Array.from({ length: r + 1 }, (_, k) => [(k - r / 2) * 0.36, PINS_Z + r * 0.312]));
export const PIN_SPOTS = SPOT;
export const MAX_ANGLE = 0.09;
// One ball. x: place on the lane, a: angle, k: power 0…1, s: spin -1…1, up: which pins stand
// frames: 60 a second, [ball x, z, then for each pin x, z, second it fell]; `down`: pins that fell
export function rollBall(x, a, k, s, up) {
  const dt = 1 / 240, frames = [], v = 6.5 + 5 * clamp(k, 0, 1), half = LANE_W / 2;
  const b = { x: clamp(x, -0.55, 0.55), z: FOUL_Z, vx: Math.sin(a) * v, vz: Math.cos(a) * v, gone: false, gutter: 0 };
  const pins = SPOT.map(([px, pz], i) => ({ x: px, z: pz, vx: 0, vz: 0, t: -1, in: up[i] }));
  let first = 0, still = 0;
  const bump = (p, q, mp, mq, r, e, t) => { // two round things
    const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
    if (d >= r || d < 1e-6) return;
    const nx = dx / d, nz = dz / d, into = (p.vx - q.vx) * nx + (p.vz - q.vz) * nz, w = 1 / mp + 1 / mq;
    p.x -= nx * (r - d) / mp / w; p.z -= nz * (r - d) / mp / w; q.x += nx * (r - d) / mq / w; q.z += nz * (r - d) / mq / w;
    if (into <= 0) return;
    const j = (1 + e) * into / w;
    p.vx -= j * nx / mp; p.vz -= j * nz / mp; q.vx += j * nx / mq; q.vz += j * nz / mq;
    for (const o of [p, q]) if (o.t === -1 && Math.hypot(o.vx, o.vz) > 0.3) o.t = t;
    first ||= t;
  };
  for (let i = 0; i < 240 * 7; i++) {
    const t = i * dt;
    if (!b.gone) {
      if (!b.gutter) b.vx += s * 1.5 * clamp((b.z - FOUL_Z) / 9, 0, 1) * dt; // the hook comes late
      b.x += b.vx * dt; b.z += b.vz * dt;
      if (!b.gutter && Math.abs(b.x) > half) { b.gutter = Math.sign(b.x); b.vx = 0; }
      if (b.gutter) b.x += (b.gutter * (half + 0.15) - b.x) * 0.05;
      if (b.z > PINS_Z + 1.9) { b.gone = true; still = i; }
    }
    let moving = !b.gone;
    for (const p of pins) {
      if (!p.in) continue;
      if (!b.gone && !b.gutter) bump(b, p, 5.5, 1.5, BOWL_R + 0.06, 0.55, t);
      const sp = Math.hypot(p.vx, p.vz);
      if (sp > 0) {
        const f = Math.max(0, sp - 2.6 * dt) / sp; p.vx *= f; p.vz *= f; p.x += p.vx * dt; p.z += p.vz * dt;
        if (Math.abs(p.x) > 0.98) { p.x = Math.sign(p.x) * 0.98; p.vx *= -0.55; }
        if (p.z > PINS_Z + 1.75) { p.z = PINS_Z + 1.75; p.vz *= -0.25; }
        if (sp > 0.05) moving = true;
      }
    }
    for (let m = 0; m < 10; m++) for (let n = m + 1; n < 10; n++) {
      const p = pins[m], q = pins[n];
      if (p.in && q.in && (p.vx || p.vz || q.vx || q.vz)) bump(p, q, 1.5, 1.5, p.t >= 0 && t - p.t > 0.12 || q.t >= 0 && t - q.t > 0.12 ? 0.2 : 0.13, 0.6, t); // a lying pin reaches further
    }
    if (!(i % 4)) frames.push([b.x, b.z, ...pins.flatMap(p => [p.x, p.z, p.t])]);
    if (!moving && i > still + 60) break;
  }
  return { frames, first, gutter: b.gutter, down: pins.map(p => p.in && p.t >= 0) };
}
// Rolls of one player -> ten frames with running sums, and what comes next
export function bowlCard(rolls) {
  const frames = [];
  let i = 0, sum = 0, open = false;
  const have = (n) => i + n <= rolls.length, add = (n) => rolls.slice(i, i + n).reduce((a, b) => a + b, 0);
  for (let f = 0; f < 10; f++) {
    const strike = rolls[i] === 10, spare = !strike && have(2) && add(2) === 10, need = strike || spare ? 3 : 2, size = f === 9 ? need : strike ? 1 : 2;
    const r = rolls.slice(i, i + size), done = r.length === size;
    if (have(need) && !open) sum += add(need); else open = true;
    frames.push({ r, sum: open ? null : sum, done });
    i += r.length;
  }
  const at = frames.findIndex(f => !f.done), r = frames[at]?.r || [], left = r.length === 1 ? (r[0] === 10 ? 10 : 10 - r[0]) : r.length === 2 ? (r[1] === 10 || r[0] + r[1] === 10 ? 10 : 10 - r[1]) : 10;
  return { frames, at: at < 0 ? 10 : at, over: at < 0, left, fresh: left === 10, total: frames.reduce((s, f) => f.sum ?? s, 0), pins: rolls.reduce((a, b) => a + b, 0) };
}

// ---------- table football ----------
// u: along the table (side 0 plays towards +u), v: across. Metres, the middle is 0
export const FOOS = [[-30.6, 40.2], [-30.6, 46.2]], FT = { l: 1.05, w: 0.58, y: 0.98, goal: 0.18, ball: 0.027 }, FOOS_WIN = 5, KICK = 0.22;
const MEN = { 1: [0], 2: [-0.17, 0.17], 3: [-0.27, 0, 0.27], 5: [-0.38, -0.19, 0, 0.19, 0.38] };
export const RODS = [[0, -0.91, 1], [0, -0.65, 2], [1, -0.39, 3], [0, -0.13, 5], [1, 0.13, 5], [0, 0.39, 3], [1, 0.65, 2], [1, 0.91, 1]]
  .map(([side, u, n]) => ({ side, u, men: MEN[n], slide: n === 1 ? 0.24 : FT.w - 0.06 - MEN[n].at(-1) }));
const TOUCH = 0.062;
// b: [u, v, speed u, speed v] or null; r: both players' rods -1…1, to: where they pull them, k: seconds left of a kick
export const newFoos = () => ({ b: null, r: [0, 0], to: [0, 0], k: [0, 0], still: 0 });
export const kickOff = (f, way, lean) => { f.b = [0, lean * 0.3, way * 0.55, lean * 0.7]; f.still = 0; };
// Returns the side that scored, or -1
export function foosStep(f, dt) {
  const speed = [0, 1].map(i => { const d = clamp(f.to[i] - f.r[i], -7 * dt, 7 * dt); f.r[i] += d; f.k[i] = Math.max(0, f.k[i] - dt); return d / dt; });
  const b = f.b;
  if (!b) return -1;
  b[0] += b[2] * dt; b[1] += b[3] * dt;
  let goal = -1;
  for (const rod of RODS) {
    const way = rod.side ? -1 : 1, kick = f.k[rod.side] > KICK * 0.35, du = b[0] - rod.u;
    if (Math.abs(du) > 0.17) continue;
    for (const man of rod.men) {
      const mv = man + f.r[rod.side] * rod.slide, dv = b[1] - mv, slide = speed[rod.side] * rod.slide;
      if (kick && du * way > -0.04 && du * way < 0.13 && Math.abs(dv) < 0.055 && b[2] * way < 2) { b[2] = way * 3.5; b[3] = clamp(dv * 34 + slide * 0.5, -2.2, 2.2); continue; }
      const d = Math.hypot(du, dv);
      if (d >= TOUCH || d < 1e-6) continue;
      const nu = du / d, nv = dv / d, into = b[2] * nu + (b[3] - slide) * nv;
      b[0] = rod.u + nu * TOUCH; b[1] = mv + nv * TOUCH;
      if (into < 0) { b[2] -= 1.4 * into * nu; b[3] -= 1.4 * into * nv; }
    }
  }
  const W = FT.w - FT.ball, L = FT.l - FT.ball;
  if (Math.abs(b[1]) > W) { b[1] = Math.sign(b[1]) * W; b[3] *= -0.85; }
  if (Math.abs(b[0]) > L) {
    if (Math.abs(b[1]) < FT.goal) goal = b[0] > 0 ? 0 : 1; else { b[0] = Math.sign(b[0]) * L; b[2] *= -0.8; }
  }
  const v = Math.hypot(b[2], b[3]), keep = v > 4 ? 4 / v : 1 - 0.3 * dt;
  b[2] *= keep; b[3] *= keep;
  f.still = v < 0.16 ? f.still + dt : 0;
  if (f.still > 1.2) { b[2] = (b[0] > 0 ? -1 : 1) * 0.5; b[3] = (b[1] > 0 ? -1 : 1) * 0.45; f.still = 0; } // a dead ball gets a push
  return goal;
}
// A simple opponent: pulls the nearest man in front of the ball and kicks when it is there. `wild`: 0…1, changes slowly
export function foosBot(f, side, wild) {
  const b = f.b, way = side ? -1 : 1;
  if (!b) { f.to[side] = 0; return false; }
  let rod = null, best = 9, kick = false;
  for (const r of RODS) {
    if (r.side !== side) continue;
    const d = (b[0] - r.u) * way; // > 0: the ball is in front
    if (d > -0.04 && d < best) { best = d; rod = r; }
    if (d > 0 && d < 0.11 && r.men.some(m => Math.abs(b[1] - m - f.r[side] * r.slide) < 0.05)) kick = true;
  }
  if (rod) {
    const want = rod.men.map(m => (b[1] + b[3] * 0.06 - m) / rod.slide).sort((p, q) => Math.abs(p - f.r[side]) - Math.abs(q - f.r[side])).find(w => Math.abs(w) <= 1.05) ?? 0;
    const to = clamp(want + (wild - 0.5) * 0.35, -1, 1);
    f.to[side] = f.r[side] + clamp(to - f.r[side], -0.16, 0.16);
  }
  return kick;
}

// ---------- the building ----------
const WALL = 0x23264a, DARK = 0x12142a, NIGHT = 0x0c0d1c, CYAN = 0x2fe6ff, PINK = 0xff3da6, LIME = 0x9dff4a, SUN = 0xffc23d, WOOD = 0xc08a52, STEEL = 0x59618a;
const deco = (x, y, z, w, h, d, c, glow = true) => box(x, y, z, w, h, d, c, { deco: true, glow });
const { x0, x1, z0, z1, h: H } = AZ, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, wide = x1 - x0, deep = z1 - z0;
const V = HALLWAY, laneX = (LANES[0] + LANES[1]) / 2;
const DOOR = { z0: 24.9, z1: 27.9, h: 3.8 };
export const ARCADE_DOOR = DOOR;
const cabinet = (z, c) => [ // an old arcade machine against the east wall; the picture is drawn by the game
  box(x1 - 0.45, 0, z, 0.9, 0.95, 0.86, DARK), box(x1 - 0.3, 0.95, z, 0.6, 1.1, 0.86, NIGHT), ...[-0.45, 0.45].map(k => box(x1 - 0.46, 0, z + k, 0.92, 2.05, 0.05, c)),
  deco(x1 - 0.62, 0.95, z, 0.5, 0.05, 0.84, 0x2c3052, false), deco(x1 - 0.42, 1.8, z, 0.84, 0.28, 0.84, c), deco(x1 - 0.91, 0.12, z, 0.02, 0.05, 0.8, c),
  ...[-0.22, 0.1, 0.24].map((k, i) => deco(x1 - 0.68, 1, z + k, 0.06, i ? 0.03 : 0.12, 0.06, [0xff3d3d, LIME, SUN][i]))
];
export const CABINETS = [44.2, 45.4, 46.6, 47.8, 49, 50.2];
const sofa = (x, z, way) => [box(x, 0.1, z, 3.2, 0.34, 1, 0x3b2f78), box(x, 0.44, z + way * 0.38, 3.2, 0.5, 0.26, 0x4a3b96), ...[-1.5, 1.5].map(k => box(x + k, 0.44, z, 0.24, 0.24, 1, 0x4a3b96)), deco(x, 0.02, z, 3, 0.05, 0.9, PINK)];

export const ARCADE = [
  // room: floor, roof, walls (the east wall is the casino's)
  box(mx, -1, mz, wide + 1, 1, deep + 1, NIGHT), box(mx, H, mz, wide + 1, 0.5, deep + 1, DARK),
  box(mx, 0, z0 - 0.25, wide + 1, H, 0.5, WALL), box(mx, 0, z1 + 0.25, wide + 1, H, 0.5, WALL), box(x0 - 0.25, 0, mz, 0.5, H, deep + 1, WALL),
  deco(x1 - 0.02, 0, (DOOR.z1 + z1) / 2, 0.04, H, z1 - DOOR.z1, WALL, false), deco(x1 - 0.02, DOOR.h, (z0 + DOOR.z1) / 2, 0.04, H - DOOR.h, DOOR.z1 - z0, WALL, false),
  // skirting and neon lines all around
  ...[[mx, z0 + 0.04, wide, 0.08], [mx, z1 - 0.04, wide, 0.08]].flatMap(([x, z, w, d]) => [deco(x, 0, z, w, 0.35, d, NIGHT, false), deco(x, 0.35, z, w, 0.05, d + 0.02, CYAN), deco(x, H - 0.5, z, w, 0.07, d + 0.04, PINK)]),
  deco(x0 + 0.04, 0, mz, 0.08, 0.35, deep, NIGHT, false), deco(x0 + 0.05, 0.35, mz, 0.1, 0.05, deep, CYAN), deco(x0 + 0.06, H - 0.5, mz, 0.12, 0.07, deep, PINK),
  deco(x1 - 0.06, 0.35, (DOOR.z1 + z1) / 2, 0.06, 0.05, z1 - DOOR.z1, CYAN), deco(x1 - 0.07, H - 0.5, mz, 0.1, 0.07, deep, PINK),
  // roof: beams, and tubes of light in zigzag
  ...[29.5, 35, 40.5, 46, 51.5].map(z => deco(mx, H - 0.35, z, wide, 0.35, 0.4, 0x1a1c36, false)),
  ...[[-33.6, CYAN], [-26.4, PINK]].flatMap(([x, c]) => [32.2, 37.7, 43.2, 48.7].map((z, i) => deco(x + (i % 2 ? 1 : -1), H - 0.12, z, 0.12, 0.08, 4.6, c))),
  ...[32.2, 37.7, 43.2].map((z, i) => deco(laneX, H - 0.12, z, 5, 0.08, 0.12, i % 2 ? PINK : CYAN)),
  // door frame to the hallway
  ...[DOOR.z0, DOOR.z1].map(z => deco(x1 + 0.25, 0, z, 0.64, DOOR.h, 0.12, CYAN)), deco(x1 + 0.25, DOOR.h - 0.06, (DOOR.z0 + DOOR.z1) / 2, 0.64, 0.12, 3.1, CYAN),
  // hallway: closed towards the casino, arches of light
  box((V.x0 + V.x1) / 2, 0, V.z1 + 0.1, V.x1 - V.x0, 8.6, 0.2, WALL), box(V.x1 + 0.15, 0, (V.z0 + V.z1) / 2 + 0.1, 0.3, 8.6, V.z1 - V.z0 + 0.2, WALL), box((V.x0 + V.x1) / 2, V.h, (V.z0 + V.z1) / 2, V.x1 - V.x0, 0.2, V.z1 - V.z0, DARK),
  deco(-15.5, 0, V.z0 + 0.03, 1, V.h, 0.06, WALL, false), deco(-20.8, 0, V.z0 + 0.03, 2.4, V.h, 0.06, WALL, false), deco(-17.8, 4.4, V.z0 + 0.03, 3.6, V.h - 4.4, 0.06, WALL, false),
  deco(V.x0 + 0.03, 0, 24.7, 0.06, V.h, 0.4, WALL, false), deco(V.x0 + 0.03, 0, 28.1, 0.06, V.h, 0.4, WALL, false), deco(V.x0 + 0.03, DOOR.h, 26.4, 0.06, V.h - DOOR.h, 3.8, WALL, false),
  ...[-16.4, -18, -19.6, -21.2].flatMap((x, i) => { const c = i % 2 ? PINK : CYAN; return [deco(x, 0, V.z1 - 0.03, 0.1, V.h, 0.06, c), deco(x, V.h - 0.06, (V.z0 + V.z1) / 2, 0.1, 0.06, V.z1 - V.z0, c)]; }),
  // basketball: posts, board and a padded wall
  ...HOOPS.flatMap(x => [
    box(x, 0, z0 + 0.35, 1.5, 1.7, 0.5, 0x2b4bd0), deco(x, 1.7, z0 + 0.35, 1.54, 0.05, 0.54, CYAN), deco(x, 3.2, z0 + 0.5, 0.18, 0.3, 1, STEEL, false),
    ...[-0.5, 0.5].map(k => deco(x + k, 3.3, z0 + 0.5, 0.06, 0.06, 0.9, STEEL, false)), box(x, 2.9, BOARD_Z - 0.06, 1.8, 1.05, 0.08, 0xf2f4fa),
    ...[[0, 2.88, 1.84, 0.04], [0, 3.93, 1.84, 0.04]].map(([k, y, w, h]) => deco(x + k, y, BOARD_Z - 0.05, w, h, 0.12, SUN)), ...[-0.9, 0.9].map(k => deco(x + k, 2.88, BOARD_Z - 0.05, 0.04, 1.09, 0.12, SUN)),
    ...[[0, 3.12, 0.6, 0.035], [0, 3.5, 0.6, 0.035]].map(([k, y, w, h]) => deco(x + k, y, BOARD_Z - 0.01, w, h, 0.015, 0xe8432e)), ...[-0.3, 0.3].map(k => deco(x + k, 3.12, BOARD_Z - 0.01, 0.035, 0.41, 0.015, 0xe8432e))
  ]),
  // a rack of balls between the hoops
  ...[0.45, 0.95].map(y => box(-31.8, y, z0 + 0.5, 1.7, 0.05, 0.5, STEEL)), ...[-0.85, 0.85].map(k => box(-31.8 + k, 0, z0 + 0.5, 0.06, 1.2, 0.5, STEEL)),
  // darts: dark panels with lit edges, the line on the floor
  ...DARTS.flatMap((z, i) => { const c = [CYAN, PINK, LIME][i]; return [deco(x1 - 0.05, 0.35, z, 0.08, 4.1, 2.9, DARK, false), ...[-1.45, 1.45].map(k => deco(x1 - 0.08, 0.35, z + k, 0.12, 4.1, 0.06, c)), deco(x1 - 0.08, 4.42, z, 0.12, 0.06, 2.96, c), deco(OCHE - 0.35, 0.012, z, 0.07, 0.012, 1.5, c)]; }),
  // bowling: a rail along the lanes, the machine over the pins, a rack for the balls
  box(APPROACH.x1, 0, (FOUL_Z + z1) / 2, 0.24, 0.95, z1 - FOUL_Z, DARK), deco(APPROACH.x1, 0.95, (FOUL_Z + z1) / 2, 0.3, 0.05, z1 - FOUL_Z, CYAN),
  box((x0 + APPROACH.x1) / 2, 0, FOUL_Z + 0.1, APPROACH.x1 - x0, 6, 0.2, 0, { barrier: true }), box(APPROACH.x1, 0.95, (FOUL_Z + z1) / 2, 0.24, 6.2, z1 - FOUL_Z, 0, { barrier: true }), // nobody walks on the lanes
  box((x0 + APPROACH.x1) / 2, 1.05, PINS_Z - 0.55, APPROACH.x1 - x0, 2.5, 0.2, NIGHT), deco((x0 + APPROACH.x1) / 2, 1, PINS_Z - 0.6, APPROACH.x1 - x0, 0.06, 0.24, PINK), deco((x0 + APPROACH.x1) / 2, 3.55, PINS_Z - 0.6, APPROACH.x1 - x0, 0.06, 0.24, PINK),
  box((x0 + APPROACH.x1) / 2, 0, PINS_Z + 2.3, APPROACH.x1 - x0, 3.6, 0.2, NIGHT), box((x0 + APPROACH.x1) / 2, 3.55, PINS_Z + 0.9, APPROACH.x1 - x0, 0.1, 3, NIGHT),
  ...[x0 + 0.55, laneX, APPROACH.x1 - 0.42].map((x, i) => box(x, 0, (PINS_Z + PINS_Z + 2.2) / 2 - 0.3, i === 1 ? 0.5 : 0.6, 1.06, 2.7, 0x2b2f52)),
  ...LANES.flatMap(x => [deco(x, 0.95, PINS_Z + 1, 1.9, 0.04, 0.1, 0xdfe8ff), ...[-1, 1].flatMap(k => [deco(x + k * 0.96, 0.02, (FOUL_Z + PINS_Z) / 2, 0.03, 0.03, PINS_Z - FOUL_Z, k < 0 ? CYAN : PINK)]), deco(x, 4.9, 42.1, 0.05, H - 4.9, 0.05, STEEL, false), box(x, 3.02, 42.1, 2.86, 1.92, 0.12, NIGHT), deco(x, 2.98, 42.1, 2.9, 0.05, 0.16, CYAN)]),
  box(laneX, 0, 34.9, 0.62, 0.5, 1.9, DARK), deco(laneX, 0.5, 34.9, 0.66, 0.04, 1.94, PINK),
  // table football: the body of the table; legs, rods and men are drawn by the game
  ...FOOS.flatMap(([x, z]) => [
    box(x, 0.62, z, 2 * FT.l + 0.2, 0.3, 2 * FT.w + 0.2, 0x1f2e6b), deco(x, 0.6, z, 2 * FT.l + 0.24, 0.03, 2 * FT.w + 0.24, CYAN),
    ...[-1, 1].flatMap(k => [box(x, 0.92, z + k * (FT.w + 0.05), 2 * FT.l + 0.2, 0.16, 0.1, 0x31429a), box(x + k * (FT.l + 0.05), 0.92, z, 0.1, 0.16, 2 * FT.w, 0x31429a), box(x + k * 0.9, 0, z - 0.45, 0.14, 0.62, 0.14, STEEL), box(x + k * 0.9, 0, z + 0.45, 0.14, 0.62, 0.14, STEEL)]),
    deco(x, 3.95, z, 0.04, H - 3.95, 0.04, STEEL, false), box(x, 2.75, z, 2.7, 1.2, 0.1, NIGHT), deco(x, 2.71, z, 2.74, 0.05, 0.14, PINK)
  ]),
  // machines, a snack bar and seats
  ...CABINETS.flatMap((z, i) => cabinet(z, [0xff3da6, 0x2fe6ff, 0xffc23d, 0x9dff4a, 0x9a5cff, 0xff6a3d][i])),
  ...sofa(-28.2, 54.6, 1), ...sofa(-33, 54.6, 1), ...[-28.2, -33].flatMap(x => [box(x, 0.34, 52.9, 1.6, 0.06, 0.7, STEEL), box(x, 0, 52.9, 0.3, 0.34, 0.3, DARK), deco(x, 0.02, 52.9, 0.5, 0.03, 0.5, CYAN)])
];
export const ARCADE_SPOT = [-26.6, 0, 27, Math.PI * 0.78];
